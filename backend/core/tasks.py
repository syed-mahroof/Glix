"""
backend/core/tasks.py

Celery background jobs. Keep the local TMDB cache warm and consistent
without blocking any request/response cycle:
- refresh_show_cache: re-syncs one show + its currently-cached seasons.
- sync_active_shows: periodic sweep of RETURNING shows plus any other show
  with a dated future episode still to air.
- recalculate_user_badges: idempotent badge re-check, a safety net
  alongside the real-time signal in signals.py.
- recalculate_watch_streak: idempotent streak re-calculation from the
  full WatchState history, a safety net for streak.
- run_tvtime_import: resolves a staged TV Time export against TMDB and
  writes watch state. Off-request because a full export is ~1,100
  sequential TMDB calls.
- resume_stalled_imports: periodic safety net that re-enqueues an
  ImportJob orphaned mid-run (see run_tvtime_import's self-chaining chunk
  design) instead of leaving it stuck at RUNNING forever.
- backfill_missing_airtimes: dedicated daily sweep for the narrow, high-
  value subset of shows whose next episode airs within 14 days but whose
  air time is still completely unknown — gives that subset extra TVmaze
  budget beyond whatever tier sync_active_shows' ordinary 6-hourly refresh
  already has it on (see core/airtime.py's _recheck_interval).
"""

import logging
from datetime import date, timedelta
from datetime import timezone as dt_timezone

from celery import shared_task
from django.core.cache import cache
from django.db.models import Count, F, IntegerField, JSONField
from django.db.models.expressions import RawSQL
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from core.cache_keys import movie_watchlist_cache_key, watchlist_cache_key
from core.badge_constants import (
    ANIME_GENRES,
    BADGE_ANIME_FAN,
    BADGE_BINGE_MASTER,
    BADGE_COMEDY_KING,
    BADGE_DAILY_STREAK_7,
    BADGE_DOCUMENTARY_BUFF,
    BADGE_FIRST_EPISODE,
    BADGE_FIVE_HUNDRED_EPISODES,
    BADGE_GENRE_COLLECTOR,
    BADGE_HORROR_LOVER,
    BADGE_HUNDRED_CLUB,
    BADGE_HUNDRED_SHOWS,
    BADGE_MONTHLY_STREAK_3,
    BADGE_MOVIE_LOVER,
    BADGE_SCI_FI_GURU,
    BADGE_SERIES_ADDICT,
    BADGE_THOUSAND_EPISODES,
    BADGE_WEEKLY_STREAK_4,
    BINGE_MASTER_THRESHOLD,
    COMEDY_GENRES,
    DOCUMENTARY_GENRES,
    FIVE_HUNDRED_EPISODES_THRESHOLD,
    GENRE_COLLECTOR_THRESHOLD,
    GENRE_FAN_THRESHOLD,
    HORROR_GENRES,
    HOUR_BADGES,
    HUNDRED_CLUB_THRESHOLD,
    HUNDRED_SHOWS_THRESHOLD,
    MOVIE_LOVER_THRESHOLD,
    SCI_FI_GENRES,
    SERIES_ADDICT_THRESHOLD,
    THOUSAND_EPISODES_THRESHOLD,
)
from core.models import (
    CachedEpisode,
    CachedShow,
    ImportJob,
    MovieWatchlist,
    MovieWatchState,
    NotificationPreference,
    UserProfile,
    Watchlist,
    WatchState,
    WatchStreak,
)
from core.airtime import sync_show_air_time
from core.push_notifications import notify_users
from core.services import TMDBNotFoundError, TMDBService, TMDBServiceError
from core.signals import _bust_analytics_dashboard_and_statistics_cache

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def refresh_show_cache(self, tmdb_id: int):
    """
    Re-syncs a show's metadata and every season it currently has cached.

    Also announces episodes that aired today and haven't been announced
    yet, dispatching them to notify_watchers_of_new_episodes() so push
    alerts go out to users tracking the show.

    That condition used to be "airs today AND was not cached before this
    call", which in practice never fired: TMDB publishes episode rows weeks
    ahead of their air date and sync_active_shows re-caches every RETURNING
    show every 6 hours, so an episode was always already known by the time
    its air date arrived and was excluded from its own alert. Gating on
    CachedEpisode.notified_at instead makes the alert fire exactly once per
    episode, on the first sweep at or after its air date, regardless of how
    long the row had been cached.

    Also refreshes the show's TVmaze air time (core/airtime.py), which is
    self-throttled to roughly monthly per show — TMDB has no air-time data
    of its own, and this background sweep is the only place that lookup
    happens so no user request ever pays for it.
    """
    tmdb = TMDBService()
    try:
        show = tmdb.get_show_details(tmdb_id)
        cached_seasons = set(
            show.episodes.values_list("season_number", flat=True).distinct()
        )
        # Ensure we also fetch any new seasons announced on TMDB
        for s in range(1, show.total_seasons + 1):
            cached_seasons.add(s)

        for season_number in sorted(cached_seasons or {1}):
            try:
                tmdb.get_season_episodes(tmdb_id, season_number)
            except TMDBNotFoundError:
                logger.info("Skipping missing TMDB season %s for show %s", season_number, tmdb_id)

        _sync_air_time(show, tmdb)

        today = timezone.now().date()
        newly_aired_ids = list(
            CachedEpisode.objects.filter(
                show=show, air_date=today, notified_at__isnull=True
            ).values_list("tmdb_id", flat=True)
        )
        if newly_aired_ids:
            # Stamped here, before dispatch, rather than inside the
            # notification task: refresh_show_cache retries on TMDB errors
            # and sync_active_shows re-queues every 6h, so claiming the
            # episodes up front is what makes a duplicate alert impossible
            # even if this task runs twice concurrently. Worst case on a
            # failed send is a missed alert, which is the right way for
            # this to fail.
            CachedEpisode.objects.filter(tmdb_id__in=newly_aired_ids).update(
                notified_at=timezone.now()
            )
            notify_watchers_of_new_episodes.delay(tmdb_id, newly_aired_ids)
    except TMDBServiceError as exc:
        logger.warning("refresh_show_cache failed for %s: %s", tmdb_id, exc)
        raise self.retry(exc=exc)


def _sync_air_time(show: CachedShow, tmdb: TMDBService) -> None:
    """Best-effort TVmaze air-time refresh for one show.

    Deliberately swallows everything: an air time is a cosmetic label on a
    widget row, and nothing about it is worth failing (or retrying) a show
    refresh that has already done its real work above.
    """
    try:
        external = tmdb.get_external_ids(show.tmdb_id)
        sync_show_air_time(show, external.get("tvdb_id"), external.get("imdb_id"))
    except Exception:  # noqa: BLE001 — see docstring
        logger.warning("air-time sync skipped for show %s", show.tmdb_id, exc_info=True)


@shared_task
def notify_watchers_of_new_episodes(tmdb_id: int, episode_tmdb_ids: list):
    """
    Push "new episode" alerts to every user tracking this show (a
    non-archived Watchlist row) who has notify_new_episode enabled and
    a push token on file. Fired from refresh_show_cache when it detects
    episodes that just aired and weren't cached before.
    """
    try:
        show = CachedShow.objects.get(pk=tmdb_id)
    except CachedShow.DoesNotExist:
        return

    episodes = list(CachedEpisode.objects.filter(show=show, tmdb_id__in=episode_tmdb_ids).order_by("season_number", "episode_number"))
    if not episodes:
        return
    # The delivery task may run after the user has already watched a release.
    # A grouped subquery reuses the existing user/episode index, without N+1 reads.
    already_watched = (
        WatchState.objects.filter(episode_id__in=[episode.pk for episode in episodes])
        .values("user_id").annotate(release_count=Count("episode_id"))
        .filter(release_count=len(episodes)).values("user_id")
    )
    user_ids = list(
        Watchlist.objects.filter(show=show)
        .exclude(status=Watchlist.Status.ARCHIVED)
        .exclude(user_id__in=already_watched)
        .values_list("user_id", flat=True)
    )
    if not user_ids:
        return

    if len(episodes) == 1:
        ep = episodes[0]
        body = f"S{ep.season_number:02d}E{ep.episode_number:02d} – {ep.title}" if ep.title else f"S{ep.season_number:02d}E{ep.episode_number:02d} is out now"
    else:
        body = f"{len(episodes)} new episodes are out now"

    notify_users(
        user_ids,
        title=f"{show.title}: new episode",
        body=body,
        data={"type": "new_episode", "show_id": tmdb_id},
        preference_field="notify_new_episode",
    )
    logger.info("notify_watchers_of_new_episodes: show %s -> %d watcher(s) considered", tmdb_id, len(user_ids))


@shared_task
def send_weekly_digest():
    """
    Weekly push summarizing a user's activity, sent to everyone with
    notify_weekly_digest enabled and a push token on file. Wired to
    Celery beat (CELERY_BEAT_SCHEDULE) rather than called directly.

    Body is built from three real signals rather than a single raw
    episode count: what got watched (episodes + movies — the original
    version never counted MovieWatchState at all), which show dominated
    the week, and what's airing in the next 7 days for shows still on
    this user's active watchlist. Same "don't nag an inactive user"
    skip as before when there's truly nothing to report.
    """
    week_ago = timezone.now() - timedelta(days=7)
    today = timezone.now().date()
    week_ahead = today + timedelta(days=7)
    prefs = NotificationPreference.objects.filter(
        notify_weekly_digest=True, push_token__isnull=False
    ).exclude(push_token="").select_related("user")

    for pref in prefs:
        episodes_watched = WatchState.objects.filter(
            user_id=pref.user_id, watched_at__gte=week_ago
        ).count()
        movies_watched = MovieWatchState.objects.filter(
            user_id=pref.user_id, watched_at__gte=week_ago
        ).count()
        if episodes_watched == 0 and movies_watched == 0:
            continue  # nothing to report; don't nag an inactive user weekly

        top_show = (
            WatchState.objects.filter(user_id=pref.user_id, watched_at__gte=week_ago)
            .values("episode__show__title")
            .annotate(c=Count("id"))
            .order_by("-c")
            .first()
        )

        # Episodes airing in the next 7 days for shows this user actively
        # tracks (mirrors the client's own "upcoming" definition in
        # lib/upcoming.ts: air_date strictly in the future, show not
        # archived) — single filter()/exclude() calls so both conditions
        # join the same Watchlist row rather than any row for the show.
        upcoming_count = (
            CachedEpisode.objects.filter(
                show__watchlist_entries__user_id=pref.user_id,
                air_date__gt=today,
                air_date__lte=week_ahead,
            )
            .exclude(
                show__watchlist_entries__user_id=pref.user_id,
                show__watchlist_entries__status=Watchlist.Status.ARCHIVED,
            )
            .distinct()
            .count()
        )

        watched_parts = []
        if episodes_watched:
            watched_parts.append(f"{episodes_watched} episode{'s' if episodes_watched != 1 else ''}")
        if movies_watched:
            watched_parts.append(f"{movies_watched} movie{'s' if movies_watched != 1 else ''}")
        body = f"You watched {' and '.join(watched_parts)} this week"
        if top_show:
            body += f", mostly {top_show['episode__show__title']}"
        body += "."
        if upcoming_count:
            body += f" {upcoming_count} new episode{'s' if upcoming_count != 1 else ''} airing in the next 7 days."

        notify_users(
            [pref.user_id],
            title="Your weekly recap",
            body=body,
            data={"type": "weekly_digest"},
        )
    logger.info("send_weekly_digest: considered %d user(s) with digest enabled", prefs.count())


@shared_task
def sync_active_shows():
    """
    Periodic sweep (wire up via Celery beat) that keeps upcoming-episode
    data fresh so countdowns stay accurate without every user's app
    triggering a live TMDB call on open.

    Covers RETURNING shows (the obvious case) plus anything else with a
    dated future episode still to air: an ENDED or otherwise non-RETURNING
    show can still have an unaired next_episode_air_date or a CachedEpisode
    row dated today or later (e.g. a miniseries mid-run, or a status TMDB
    hasn't updated yet). Those were previously skipped entirely, so their
    air time was never checked against TVmaze — a real coverage gap, not
    just a RETURNING-only optimization.
    """
    today = timezone.now().date()
    active_ids = set(
        CachedShow.objects.filter(status=CachedShow.Status.RETURNING).values_list(
            "tmdb_id", flat=True
        )
    )
    active_ids.update(
        CachedShow.objects.filter(next_episode_air_date__gte=today).values_list(
            "tmdb_id", flat=True
        )
    )
    active_ids.update(
        CachedEpisode.objects.filter(air_date__gte=today)
        .values_list("show_id", flat=True)
        .distinct()
    )
    for tmdb_id in active_ids:
        refresh_show_cache.delay(tmdb_id)
    logger.info("Queued refresh for %d active shows.", len(active_ids))


# Per-run cap on how many shows backfill_missing_airtimes will sync. A
# free-tier Celery worker sharing its single container with gunicorn has
# no business kicking off an unbounded number of synchronous TVmaze round
# trips (TVMAZE_TIMEOUT_SECONDS each, core/airtime.py) from one task
# invocation; the soonest-first ordering below means anything that doesn't
# fit in today's batch is still first in line for tomorrow's.
AIRTIME_BACKFILL_BATCH_SIZE = 50


@shared_task
def backfill_missing_airtimes():
    """
    Daily beat sweep for shows with an imminent-but-completely-unknown air
    time — the case sync_active_shows' ordinary 6-hourly refresh reaches
    too, but only on whatever cadence core/airtime.py's _recheck_interval
    already has that show on, which can be as wide as 14 days for a show
    TVmaze has never heard of. That's fine for a show with no episode due
    soon; it's a real coverage gap for one that's about to air with the
    Upcoming widget still showing it a blank time line. This task exists
    to give exactly that subset — next_episode_air_date within 14 days,
    genuinely no known instant or slot — a dedicated extra pass, ordered
    soonest-first so whatever budget AIRTIME_BACKFILL_BATCH_SIZE allows
    goes to the episodes about to air before the ones with more runway.

    Reuses _sync_air_time (the same external-id-fetch-then-TVmaze-sync
    helper refresh_show_cache already calls) rather than duplicating that
    sequence. _sync_air_time already swallows every failure internally
    (an air time is a cosmetic label, never worth failing this sweep
    over) and mutates `show` in place before returning, which is what
    lets `found` below read the post-sync fields directly instead of
    needing a second query per show. The outer try/except is a second,
    redundant-by-design layer of the same one-bad-show-must-not-abort-the-
    batch discipline every other per-item loop in this file follows (see
    run_tvtime_import's per-show/per-movie loop).
    """
    today = timezone.now().date()
    window_end = today + timedelta(days=14)
    shows = list(
        CachedShow.objects.filter(
            next_episode_air_date__gte=today,
            next_episode_air_date__lte=window_end,
            next_episode_air_datetime__isnull=True,
            airs_time__isnull=True,
        ).order_by("next_episode_air_date")[:AIRTIME_BACKFILL_BATCH_SIZE]
    )

    tmdb = TMDBService()
    processed = 0
    found = 0
    for show in shows:
        processed += 1
        try:
            _sync_air_time(show, tmdb)
            if show.airs_time is not None or show.next_episode_air_datetime is not None:
                found += 1
        except Exception:  # noqa: BLE001 — one show's failure must not abort the batch
            logger.warning(
                "backfill_missing_airtimes: sync failed for show %s", show.tmdb_id, exc_info=True
            )

    logger.info(
        "backfill_missing_airtimes: processed %d show(s), found a time for %d",
        processed, found,
    )
    return {"processed": processed, "found": found}


@shared_task(bind=True, max_retries=2, default_retry_delay=30)
def cache_next_missing_season(self, show_id: int):
    """
    Bug fix (2026-08-21, "show reads as complete / drops off the Watch List
    while it still has uncached later seasons"): WatchlistView's up_to_date
    bucketing (and the client's own show-complete/confetti check) both used
    to derive "aired episode count" purely from CachedEpisode rows that
    already exist locally. ShowAddView only eager-caches season 1 on add, so
    a user who watches straight through season 1 of an ENDED show with more
    seasons TMDB knows about — but this app has never fetched — read as 100%
    caught up: `watched >= aired` was true only because `aired` didn't yet
    know seasons 2+ existed. WatchlistView's coverage gate (seasons_cached >=
    show.total_seasons) now refuses to call that show up_to_date, but that
    alone would leave it stuck "not complete, not on the watch list either"
    forever, since nothing was ever fetching the missing season. This task is
    that fetch: called off the request path (see WatchStateToggleView /
    BulkWatchStateToggleView) whenever a toggle leaves the user caught up on
    every CACHED episode but seasons_cached < total_seasons, so the very next
    poll of /watchlist/ has the newly-cached season's episodes and
    pickNextEpisode can propose season N+1 episode 1 instead of the show
    just silently vanishing from every bucket.

    Caches only the single next missing season, not the whole remaining
    show — mirrors CatchupCheckView's own "just enough to answer, not the
    whole library" discipline. If more seasons are still missing after this
    one, the same trigger fires again next time the user catches up on the
    newly-cached season too, one hop at a time.
    """
    try:
        show = CachedShow.objects.get(pk=show_id)
    except CachedShow.DoesNotExist:
        return {"show_id": show_id, "cached_season": None}

    if show.total_seasons <= 0:
        return {"show_id": show_id, "cached_season": None}

    cached_seasons = set(
        CachedEpisode.objects.filter(show=show)
        .values_list("season_number", flat=True)
        .distinct()
    )
    next_missing = next(
        (s for s in range(1, show.total_seasons + 1) if s not in cached_seasons), None
    )
    if next_missing is None:
        return {"show_id": show_id, "cached_season": None}

    tmdb = TMDBService()
    try:
        tmdb.get_season_episodes(show.tmdb_id, next_missing)
    except TMDBServiceError as exc:
        # A season TMDB genuinely doesn't have (see get_season_episodes'
        # own negative-cache comment) shouldn't retry — that's a permanent
        # 404, not a transient failure. Anything else (network blip) is
        # worth the couple of retries bind=True gives it.
        if "not found" in str(exc).lower():
            return {"show_id": show_id, "cached_season": None, "error": str(exc)}
        raise self.retry(exc=exc)

    # Not explicitly busting the per-user watchlist cache here: it's keyed by
    # user_id, not show_id (this show could be on multiple users'
    # watchlists), and its TTL is already only CACHE_TTL_SECONDS — short
    # enough that the newly-cached season shows up on the next natural
    # refetch without needing a fan-out bust across every affected user.
    return {"show_id": show_id, "cached_season": next_missing}


@shared_task
def prewarm_discover_caches():
    """
    Phase 83 perf: DiscoverFeedView/DiscoverGenresView are both cached
    (30 minutes and 24 hours respectively — see core/views.py), but nothing
    previously kept those caches warm between real visits. Whoever's
    request happens to land right after a TTL expiry pays the full cost —
    up to 7 TMDB calls (3-4 for the feed, one per genre for covers, the
    latter already bounded to an 8-way thread pool) — serialized behind
    that one unlucky user's response instead of a beat task nobody is
    waiting on absorbing it.
    Same 6-hour rhythm as sync_active_shows: comfortably inside both
    caches' TTLs (this task re-runs several times within a single 24h
    genre-cover TTL, and always well before the 30-minute feed TTL would
    otherwise go cold on a quiet period), so a real user should now never
    be the one to pay a cold Discover fetch.

    Local imports (not module-level): core.views already imports from this
    module (recalculate_user_badges et al.) for WatchState-toggle
    side-effects, so a module-level `from core.views import ...` here would
    be a circular import. Deferred imports resolve fine — by the time this
    task actually executes, both modules are already fully loaded.
    """
    from core.cache_utils import safe_cache_set
    from core.views import (
        DISCOVER_FEED_CACHE_TTL_SECONDS,
        DISCOVER_GENRE_COVERS_CACHE_TTL_SECONDS,
        build_discover_feed_payload,
        build_genre_covers_payload,
    )

    for media_type in ("tv", "movie"):
        try:
            feed_payload = build_discover_feed_payload(media_type)
            safe_cache_set(f"discover_feed_{media_type}", feed_payload, timeout=DISCOVER_FEED_CACHE_TTL_SECONDS)
        except Exception:  # noqa: BLE001 — one media type's failure must not abort the other
            logger.warning("prewarm_discover_caches: feed warm failed for %s", media_type, exc_info=True)

        try:
            covers_payload = build_genre_covers_payload(media_type)
            safe_cache_set(
                f"discover_genre_covers_{media_type}", covers_payload, timeout=DISCOVER_GENRE_COVERS_CACHE_TTL_SECONDS
            )
        except Exception:  # noqa: BLE001 — same reasoning as the feed warm above
            logger.warning("prewarm_discover_caches: genre covers warm failed for %s", media_type, exc_info=True)

    logger.info("prewarm_discover_caches: warmed feed + genre covers for tv and movie.")


@shared_task
def recalculate_user_badges(user_id: int):
    """
    Idempotent safety-net re-check of milestone badges for one user.
    signals.py already awards badges in real time; this exists to
    catch anything missed by a failed signal (e.g. a worker restart
    mid-transaction) without ever double-awarding.
    """
    try:
        profile = UserProfile.objects.get(user_id=user_id)
    except UserProfile.DoesNotExist:
        logger.warning("recalculate_user_badges: no profile for user_id=%s", user_id)
        return

    newly_earned = []
    total_watched = WatchState.objects.filter(user_id=user_id).count()

    # ── Episode counts ────────────────────────────────────────────────
    if total_watched > 0 and BADGE_FIRST_EPISODE not in profile.earned_badges:
        newly_earned.append(BADGE_FIRST_EPISODE)

    if total_watched >= HUNDRED_CLUB_THRESHOLD and BADGE_HUNDRED_CLUB not in profile.earned_badges:
        newly_earned.append(BADGE_HUNDRED_CLUB)

    if (
        total_watched >= FIVE_HUNDRED_EPISODES_THRESHOLD
        and BADGE_FIVE_HUNDRED_EPISODES not in profile.earned_badges
    ):
        newly_earned.append(BADGE_FIVE_HUNDRED_EPISODES)

    if (
        total_watched >= THOUSAND_EPISODES_THRESHOLD
        and BADGE_THOUSAND_EPISODES not in profile.earned_badges
    ):
        newly_earned.append(BADGE_THOUSAND_EPISODES)

    # ── Time ──────────────────────────────────────────────────────────
    for badge, minutes in HOUR_BADGES:
        if profile.total_time_watched >= minutes and badge not in profile.earned_badges:
            newly_earned.append(badge)

    # ── Binge / series ───────────────────────────────────────────────
    per_show_counts = (
        WatchState.objects.filter(user_id=user_id)
        .values("episode__show_id")
        .annotate(watched_count=Count("id"))
    )
    has_binge = any(row["watched_count"] >= BINGE_MASTER_THRESHOLD for row in per_show_counts)
    if has_binge and BADGE_BINGE_MASTER not in profile.earned_badges:
        newly_earned.append(BADGE_BINGE_MASTER)

    from core.models import Watchlist
    watchlist_count = Watchlist.objects.filter(user_id=user_id).count()
    if watchlist_count >= SERIES_ADDICT_THRESHOLD and BADGE_SERIES_ADDICT not in profile.earned_badges:
        newly_earned.append(BADGE_SERIES_ADDICT)
    if watchlist_count >= HUNDRED_SHOWS_THRESHOLD and BADGE_HUNDRED_SHOWS not in profile.earned_badges:
        newly_earned.append(BADGE_HUNDRED_SHOWS)

    # ── Movies ────────────────────────────────────────────────────────
    movies_watched = MovieWatchState.objects.filter(user_id=user_id).count()
    if movies_watched >= MOVIE_LOVER_THRESHOLD and BADGE_MOVIE_LOVER not in profile.earned_badges:
        newly_earned.append(BADGE_MOVIE_LOVER)

    # ── Genre badges ─────────────────────────────────────────────────
    show_genre_map: dict[str, set] = {}
    genre_set: set[str] = set()
    for row in (
        WatchState.objects.filter(user_id=user_id)
        .values("episode__show__tmdb_id", "episode__show__genres")
        .distinct()
    ):
        sid = row["episode__show__tmdb_id"]
        for g in (row["episode__show__genres"] or []):
            genre_set.add(g)
            show_genre_map.setdefault(g, set()).add(sid)

    if len(genre_set) >= GENRE_COLLECTOR_THRESHOLD and BADGE_GENRE_COLLECTOR not in profile.earned_badges:
        newly_earned.append(BADGE_GENRE_COLLECTOR)

    def _gc(genres):
        return max((len(show_genre_map.get(g, set())) for g in genres), default=0)

    if _gc(ANIME_GENRES) >= GENRE_FAN_THRESHOLD and BADGE_ANIME_FAN not in profile.earned_badges:
        newly_earned.append(BADGE_ANIME_FAN)
    if _gc(SCI_FI_GENRES) >= GENRE_FAN_THRESHOLD and BADGE_SCI_FI_GURU not in profile.earned_badges:
        newly_earned.append(BADGE_SCI_FI_GURU)
    if _gc(HORROR_GENRES) >= GENRE_FAN_THRESHOLD and BADGE_HORROR_LOVER not in profile.earned_badges:
        newly_earned.append(BADGE_HORROR_LOVER)
    if _gc(COMEDY_GENRES) >= GENRE_FAN_THRESHOLD and BADGE_COMEDY_KING not in profile.earned_badges:
        newly_earned.append(BADGE_COMEDY_KING)
    if _gc(DOCUMENTARY_GENRES) >= GENRE_FAN_THRESHOLD and BADGE_DOCUMENTARY_BUFF not in profile.earned_badges:
        newly_earned.append(BADGE_DOCUMENTARY_BUFF)

    # ── Streak badges (read from WatchStreak) ────────────────────────
    try:
        streak = WatchStreak.objects.get(user_id=user_id)
        if streak.longest_streak >= 7 and BADGE_DAILY_STREAK_7 not in profile.earned_badges:
            newly_earned.append(BADGE_DAILY_STREAK_7)
        if streak.longest_streak >= 28 and BADGE_WEEKLY_STREAK_4 not in profile.earned_badges:
            newly_earned.append(BADGE_WEEKLY_STREAK_4)
        if streak.longest_streak >= 90 and BADGE_MONTHLY_STREAK_3 not in profile.earned_badges:
            newly_earned.append(BADGE_MONTHLY_STREAK_3)
    except WatchStreak.DoesNotExist:
        pass

    if newly_earned:
        profile.earned_badges = [*profile.earned_badges, *newly_earned]
        profile.save(update_fields=["earned_badges"])
        logger.info("recalculate_user_badges: user %s earned %s", user_id, newly_earned)


@shared_task
def recalculate_watch_streak(user_id: int):
    """
    Idempotent full-history streak recalculation for a user. Recomputes
    current_streak, longest_streak, and total_streak_days from the raw
    WatchState watched_at dates — a safety net alongside the real-time
    signal update in signals.py.

    This is O(n) in the user's watch history, but runs in a Celery worker
    so it doesn't block any request cycle. Safe to run repeatedly; always
    converges to the correct value.
    """
    # Fetch all distinct dates the user watched at least one episode
    dates_qs = (
        WatchState.objects.filter(user_id=user_id)
        .values_list("watched_at__date", flat=True)
        .order_by("watched_at__date")
        .distinct()
    )
    dates: list[date] = [d for d in dates_qs if d is not None]

    if not dates:
        return  # No watches; leave streak at defaults (0)

    total_streak_days = len(dates)
    longest = 1
    current = 1

    for i in range(1, len(dates)):
        if dates[i] == dates[i - 1] + timedelta(days=1):
            current += 1
            longest = max(longest, current)
        else:
            current = 1

    # current_streak = trailing consecutive days up to today / last watch date
    today = date.today()
    last_watch = dates[-1]
    if last_watch < today - timedelta(days=1):
        # The streak is broken (last watch was before yesterday)
        current_streak = 0
    else:
        # Recount from the end of the date list
        current_streak = 1
        for i in range(len(dates) - 1, 0, -1):
            if dates[i] == dates[i - 1] + timedelta(days=1):
                current_streak += 1
            else:
                break

    streak, _ = WatchStreak.objects.get_or_create(user_id=user_id)
    streak.current_streak = current_streak
    streak.longest_streak = max(longest, streak.longest_streak)  # never decrease
    streak.total_streak_days = total_streak_days
    streak.last_watch_date = last_watch
    streak.save(update_fields=[
        "current_streak", "longest_streak", "total_streak_days", "last_watch_date", "updated_at"
    ])
    logger.info(
        "recalculate_watch_streak: user %s → current=%d, longest=%d, total=%d",
        user_id, current_streak, longest, total_streak_days,
    )

# ──────────────────────────────────────────────────────────────────────
# TV Time import
# ──────────────────────────────────────────────────────────────────────

# An export with hundreds of unresolvable titles shouldn't write an
# unbounded blob to the job row; the client only renders a few anyway.
IMPORT_ERROR_CAP = 50


def _parse_watched_at(raw):
    """
    TV Time stamps watched_at as ISO-8601 Zulu ("2021-11-22T05:06:18Z").
    Returns an aware datetime, or None if absent/unparseable — callers
    fall back to the model default (now) rather than dropping the row.
    """
    if not raw:
        return None
    try:
        parsed = parse_datetime(raw.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return None
    if parsed is None:
        return None
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, dt_timezone.utc)
    return parsed


def _resolve_show_tmdb_id(tmdb: TMDBService, item: dict):
    """
    Map a TV Time series entry onto a TMDB show id.

    Series exports carry id.tvdb and a null id.imdb, so tvdb_id is the
    only real handle — title search is a last resort, since TMDB's first
    result for an ambiguous title ("The Office (US)") is a coin flip.
    /find/ answers in several buckets; only tv_results is a show. A tvdb
    *episode* id also resolves here, into tv_episode_results, so reading
    the wrong bucket would import an episode as a series.
    """
    tvdb_id = item.get("tvdb_id")
    if tvdb_id:
        try:
            results = tmdb.find_by_external_id(str(tvdb_id), "tvdb_id").get("tv_results") or []
            if results:
                return results[0]["id"]
        except TMDBServiceError:
            pass

    imdb_id = item.get("imdb_id")
    if imdb_id:
        try:
            results = tmdb.find_by_external_id(str(imdb_id), "imdb_id").get("tv_results") or []
            if results:
                return results[0]["id"]
        except TMDBServiceError:
            pass

    title = (item.get("title") or "").strip()
    if title:
        try:
            results = tmdb.search_shows(title).get("results") or []
            if results:
                return results[0]["tmdb_id"]
        except TMDBServiceError:
            pass
    return None


def _resolve_movie_tmdb_id(tmdb: TMDBService, item: dict):
    """
    Map a TV Time movie entry onto a TMDB movie id, via imdb_id only.

    The movies export's id.tvdb is a TV Time-internal number, NOT a real
    TVDB id — verified against live TMDB: tvdb_id=62 ("Thor: Ragnarok"
    in the export) resolves to the Buffy episode "Beer Bad", and
    tvdb_id=8 ("Avengers: Infinity War") to "Angel". Feeding it to /find/
    returns confidently wrong rows instead of erroring, so this never
    touches it. Every movie in the export has a real imdb_id.
    """
    imdb_id = item.get("imdb_id")
    if imdb_id:
        try:
            results = tmdb.find_by_external_id(str(imdb_id), "imdb_id").get("movie_results") or []
            if results:
                return results[0]["id"]
        except TMDBServiceError:
            pass

    title = (item.get("title") or "").strip()
    if title:
        try:
            results = [
                r for r in (tmdb.search_multi(title).get("results") or [])
                if r.get("media_type") == "movie"
            ]
            if results:
                return results[0]["tmdb_id"]
        except TMDBServiceError:
            pass
    return None


def _import_one_show(tmdb: TMDBService, user, item: dict, errors: list):
    """
    Returns (imported, episodes_marked, runtime_minutes_added).
    """
    title = (item.get("title") or "").strip() or "(untitled)"

    tmdb_id = _resolve_show_tmdb_id(tmdb, item)
    if tmdb_id is None:
        if len(errors) < IMPORT_ERROR_CAP:
            errors.append(f"Show not found on TMDB: '{title}'")
        return False, 0, 0

    cached_show = tmdb.get_show_details(tmdb_id)
    Watchlist.objects.get_or_create(
        user=user, show=cached_show, defaults={"status": Watchlist.Status.TO_WATCH}
    )

    # Collect watched (season, episode) -> watched_at up front so we only
    # fetch seasons that actually contain something to mark. Season 0 is
    # skipped: TVDB and TMDB disagree most on specials numbering, and the
    # export's specials are all unwatched anyway.
    wanted = {}
    for season_obj in item.get("seasons") or []:
        season_num = season_obj.get("season_number")
        if season_num is None or season_num == 0:
            continue
        for ep_obj in season_obj.get("episodes") or []:
            if not ep_obj.get("is_watched"):
                continue
            ep_num = ep_obj.get("episode_number")
            if ep_num is None:
                continue
            wanted[(season_num, ep_num)] = _parse_watched_at(ep_obj.get("watched_at"))

    if not wanted:
        return True, 0, 0

    # Diff against what's already known locally before touching TMDB again:
    # a (season, episode) already cached from a prior sync/import AND
    # already marked watched for this user needs no season re-fetch at
    # all. This is what makes re-importing an already-fully-processed show
    # (the common case on a retried/resumed import) cost nothing beyond
    # the one unavoidable id-resolution call above — not a second full
    # pass of season lookups this show already went through last time.
    all_season_numbers = {s for s, _ in wanted}
    cached_episode_ids = {
        (e.season_number, e.episode_number): e.tmdb_id
        for e in CachedEpisode.objects.filter(
            show=cached_show, season_number__in=all_season_numbers
        )
    }
    already = set(
        WatchState.objects.filter(user=user, episode__show=cached_show).values_list(
            "episode_id", flat=True
        )
    )
    still_needed = {
        key: watched_at
        for key, watched_at in wanted.items()
        if cached_episode_ids.get(key) not in already
    }
    if not still_needed:
        return True, 0, 0

    season_numbers = {s for s, _ in still_needed}
    for season_num in sorted(season_numbers):
        try:
            tmdb.get_season_episodes(tmdb_id, season_num)
        except TMDBServiceError:
            if len(errors) < IMPORT_ERROR_CAP:
                errors.append(f"Could not fetch '{title}' season {season_num}")

    episodes = {
        (e.season_number, e.episode_number): e
        for e in CachedEpisode.objects.filter(
            show=cached_show, season_number__in=season_numbers
        )
    }

    today = timezone.now().date()
    rows = []
    runtime = 0
    for key, watched_at in still_needed.items():
        episode = episodes.get(key)
        if episode is None or episode.tmdb_id in already:
            continue
        # A future air date against a watched episode means TVDB/TMDB
        # numbering diverged for this show — importing it would attach
        # real history to the wrong episode. air_date=None is allowed:
        # TMDB simply hasn't dated many older episodes, and dropping
        # those would silently lose genuine history.
        if episode.air_date is not None and episode.air_date > today:
            continue
        row = WatchState(user=user, episode=episode)
        if watched_at:
            row.watched_at = watched_at
        rows.append(row)
        runtime += episode.runtime_minutes or 0

    if rows:
        WatchState.objects.bulk_create(rows, batch_size=500, ignore_conflicts=True)
    return True, len(rows), runtime


def _import_one_movie(tmdb: TMDBService, user, item: dict, errors: list):
    """
    Returns (imported, runtime_minutes_added).
    """
    title = (item.get("title") or "").strip() or "(untitled)"

    tmdb_id = _resolve_movie_tmdb_id(tmdb, item)
    if tmdb_id is None:
        if len(errors) < IMPORT_ERROR_CAP:
            errors.append(f"Movie not found on TMDB: '{title}'")
        return False, 0

    cached_movie = tmdb.get_movie_details(tmdb_id)
    MovieWatchlist.objects.get_or_create(user=user, movie=cached_movie)

    if not item.get("is_watched"):
        return True, 0

    # A future release date against a watched movie means the matched TMDB
    # record is probably wrong (e.g. resolved to a remake/different title
    # than the one the user actually watched) — same reasoning as the
    # air_date guard in _import_one_show above. Deliberately NOT
    # has_released(): that helper treats a null date as "not released" for
    # the user-initiated toggle gate, but here we're trusting an external
    # import's evidence (TV Time already reported this as watched) unless
    # we have positive proof of a mismatch — a null release_date (TMDB
    # hasn't dated the movie) must be allowed through, not treated as
    # unreleased, or genuine history would be silently dropped.
    today = timezone.now().date()
    if cached_movie.release_date is not None and cached_movie.release_date > today:
        return True, 0

    watched_at = _parse_watched_at(item.get("watched_at"))
    _, created = MovieWatchState.objects.get_or_create(
        user=user,
        movie=cached_movie,
        defaults={"watched_at": watched_at} if watched_at else {},
    )
    return True, (cached_movie.runtime_minutes or 0) if created else 0


IMPORT_CHUNK_SIZE = 10  # shows+movies processed per invocation, see docstring below


def _payload_counts(job_id: str) -> tuple[int, int]:
    """(len(payload["shows"]), len(payload["movies"])) computed in Postgres.

    Returns two integers instead of shipping the whole ~3MB jsonb over the
    wire just to call len() on it — see _payload_slice.
    """
    row = (
        ImportJob.objects.filter(pk=job_id)
        .annotate(
            n_shows=RawSQL(
                "coalesce(jsonb_array_length(payload -> 'shows'), 0)",
                (),
                output_field=IntegerField(),
            ),
            n_movies=RawSQL(
                "coalesce(jsonb_array_length(payload -> 'movies'), 0)",
                (),
                output_field=IntegerField(),
            ),
        )
        .values("n_shows", "n_movies")
        .first()
    )
    if row is None:
        return 0, 0
    return row["n_shows"], row["n_movies"]


def _payload_slice(job_id: str, key: str, start: int, end: int) -> list:
    """payload[key][start:end], sliced inside Postgres.

    The whole reason run_tvtime_import defers `payload`: a chunk needs
    IMPORT_CHUNK_SIZE items but ImportJob.objects.get() shipped the entire
    multi-MB jsonb out of the database on every one of a job's ~N/10
    invocations (and again on every resume_stalled_imports re-enqueue),
    which was the dominant source of this project's Postgres egress bill.
    jsonpath ranges are inclusive at both ends, hence `end - 1`; callers
    clamp start/end against _payload_counts so the range is never
    out of bounds.
    """
    if end <= start:
        return []
    row = (
        ImportJob.objects.filter(pk=job_id)
        .annotate(
            chunk=RawSQL(
                "coalesce("
                "  jsonb_path_query_array("
                "    payload -> %s,"
                "    ('$[' || %s::int || ' to ' || %s::int || ']')::jsonpath"
                "  ), '[]'::jsonb)",
                (key, start, end - 1),
                output_field=JSONField(),
            )
        )
        .values("chunk")
        .first()
    )
    return (row or {}).get("chunk") or []


@shared_task(bind=True, soft_time_limit=300, time_limit=330)
def run_tvtime_import(self, job_id: str):
    """
    Resolve a staged TV Time export against TMDB and write watch state,
    one bounded chunk at a time.

    Runs here rather than in the request because a full 200-series export
    is ~1,100 sequential TMDB round-trips (find + details + one per
    season) — minutes, not seconds. The DB writes are incidental; the
    HTTP calls are the entire cost, which is why bulk_create alone would
    not have kept this inside a request.

    Chunked + resumable: each invocation processes at most
    IMPORT_CHUNK_SIZE items. job.processed is the resume cursor — it's
    saved to the DB after every single item below, so it survives a
    soft-time-limit hit, a hard time_limit SIGKILL, or the whole worker
    container restarting mid-chunk. If work remains after a chunk, this
    task re-enqueues itself for the rest instead of looping through the
    whole payload in one invocation. A 300+ show library that used to
    need one ~25min invocation (routinely hitting SoftTimeLimitExceeded
    on Render's single-concurrency free-tier worker, per the reported
    symptom) now runs as many short chunks, none of which come close to
    the time limit or block every other user's badges/streaks/push
    notifications for anywhere near as long.

    soft_time_limit=5min/time_limit=5.5min: sized for one chunk, not the
    whole export. The original 25min budget covered ~1,100 calls across a
    full ~200-series export (~1.4s/call average); at IMPORT_CHUNK_SIZE=10,
    5 minutes is a ~30s/item budget — ~20x that average pace, comfortable
    headroom for a season-heavy outlier show, while still failing (and
    resuming, see below) fast if something is genuinely stuck, rather
    than tying up the worker for 25+ minutes as before.
    SoftTimeLimitExceeded is a normal Exception subclass, caught by the
    try/except below like any other failure.

    Only a job that finishes all its chunks (status=SUCCESS) clears
    payload — a FAILED job (this chunk's soft-time-limit hit, or an
    orphaned job TVTimeImportView closed out) keeps both its payload and
    its correct `processed` cursor, so the view can resume it on the next
    matching submission instead of reprocessing already-completed items
    from zero. _import_one_show's own diff against locally-cached
    episodes/WatchState additionally makes a resumed *or* freshly
    resubmitted run cheap even without relying on this cursor.

    bulk_create deliberately bypasses WatchState's post_save badge/streak
    signals — firing them thousands of times would be pathological. Both
    idempotent recalculation tasks run once, only when every chunk of the
    job has completed, and total_time_watched is incremented per chunk,
    mirroring the F() pattern WatchStateToggleView already uses.
    """
    try:
        job = ImportJob.objects.defer("payload").get(pk=job_id)
    except ImportJob.DoesNotExist:
        logger.warning("run_tvtime_import: job %s vanished before start", job_id)
        return

    n_shows, n_movies = _payload_counts(job_id)
    total_items = n_shows + n_movies

    if job.status == ImportJob.Status.PENDING:
        job.status = ImportJob.Status.RUNNING
        job.save(update_fields=["status", "updated_at"])

    tmdb = TMDBService(wait_on_rate_limit=True)
    user = job.user
    errors = list(job.errors)
    episodes_marked = job.episodes_marked
    runtime_added = 0
    start = job.processed
    chunk_end = min(start + IMPORT_CHUNK_SIZE, total_items)

    # Only this chunk's items leave Postgres. Same traversal order as
    # before: absolute indices 0..n_shows-1 are shows, the rest movies.
    chunk = [
        ("show", item)
        for item in _payload_slice(job_id, "shows", start, min(chunk_end, n_shows))
    ] + [
        ("movie", item)
        for item in _payload_slice(
            job_id, "movies", max(start - n_shows, 0), max(chunk_end - n_shows, 0)
        )
    ]

    try:
        for offset, (kind, item) in enumerate(chunk):
            idx = start + offset
            if kind == "show":
                try:
                    imported, marked, runtime = _import_one_show(tmdb, user, item, errors)
                    if imported:
                        job.shows_imported += 1
                        episodes_marked += marked
                        runtime_added += runtime
                    else:
                        job.shows_skipped += 1
                except Exception as exc:  # one bad show must not kill the run
                    logger.exception("run_tvtime_import: show failed")
                    if len(errors) < IMPORT_ERROR_CAP:
                        errors.append(f"Error importing show '{item.get('title')}': {exc}")
                    job.shows_skipped += 1
            else:
                try:
                    imported, runtime = _import_one_movie(tmdb, user, item, errors)
                    if imported:
                        job.movies_imported += 1
                        runtime_added += runtime
                    else:
                        job.movies_skipped += 1
                except Exception as exc:
                    logger.exception("run_tvtime_import: movie failed")
                    if len(errors) < IMPORT_ERROR_CAP:
                        errors.append(f"Error importing movie '{item.get('title')}': {exc}")
                    job.movies_skipped += 1

            job.processed = idx + 1
            job.save(update_fields=[
                "processed", "shows_imported", "shows_skipped",
                "movies_imported", "movies_skipped", "updated_at",
            ])

        job.episodes_marked = episodes_marked
        job.errors = errors
        job.save(update_fields=["episodes_marked", "errors", "updated_at"])

        if runtime_added:
            UserProfile.objects.filter(user=user).update(
                total_time_watched=F("total_time_watched") + runtime_added
            )

        if job.processed < total_items:
            # More work remains — hand off to a fresh invocation instead of
            # continuing the loop here, so no single invocation's real
            # TMDB-bound work can approach the time limit either.
            run_tvtime_import.apply_async(args=[job_id], countdown=1)
            return

        # bulk_create skipped every post_save badge/streak signal; these
        # two idempotent tasks are the documented safety net for exactly
        # this. Run inline, only now that every chunk is done — we are
        # already off the request path.
        recalculate_user_badges(user.id)
        recalculate_watch_streak(user.id)

        # Same bulk_create signal-bypass reason as above: signals.py's
        # cache-invalidation receivers never fired for any of this job's
        # writes, so the Shows/Movies Hub response cache needs an explicit
        # bust here or it would keep serving pre-import data for up to
        # CACHE_TTL_SECONDS after a big import completes.
        cache.delete(watchlist_cache_key(user.id))
        cache.delete(movie_watchlist_cache_key(user.id))
        _bust_analytics_dashboard_and_statistics_cache(user.id)

        job.status = ImportJob.Status.SUCCESS
        job.payload = {}  # staged input is dead weight once the run is truly over
        payload_changed = True
    except Exception as exc:
        logger.exception("run_tvtime_import: job %s failed", job_id)
        job.status = ImportJob.Status.FAILED
        job.detail = str(exc)
        # payload and processed are deliberately left intact — see docstring.
        payload_changed = False

    job.finished_at = timezone.now()
    # Explicit update_fields, not a bare save(): on the FAILED path the
    # multi-MB `payload` field is deliberately untouched above, and a bare
    # save() would still re-serialize and rewrite that same multi-MB value
    # back to Postgres on every failure — exactly the path already under
    # stress (worker/DB contention) that caused the failure in the first
    # place. Only include "payload" when this run actually changed it
    # (the SUCCESS path, clearing it to {}).
    update_fields = ["status", "detail", "finished_at", "updated_at"]
    if payload_changed:
        update_fields.append("payload")
    job.save(update_fields=update_fields)
    logger.info(
        "run_tvtime_import: job %s %s - %d/%d processed, %d shows, %d movies, %d episodes marked",
        job_id, job.status, job.processed, total_items,
        job.shows_imported, job.movies_imported, episodes_marked,
    )


# A stalled RUNNING/PENDING job has gone quiet for at least this long.
# job.processed is saved after every single show/movie (not just once per
# chunk), so `updated_at` only goes stale on a job that's genuinely stuck —
# a chunk actually working updates it well inside this window. Comfortably
# longer than run_tvtime_import's own hard time_limit (330s) so a chunk
# that is legitimately still mid-flight is never mistaken for stalled.
STALLED_IMPORT_AFTER = timedelta(minutes=6)


@shared_task
def resume_stalled_imports():
    """
    Self-heals an import job that got orphaned mid-run.

    run_tvtime_import chains itself: each chunk that finishes with work
    remaining calls `run_tvtime_import.apply_async(args=[job_id], countdown=1)`
    to schedule the next one. That chain has a single point of failure — if
    the container is killed at just the wrong instant (Render "Instance
    failed", or render-start.sh's `wait -n` reacting to any of gunicorn/
    worker/beat dying), or the broker message from that apply_async is
    simply lost, nothing is left to continue the job. It then sits at
    RUNNING with whatever `processed` it last reached, forever — exactly
    the reported symptom (a 466-item import stuck at 69/466 for a day).

    Wired to Celery beat (CELERY_BEAT_SCHEDULE) so this runs every 5
    minutes without any user action. Re-enqueuing a chunk that turns out
    to still genuinely be in flight (possible with CELERY_TASK_ACKS_LATE's
    redelivery) is safe, not just harmless: run_tvtime_import's own
    `processed` cursor plus _import_one_show/_import_one_movie's dedup
    against already-written WatchState/MovieWatchState rows makes a
    duplicate invocation redundant work at worst, never a double-count or
    corrupted result.
    """
    cutoff = timezone.now() - STALLED_IMPORT_AFTER
    stalled_ids = list(
        ImportJob.objects.filter(
            status__in=[ImportJob.Status.PENDING, ImportJob.Status.RUNNING],
            updated_at__lt=cutoff,
        ).values_list("id", flat=True)
    )
    for job_id in stalled_ids:
        logger.warning("resume_stalled_imports: re-enqueueing stalled job %s", job_id)
        run_tvtime_import.delay(str(job_id))
    if stalled_ids:
        logger.info("resume_stalled_imports: resumed %d stalled job(s)", len(stalled_ids))
