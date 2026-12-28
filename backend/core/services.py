"""
backend/core/services.py

Thin proxy layer over TMDB v3. Every method checks the local cache
tables first (see models.py) and only reaches out to TMDB when the
cached row is missing or stale, keeping Glix's shared TMDB
API key comfortably under rate limits regardless of user count.
"""

import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from typing import Any, Optional

import requests
from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.http import parse_http_date_safe
from urllib3.util.retry import Retry

from core.cache_utils import safe_cache_get, safe_cache_set
from core.models import CachedEpisode, CachedShow, MovieCache

logger = logging.getLogger(__name__)

TMDB_BASE_URL = "https://api.themoviedb.org/3"
CACHE_TTL = timedelta(hours=12)
RELEASE_WINDOW_CACHE_TTL = timedelta(hours=1)

# Phase 83 perf (TTL audit): credits and videos (trailer/teaser) for an
# already-cached show/movie essentially never change day to day — a cast
# correction or a newly-added trailer is a rare event, not a daily
# occurrence, so the 12h TTL these shared the *_PROVIDERS_CACHE_TTL below
# with was needlessly re-fetching identical data from TMDB many times a
# week per popular title. external_ids already gets this same 30-day
# treatment (get_external_ids, above) — this just catches up the sibling
# caches that were still on the generic 12h default.
TMDB_STATIC_METADATA_CACHE_TTL = 7 * 24 * 3600  # 7 days: credits, videos

# Watch-provider availability is the one of this group that's genuinely
# volatile — a title can leave or join a streaming service with no notice,
# and a user seeing a stale "available on X" is a real, noticeable wrong
# answer (unlike a slightly-stale cast list). Left at the original cadence.
TMDB_PROVIDERS_CACHE_TTL = 43200  # 12 hours


def _parse_tmdb_date(raw: Optional[str]) -> Optional[date]:
    """TMDB dates are "YYYY-MM-DD" strings or absent. Parsed to a real
    `date` here rather than passed straight into a DateField's
    `defaults=` dict: `update_or_create`'s returned instance carries
    whatever was in `defaults` via plain attribute assignment, which
    Django does NOT type-coerce (only a DB round-trip does, via the
    driver's date adapter) — a caller comparing e.g. `movie.release_date
    > some_date` on the fresh, not-yet-reloaded instance from a cold
    cache miss would TypeError on str vs. date. Bit Phase 74's movie
    release-date gate in `_import_one_movie` (`tasks.py`) via
    `get_movie_details()`; fixed at the source here so every current and
    future caller of get_show_details/get_movie_details gets a real
    `date` regardless of whether the instance came from a fresh fetch or
    an existing DB row.
    """
    if not raw:
        return None
    try:
        return datetime.strptime(raw, "%Y-%m-%d").date()
    except (ValueError, TypeError):
        return None

WRITER_JOBS = {"Writer", "Story", "Teleplay", "Screenplay"}

# TMDB v3 auth is a bare `api_key` query param (this project's secret is a
# 32-char classic key, not a v4 JWT read-access token — the two are not
# interchangeable, so this cannot simply move to `Authorization: Bearer`).
# urllib3's own retry logger logs the full request URL — key included — on
# every retried request (`Retrying (...) after connection broken by ...:
# /3/find/372264?api_key=<real key>&...`), landing in plaintext in any log
# aggregator. Redact it at the logger, not by silencing the warning
# entirely — the retry signal itself is still useful diagnostically.
_API_KEY_PATTERN = re.compile(r"(api_key=)[^&\s]+")


class _RedactApiKeyFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str) and "api_key=" in record.msg:
            record.msg = _API_KEY_PATTERN.sub(r"\1***", record.msg)
        if record.args:
            record.args = tuple(
                _API_KEY_PATTERN.sub(r"\1***", a) if isinstance(a, str) and "api_key=" in a else a
                for a in record.args
            )
        return True


_urllib3_pool_logger = logging.getLogger("urllib3.connectionpool")
if not any(isinstance(f, _RedactApiKeyFilter) for f in _urllib3_pool_logger.filters):
    _urllib3_pool_logger.addFilter(_RedactApiKeyFilter())


_shared_tmdb_session: Optional[requests.Session] = None
_shared_tmdb_session_lock = threading.Lock()


def _get_shared_tmdb_session() -> requests.Session:
    """
    One `requests.Session` (with its connection pool + retry adapter) per
    process, lazily built on first use and reused by every `TMDBService()`
    instantiation after that — see the comment in `TMDBService.__init__`.

    Lock-guarded: gunicorn now runs this process with multiple threads
    (render-start.sh, --worker-class gthread), so the first few concurrent
    requests after a cold start could otherwise race this check-then-set
    and each build their own throwaway Session before the global settles.
    Harmless on its own (each Session is independently valid), but the lock
    makes it deterministic for the same cost a single dict lookup already has.
    """
    global _shared_tmdb_session
    if _shared_tmdb_session is not None:
        return _shared_tmdb_session

    with _shared_tmdb_session_lock:
        if _shared_tmdb_session is not None:
            return _shared_tmdb_session

        from requests.adapters import HTTPAdapter
        session = requests.Session()
        # total=4/backoff_factor=1 previously had a worst case of 1+2+4+8=15s of
        # pure backoff sleep alone (urllib3's exponential formula), on top of the
        # actual request time per attempt — easily 15-20s+ for a single TMDB call
        # that keeps hitting 429/5xx. Several views (DiscoverFeedView, movie/show
        # detail's parallel credits/providers/recommendations fetches) make
        # multiple TMDB calls per request, compounding the odds any one of them
        # hits this. That could exceed the frontend's axios timeout (lib/api.ts)
        # even though the backend was still working — surfacing as a raw
        # "Network Error" to the user for what was actually a transient TMDB
        # rate-limit.
        #
        # Phase 74/Group J: the total=3/backoff_factor=0.5 tightened here
        # previously still had a real worst case of ~43.5s — total=3 means
        # 4 attempts, and this comment counted only the 3.5s of backoff
        # *sleep* between them, ignoring that each attempt also carries its
        # own `timeout` (10s at the time) as connect+read budget: 4×10s +
        # 3.5s ≈ 43.5s, comfortably past axios's 15s client-side timeout
        # (api.ts) even though the backend was still legitimately working.
        # total=2 (3 attempts) × TMDBService's now-4s default timeout +
        # backoff (0.5+1=1.5s) ≈ 13.5s worst case, inside the client's
        # budget with margin for TLS/serialization overhead — see
        # TMDBService.__init__'s `timeout` default below.
        retry_strategy = _TMDBRetry(
            total=2,
            status_forcelist=[500, 502, 503, 504],
            allowed_methods=["HEAD", "GET", "OPTIONS"],
            backoff_factor=0.5,
        )
        adapter = HTTPAdapter(max_retries=retry_strategy, pool_maxsize=20)
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        _shared_tmdb_session = session
        return session


class _TMDBRetry(Retry):
    def is_retry(self, method, status_code, has_retry_after=False):
        # Surface TMDB's cooldown immediately. Waiting here ties up a web worker
        # and used to disguise an exhausted 429 as a generic 502.
        return status_code != 429 and super().is_retry(method, status_code, has_retry_after)


class TMDBServiceError(Exception):
    """Raised when TMDB is unreachable AND no local cache fallback exists."""

class TMDBNotFoundError(TMDBServiceError):
    """Raised when TMDB returns a 404."""

class TMDBRateLimitError(TMDBServiceError):
    """Raised when TMDB returns a 429."""

    def __init__(self, message, *, retry_after=None):
        super().__init__(message)
        self.retry_after = retry_after


# TMDB has no dedicated "Anime" genre. Documented heuristic (Phase K, mirrors
# client-mobile/lib/anime.ts exactly — one definition, not two): TMDB's
# Animation genre (id 16, same for both /discover/tv and /discover/movie)
# combined with Japanese as the original language.
ANIME_GENRE_ID = 16
ANIME_ORIGINAL_LANGUAGE = "ja"


class TMDBService:
    """
    Usage:
        tmdb = TMDBService()
        show = tmdb.get_show_details(1396)
    """

    # A background job's patience with TMDB's rate limit, per request.
    RATE_LIMIT_WAITS = 2
    RATE_LIMIT_MAX_WAIT_SECONDS = 10

    def __init__(self, api_key: Optional[str] = None, timeout: int = 4, wait_on_rate_limit: bool = False):
        self.api_key = api_key or getattr(settings, "TMDB_API_KEY", None)
        if not self.api_key:
            logger.warning(
                "TMDB_API_KEY is not configured; TMDBService will only "
                "serve from local cache and will raise on cache misses."
            )
        self.timeout = timeout
        # Off for page requests: waiting would hold a web worker. The TV Time
        # import turns it on, because it skips a title for good on an error.
        self.rate_limit_waits = self.RATE_LIMIT_WAITS if wait_on_rate_limit else 0
        # Every view/task instantiates `TMDBService()` fresh per call (by
        # design — it's a thin, stateless-except-for-the-session wrapper).
        # Building a brand new `requests.Session` + `HTTPAdapter` each time
        # meant every single TMDB call paid a full TCP+TLS handshake to
        # TMDB's servers instead of reusing a warm keep-alive connection —
        # real, measurable latency on every request, worst on pages that
        # fire several TMDB calls in parallel (DiscoverFeedView, show/movie
        # detail's credits+providers+recommendations). Shared once per
        # process instead — safe: gunicorn workers are long-lived, urllib3's
        # connection pool is safe to share across a worker's requests, and
        # nothing about the retry/adapter config varies per instance.
        self.session = _get_shared_tmdb_session()

    # ------------------------------------------------------------------
    # Internal request helper
    # ------------------------------------------------------------------
    def _request(self, path: str, params: Optional[dict] = None, use_cache: bool = False, cache_ttl: int = 3600) -> Optional[dict]:
        if not self.api_key:
            return None

        query = {"api_key": self.api_key}
        if params:
            query.update(params)

        cache_key = None
        if use_cache:
            import hashlib
            import json
            # Hash path + params to get stable cache key
            key_str = f"{path}:{json.dumps(params, sort_keys=True)}"
            cache_key = "tmdb_api_" + hashlib.md5(key_str.encode()).hexdigest()
            cached = safe_cache_get(cache_key)
            if cached is not None:
                return cached

        url = f"{TMDB_BASE_URL}{path}"
        try:
            for waits_left in range(self.rate_limit_waits, -1, -1):
                response = self.session.get(url, params=query, timeout=self.timeout)
                if response.status_code != 429:
                    break
                hint = response.headers.get("Retry-After", "")
                retry_at = parse_http_date_safe(hint)
                if retry_at is not None:
                    retry_after = str(max(0, retry_at - int(timezone.now().timestamp())))
                else:
                    retry_after = hint if re.fullmatch(r"[0-9]{1,10}", hint) else None
                logger.warning("tmdb_429 endpoint=%s retry_after=%s", path, retry_after or "-")
                if not waits_left:
                    raise TMDBRateLimitError("TMDB rate limit exceeded.", retry_after=retry_after)
                time.sleep(min(int(retry_after or 1), self.RATE_LIMIT_MAX_WAIT_SECONDS))
            response.raise_for_status()
            data = response.json()
            if use_cache and cache_key:
                safe_cache_set(cache_key, data, timeout=cache_ttl)
            return data
        except requests.exceptions.Timeout:
            logger.error("TMDB request timed out: %s", url)
        except requests.exceptions.HTTPError as exc:
            logger.error("TMDB HTTP error on %s: %s", url, exc)
            if exc.response is not None:
                if exc.response.status_code == 404:
                    raise TMDBNotFoundError("Resource not found on TMDB.")
        except requests.exceptions.RequestException as exc:
            logger.error("TMDB request failed on %s: %s", url, exc)
        return None

    @staticmethod
    def _is_stale(last_synced_at) -> bool:
        return timezone.now() - last_synced_at > CACHE_TTL

    # ------------------------------------------------------------------
    # Shows
    # ------------------------------------------------------------------
    def get_show_details(self, tmdb_id: int) -> CachedShow:
        cached = CachedShow.objects.filter(pk=tmdb_id).first()
        if cached is not None and not self._is_stale(cached.last_synced_at):
            return cached

        try:
            payload = self._request(
                f"/tv/{tmdb_id}", params={"append_to_response": "aggregate_credits,watch/providers,videos"}
            )
        except TMDBRateLimitError:
            if cached is not None:
                return cached
            raise
        if payload is None:
            if cached is not None:
                logger.info("TMDB unreachable, serving stale cache for show %s", tmdb_id)
                return cached
            raise TMDBServiceError(f"Show {tmdb_id} unavailable from TMDB and not cached.")

        status_map = {
            "Returning Series": CachedShow.Status.RETURNING,
            "Ended": CachedShow.Status.ENDED,
            "Canceled": CachedShow.Status.CANCELED,
            "In Production": CachedShow.Status.IN_PRODUCTION,
        }

        # TMDB knows a season/episode premiere date before that season's
        # individual episodes are otherwise announced (e.g. "Season 4,
        # Episode 1, TBA title, airs in 28 days" with no other Season 4
        # episode data yet) — captured here so a freshly-announced season
        # surfaces in the Upcoming tab without waiting on get_season_episodes()
        # to have cached that season at all.
        next_ep = payload.get("next_episode_to_air") or {}
        next_season_number = next_ep.get("season_number")
        next_episode_number = next_ep.get("episode_number")

        # Bug fix: next_episode_air_datetime is the exact TVmaze-derived
        # instant for whichever episode is currently "next" — but it's only
        # ever WRITTEN by sync_show_air_time (core/airtime.py), which runs
        # on a much slower cadence than this 12h TMDB refresh (see
        # AIRTIME_RECHECK_AFTER and friends). Every other next_episode_*
        # field below is safe to blindly overwrite from the fresh TMDB
        # payload because TMDB is their only source of truth. This one
        # isn't: if we put the OLD next_episode_air_datetime value into
        # `defaults` unconditionally, it would keep being served as the
        # NEW next episode's air time the moment TMDB advances which
        # episode is "next" (a new episode airs, a season starts) — a real
        # wrong-time bug, not just a coverage gap, and one that could
        # persist for however long it takes the next TVmaze recheck to
        # land.
        #
        # Fix: only carry the stored instant forward when the incoming
        # (season, episode) pair is UNCHANGED from what's already cached —
        # then it still describes the same episode and is still correct.
        # Whenever it changed (including from/to None), null it and try a
        # no-network re-derivation from CachedEpisode.air_datetime first:
        # if TVmaze already synced this exact episode as a regular episode
        # before it became "next" (common — a season's episodes are
        # usually cached well before the previous one finishes airing),
        # that row's instant is exactly what next_episode_air_datetime
        # should be, and this recovers it without waiting on the next
        # monthly TVmaze sweep.
        if (
            cached is not None
            and cached.next_episode_season_number == next_season_number
            and cached.next_episode_number == next_episode_number
        ):
            next_episode_air_datetime = cached.next_episode_air_datetime
        else:
            next_episode_air_datetime = None
            if next_season_number is not None and next_episode_number is not None:
                next_episode_air_datetime = (
                    CachedEpisode.objects.filter(
                        show_id=tmdb_id,
                        season_number=next_season_number,
                        episode_number=next_episode_number,
                    )
                    .values_list("air_datetime", flat=True)
                    .first()
                )

        show, _ = CachedShow.objects.update_or_create(
            tmdb_id=tmdb_id,
            defaults={
                "title": payload.get("name", ""),
                "overview": payload.get("overview", ""),
                "poster_path": payload.get("poster_path"),
                "backdrop_path": payload.get("backdrop_path"),
                "first_air_date": _parse_tmdb_date(payload.get("first_air_date")),
                "status": status_map.get(payload.get("status"), CachedShow.Status.RETURNING),
                "vote_average": payload.get("vote_average", 0.0),
                "total_seasons": payload.get("number_of_seasons", 0),
                "total_episodes": payload.get("number_of_episodes", 0),
                "original_language": payload.get("original_language", ""),
                "genres": [g["name"] for g in payload.get("genres", [])],
                "networks": [
                    name
                    for n in payload.get("networks", [])
                    if isinstance(n, dict) and (name := n.get("name"))
                ],
                "next_episode_air_date": _parse_tmdb_date(next_ep.get("air_date")),
                "next_episode_season_number": next_season_number,
                "next_episode_number": next_episode_number,
                "next_episode_name": next_ep.get("name") or None,
                "next_episode_air_datetime": next_episode_air_datetime,
            },
        )

        if "aggregate_credits" in payload:
            safe_cache_set(f"tmdb_show_credits_{tmdb_id}", payload["aggregate_credits"], timeout=TMDB_STATIC_METADATA_CACHE_TTL)
        if "watch/providers" in payload:
            safe_cache_set(f"tmdb_show_providers_{tmdb_id}", payload["watch/providers"], timeout=TMDB_PROVIDERS_CACHE_TTL)
        if "videos" in payload:
            safe_cache_set(f"tmdb_show_videos_{tmdb_id}", payload["videos"].get("results", []), timeout=TMDB_STATIC_METADATA_CACHE_TTL)

        return show

    # ------------------------------------------------------------------
    # Movies
    # ------------------------------------------------------------------
    def get_movie_details(self, tmdb_id: int) -> MovieCache:
        """
        Cache-first fetch of TMDB /movie/{id}. Returns a MovieCache
        instance, creating or updating it on a TMDB hit. Falls back to
        stale cache when TMDB is unreachable.
        """
        cached = MovieCache.objects.filter(pk=tmdb_id).first()
        if cached is not None and not self._is_stale(cached.last_synced_at):
            return cached

        try:
            payload = self._request(
                f"/movie/{tmdb_id}", params={"append_to_response": "credits,watch/providers,videos"}
            )
        except TMDBRateLimitError:
            if cached is not None:
                return cached
            raise
        if payload is None:
            if cached is not None:
                logger.info("TMDB unreachable, serving stale cache for movie %s", tmdb_id)
                return cached
            raise TMDBServiceError(f"Movie {tmdb_id} unavailable from TMDB and not cached.")

        genres = ", ".join(g["name"] for g in payload.get("genres", []))
        movie, _ = MovieCache.objects.update_or_create(
            tmdb_id=tmdb_id,
            defaults={
                "title": payload.get("title", ""),
                "overview": payload.get("overview", ""),
                "poster_path": payload.get("poster_path"),
                "backdrop_path": payload.get("backdrop_path"),
                "release_date": _parse_tmdb_date(payload.get("release_date")),
                "runtime_minutes": payload.get("runtime") or 0,
                "genres_string": genres,
                "vote_average": payload.get("vote_average", 0.0),
                "original_language": payload.get("original_language", ""),
            },
        )
        
        if "credits" in payload:
            safe_cache_set(f"tmdb_movie_credits_{tmdb_id}", payload["credits"], timeout=TMDB_STATIC_METADATA_CACHE_TTL)
        if "watch/providers" in payload:
            safe_cache_set(f"tmdb_movie_providers_{tmdb_id}", payload["watch/providers"], timeout=TMDB_PROVIDERS_CACHE_TTL)
        if "videos" in payload:
            safe_cache_set(f"tmdb_movie_videos_{tmdb_id}", payload["videos"].get("results", []), timeout=TMDB_STATIC_METADATA_CACHE_TTL)

        return movie

    # ------------------------------------------------------------------
    def search_shows(self, query: str, page: int = 1) -> dict[str, Any]:
        """
        Lightweight, non-cached TMDB search. Results are transient (the
        user is browsing, not tracking yet), so nothing is written to
        CachedShow until they explicitly add a result to their
        watchlist, which re-fetches full details via get_show_details.
        """
        payload = self._request("/search/tv", params={"query": query, "page": page}, use_cache=True)
        if payload is None:
            raise TMDBServiceError(f"Search for '{query}' failed and has no cache fallback.")

        results = [
            {
                "tmdb_id": item.get("id"),
                "title": item.get("name", ""),
                "overview": item.get("overview", ""),
                "poster_path": item.get("poster_path"),
                "first_air_date": item.get("first_air_date") or None,
                "vote_average": item.get("vote_average", 0.0),
            }
            for item in payload.get("results", [])
        ]
        return {
            "page": payload.get("page", page),
            "total_pages": payload.get("total_pages", 1),
            "total_results": payload.get("total_results", len(results)),
            "results": results,
        }

    # ------------------------------------------------------------------
    # Recommendations (not cached — same reasoning as search_shows)
    # ------------------------------------------------------------------
    def get_library_posters(self, kind: str, tmdb_id: int) -> list[str]:
        data = self._request(f"/{kind}/{tmdb_id}/images", use_cache=True, cache_ttl=86400)
        if not data:
            return []
        paths = (item.get("file_path") for item in data.get("posters", []))
        return list(dict.fromkeys(p for p in paths if p and re.fullmatch(r"/[\w-]+\.(jpg|png|webp)", p)))[:16]

    def get_profile_backdrops(self, kind: str, tmdb_id: int) -> list[str]:
        data = self._request(f"/{kind}/{tmdb_id}/images", use_cache=True, cache_ttl=86400)
        if data is None:
            raise TMDBServiceError("Could not load backdrops.")
        paths = (item.get("file_path") for item in data.get("backdrops", []))
        return list(dict.fromkeys(p for p in paths if isinstance(p, str) and
                                  re.fullmatch(r"/[a-zA-Z0-9_-]+\.(jpg|png|webp)", p)))[:18]

    def get_recommendations(self, tmdb_show_id: int, page: int = 1) -> dict[str, Any]:
        payload = self._request(f"/tv/{tmdb_show_id}/recommendations", params={"page": page}, use_cache=True)
        if payload is None:
            raise TMDBServiceError(f"Recommendations for show {tmdb_show_id} unavailable.")

        results = [
            {
                "tmdb_id": item.get("id"),
                "title": item.get("name", ""),
                "poster_path": item.get("poster_path"),
                # TMDB always includes these on a recommendation item; kept
                # so app/show/[id].tsx's recommendation cards can pass a
                # complete optimistic-routing param set (title/poster/
                # backdrop/overview/vote_average) to the next show screen,
                # same as every other tap-through entry point in the app.
                "backdrop_path": item.get("backdrop_path"),
                "overview": item.get("overview", ""),
                "vote_average": item.get("vote_average", 0.0),
                "first_air_date": item.get("first_air_date") or None,
            }
            for item in payload.get("results", [])
        ]
        return {
            "page": payload.get("page", page),
            "total_pages": payload.get("total_pages", 1),
            "total_results": payload.get("total_results", len(results)),
            "results": results,
        }

    # ------------------------------------------------------------------
    # Discovery / Feeds (not locally cached)
    # ------------------------------------------------------------------
    def get_trending(
        self,
        media_type: str = "all",
        time_window: str = "day",
        page: int = 1,
        include_genre_ids: bool = False,
        include_original_language: bool = False,
    ) -> dict[str, Any]:
        """
        media_type can be 'all', 'movie', 'tv', 'person'.

        `include_genre_ids`: TMDB's /trending endpoint doesn't accept a
        `with_genres` filter (that's a /discover-only param), but every
        item it returns already carries `genre_ids`. Callers that need to
        filter trending results by genre (DiscoverFilterView) opt into
        keeping that field on each result; existing callers are unaffected
        since it defaults to False and page/total_pages/total_results were
        already silently available in `payload`, just not surfaced before.

        `include_original_language`: same reasoning, for the language/anime
        filters (Phase K) — /trending doesn't accept `with_original_language`
        either, but every item already carries `original_language`.
        """
        payload = self._request(f"/trending/{media_type}/{time_window}", params={"page": page}, use_cache=True)
        if payload is None:
            return {"page": page, "total_pages": 1, "total_results": 0, "results": []}

        results = []
        for item in payload.get("results", []):
            if item.get("media_type") not in ("movie", "tv"):
                continue

            is_movie = item.get("media_type") == "movie"
            entry = {
                "tmdb_id": item.get("id"),
                "media_type": item.get("media_type"),
                "title": item.get("title") if is_movie else item.get("name"),
                "overview": item.get("overview", ""),
                "poster_path": item.get("poster_path"),
                "backdrop_path": item.get("backdrop_path"),
                "vote_average": item.get("vote_average", 0.0),
                "release_date": item.get("release_date") if is_movie else item.get("first_air_date"),
            }
            if include_genre_ids:
                entry["genre_ids"] = item.get("genre_ids", [])
            if include_original_language:
                entry["original_language"] = item.get("original_language")
            results.append(entry)
        return {
            "page": payload.get("page", page),
            "total_pages": payload.get("total_pages", 1),
            "total_results": payload.get("total_results", len(results)),
            "results": results,
        }

    def get_popular_shows(self, page: int = 1) -> dict[str, Any]:
        payload = self._request("/tv/popular", params={"page": page}, use_cache=True)
        if payload is None:
            return {"results": []}
            
        results = [{
            "tmdb_id": item.get("id"),
            "media_type": "tv",
            "title": item.get("name", ""),
            "overview": item.get("overview", ""),
            "poster_path": item.get("poster_path"),
            "backdrop_path": item.get("backdrop_path"),
            "vote_average": item.get("vote_average", 0.0),
            "release_date": item.get("first_air_date"),
        } for item in payload.get("results", [])]
        return {"results": results}

    def get_popular_movies(self, page: int = 1) -> dict[str, Any]:
        payload = self._request("/movie/popular", params={"page": page}, use_cache=True)
        if payload is None:
            return {"results": []}
            
        results = [{
            "tmdb_id": item.get("id"),
            "media_type": "movie",
            "title": item.get("title", ""),
            "overview": item.get("overview", ""),
            "poster_path": item.get("poster_path"),
            "backdrop_path": item.get("backdrop_path"),
            "vote_average": item.get("vote_average", 0.0),
            "release_date": item.get("release_date"),
        } for item in payload.get("results", [])]
        return {"results": results}

    def get_anticipated_movies(self, page: int = 1) -> dict[str, Any]:
        # Uses /movie/upcoming
        payload = self._request("/movie/upcoming", params={"page": page, "region": "US"}, use_cache=True)
        if payload is None:
            return {"results": []}
            
        results = [{
            "tmdb_id": item.get("id"),
            "media_type": "movie",
            "title": item.get("title", ""),
            "overview": item.get("overview", ""),
            "poster_path": item.get("poster_path"),
            "backdrop_path": item.get("backdrop_path"),
            "vote_average": item.get("vote_average", 0.0),
            "release_date": item.get("release_date"),
        } for item in payload.get("results", [])]
        return {"results": results}

    def get_trending_shows(self, time_window: str = "week", page: int = 1) -> dict[str, Any]:
        """TV-specific trending — cleaner than the 'all' endpoint for the Shows feed."""
        payload = self._request(f"/trending/tv/{time_window}", params={"page": page}, use_cache=True)
        if payload is None:
            return {"results": []}

        results = [{
            "tmdb_id": item.get("id"),
            "media_type": "tv",
            "title": item.get("name", ""),
            "overview": item.get("overview", ""),
            "poster_path": item.get("poster_path"),
            "backdrop_path": item.get("backdrop_path"),
            "vote_average": item.get("vote_average", 0.0),
            "release_date": item.get("first_air_date"),
        } for item in payload.get("results", [])]
        return {"results": results}

    def get_airing_today_shows(self, page: int = 1) -> dict[str, Any]:
        """Shows airing today — used as a dedicated section in the TV feed."""
        payload = self._request("/tv/airing_today", params={"page": page}, use_cache=True)
        if payload is None:
            return {"results": []}

        results = [{
            "tmdb_id": item.get("id"),
            "media_type": "tv",
            "title": item.get("name", ""),
            "overview": item.get("overview", ""),
            "poster_path": item.get("poster_path"),
            "backdrop_path": item.get("backdrop_path"),
            "vote_average": item.get("vote_average", 0.0),
            "release_date": item.get("first_air_date"),
        } for item in payload.get("results", [])]
        return {"results": results}

    def get_top_rated_movies(self, page: int = 1) -> dict[str, Any]:
        """Top rated movies — used as a dedicated section in the Movies feed."""
        payload = self._request("/movie/top_rated", params={"page": page}, use_cache=True)
        if payload is None:
            return {"results": []}

        results = [{
            "tmdb_id": item.get("id"),
            "media_type": "movie",
            "title": item.get("title", ""),
            "overview": item.get("overview", ""),
            "poster_path": item.get("poster_path"),
            "backdrop_path": item.get("backdrop_path"),
            "vote_average": item.get("vote_average", 0.0),
            "release_date": item.get("release_date"),
        } for item in payload.get("results", [])]
        return {"results": results}

    def get_popular_characters(self, limit: int = 40, collection: str = "trending") -> dict[str, Any]:
        """Cast portraits from trending or highly rated titles, deduplicated by image.

        TMDB provides actors' headshots rather than in-character portraits.
        The client labels both the credited character and source title.
        """
        characters: list[dict] = []
        seen_profile_paths: set[str] = set()

        if collection == "classics":
            tv = self.discover_tv(sort_by="vote_average.desc", min_vote_count=1000)
            movies = self.get_top_rated_movies(page=1)
            title_limit = 6
        else:
            tv = self.get_trending_shows(time_window="week", page=1)
            movies = self.get_popular_movies(page=1)
            title_limit = 8
        # Interleave film and series casts so neither collection dominates.
        titles = []
        for index in range(title_limit):
            for source, media_type in ((tv, "tv"), (movies, "movie")):
                results = source.get("results", [])
                if index < len(results):
                    titles.append({**results[index], "media_type": media_type})

        # Each title's credits call is independent of every other, but this
        # used to run up to 16 of them sequentially — a cold cache could
        # block one of the app's 4 gunicorn threads for the entire chain
        # (this view's own cache is 24h, so a cold miss is rare but not
        # free when it happens). Same ThreadPoolExecutor pattern
        # DiscoverFeedView uses (views.py). pool.map preserves input order
        # in its results regardless of which call actually finished first,
        # so the picker's output stays deterministic.
        def _fetch_credits(title: dict) -> Optional[dict]:
            try:
                return (
                    self.get_show_credits(title["tmdb_id"])
                    if title["media_type"] == "tv"
                    else self.get_movie_credits(title["tmdb_id"])
                )
            except TMDBServiceError:
                return None

        with ThreadPoolExecutor(max_workers=4) as pool:
            credits_by_title = list(pool.map(_fetch_credits, titles))

        for title, credits in zip(titles, credits_by_title):
            if credits is None:
                continue

            for member in credits.get("cast", [])[:4]:
                profile_path = member.get("profile_path")
                character = member.get("character")
                if not profile_path or not character or profile_path in seen_profile_paths:
                    continue
                seen_profile_paths.add(profile_path)
                characters.append({
                    "character": character,
                    "actor_name": member.get("name", ""),
                    "media_type": title["media_type"],
                    "show_title": title.get("title", ""),
                    "profile_path": profile_path,
                })
            if len(characters) >= limit:
                break

        return {"results": characters[:limit]}

    def discover_tv(
        self,
        genre_id: Optional[int] = None,
        sort_by: str = "popularity.desc",
        page: int = 1,
        min_vote_count: int = 100,
        original_language: Optional[str] = None,
        require_anime: bool = False,
        provider_ids: tuple[int, ...] = (),
        watch_region: Optional[str] = None,
        monetization: str = "flatrate|free|ads",
        recent_releases: bool = False,
        runtime_min: Optional[int] = None,
        runtime_max: Optional[int] = None,
    ) -> dict[str, Any]:
        """
        GET /discover/tv — genre + sort browsing for the Discover Hub's
        "Filter & Sort" sheet. Distinct from get_trending_shows()/
        get_popular_shows(), which serve the curated feed's fixed sections
        and don't accept genre/sort params — TMDB's /discover endpoint is
        the one that actually supports `with_genres`/`sort_by`/
        `with_original_language`.

        `min_vote_count`: the floor applied when `sort_by` is
        `vote_average.desc` (see the comment below) — configurable so
        DiscoverFilterView's "Critically Acclaimed" sort (Phase K) can
        reuse this same anti-gaming pattern with a stricter floor than
        the default "Top Rated" sort, instead of a second implementation.

        `require_anime`: TMDB has no dedicated "Anime" genre — same
        heuristic as `client-mobile/lib/anime.ts` (Animation genre +
        Japanese original language), expressed here via TMDB's genre ID
        since /discover operates on IDs, not names. When set, ANDs the
        Animation genre (16) onto `genre_id` via TMDB's comma-separated
        `with_genres` (comma = AND, not OR) and forces
        `with_original_language=ja`, overriding any separately-passed
        `original_language` — a real anime is Japanese-language by this
        definition, so honoring a conflicting language pick alongside
        `require_anime` would just return zero results instead of
        silently doing something the caller more likely meant.
        """
        params: dict[str, Any] = {"page": page, "sort_by": sort_by}
        params.update(self._availability_params(provider_ids, watch_region, monetization))
        if recent_releases:
            today = timezone.now().date()
            params.update({"air_date.gte": (today - timedelta(days=30)).isoformat(), "air_date.lte": today.isoformat()})
        if runtime_min is not None:
            params["with_runtime.gte"] = runtime_min
        if runtime_max is not None:
            params["with_runtime.lte"] = runtime_max
        genre_ids = [str(genre_id)] if genre_id else []
        if require_anime:
            genre_ids.append(str(ANIME_GENRE_ID))
            original_language = ANIME_ORIGINAL_LANGUAGE
        if genre_ids:
            params["with_genres"] = ",".join(genre_ids)
        if original_language:
            params["with_original_language"] = original_language
        if sort_by == "vote_average.desc":
            # Without a vote-count floor, TMDB's vote_average sort surfaces
            # obscure titles with a single 10/10 vote ahead of anything
            # actually well-known — a well-documented TMDB API quirk.
            params["vote_count.gte"] = min_vote_count

        payload = self._request("/discover/tv", params=params, use_cache=True)
        if payload is None:
            raise TMDBServiceError("Discovery is temporarily unavailable.")

        results = [
            {
                "tmdb_id": item.get("id"),
                "media_type": "tv",
                "title": item.get("name", ""),
                "overview": item.get("overview", ""),
                "poster_path": item.get("poster_path"),
                "backdrop_path": item.get("backdrop_path"),
                "vote_average": item.get("vote_average", 0.0),
                "release_date": item.get("first_air_date"),
            }
            for item in payload.get("results", [])
        ]
        return {
            "page": payload.get("page", page),
            "total_pages": payload.get("total_pages", 1),
            "total_results": payload.get("total_results", len(results)),
            "results": results,
        }

    def discover_movies(
        self,
        genre_id: Optional[int] = None,
        sort_by: str = "popularity.desc",
        page: int = 1,
        min_vote_count: int = 100,
        original_language: Optional[str] = None,
        require_anime: bool = False,
        provider_ids: tuple[int, ...] = (),
        watch_region: Optional[str] = None,
        monetization: str = "flatrate|free|ads",
        recent_releases: bool = False,
        runtime_min: Optional[int] = None,
        runtime_max: Optional[int] = None,
    ) -> dict[str, Any]:
        """GET /discover/movie — movie counterpart to discover_tv(). Same
        `min_vote_count`/`original_language`/`require_anime` reasoning."""
        params: dict[str, Any] = {"page": page, "sort_by": sort_by}
        params.update(self._availability_params(provider_ids, watch_region, monetization))
        if recent_releases:
            today = timezone.now().date()
            # Type 4 is digital. Regional release dates can differ from the
            # original theatrical date and must use release_date, not year.
            params.update({"region": watch_region, "with_release_type": "4", "release_date.gte": (today - timedelta(days=30)).isoformat(), "release_date.lte": today.isoformat()})
        if runtime_min is not None:
            params["with_runtime.gte"] = runtime_min
        if runtime_max is not None:
            params["with_runtime.lte"] = runtime_max
        genre_ids = [str(genre_id)] if genre_id else []
        if require_anime:
            genre_ids.append(str(ANIME_GENRE_ID))
            original_language = ANIME_ORIGINAL_LANGUAGE
        if genre_ids:
            params["with_genres"] = ",".join(genre_ids)
        if original_language:
            params["with_original_language"] = original_language
        if sort_by == "vote_average.desc":
            params["vote_count.gte"] = min_vote_count

        payload = self._request("/discover/movie", params=params, use_cache=True)
        if payload is None:
            raise TMDBServiceError("Discovery is temporarily unavailable.")

        results = [
            {
                "tmdb_id": item.get("id"),
                "media_type": "movie",
                "title": item.get("title", ""),
                "overview": item.get("overview", ""),
                "poster_path": item.get("poster_path"),
                "backdrop_path": item.get("backdrop_path"),
                "vote_average": item.get("vote_average", 0.0),
                "release_date": item.get("release_date"),
            }
            for item in payload.get("results", [])
        ]
        return {
            "page": payload.get("page", page),
            "total_pages": payload.get("total_pages", 1),
            "total_results": payload.get("total_results", len(results)),
            "results": results,
        }

    @staticmethod
    def _availability_params(provider_ids: tuple[int, ...], watch_region: Optional[str], monetization: str) -> dict[str, Any]:
        if not watch_region:
            return {}
        params: dict[str, Any] = {"watch_region": watch_region, "with_watch_monetization_types": monetization}
        if provider_ids:
            params["with_watch_providers"] = "|".join(str(provider_id) for provider_id in sorted(set(provider_ids)))
        return params

    def get_discover_providers(self, media_type: str, region: str) -> dict[str, Any]:
        providers = self._request(f"/watch/providers/{media_type}", params={"watch_region": region}, use_cache=True, cache_ttl=TMDB_PROVIDERS_CACHE_TTL)
        regions = self._request("/watch/providers/regions", use_cache=True, cache_ttl=7 * 24 * 3600)
        if providers is None or regions is None:
            raise TMDBServiceError("Streaming platforms are temporarily unavailable.")
        return {
            "providers": [{"provider_id": item["provider_id"], "provider_name": item["provider_name"], "logo_path": item.get("logo_path")} for item in providers.get("results", [])],
            "regions": [{"code": item["iso_3166_1"], "name": item.get("english_name", item["iso_3166_1"])} for item in regions.get("results", [])],
        }

    def search_multi(self, query: str, page: int = 1) -> dict[str, Any]:
        """
        Universal search across both movies and TV shows via TMDB multi-search.
        Filters out 'person' results. Returns a normalized list shape identical
        to the other discover methods so the frontend has one unified interface.
        Includes `popularity` so the client-side relevancy engine can use it.
        """
        payload = self._request("/search/multi", params={"query": query, "page": page}, use_cache=True)
        if payload is None:
            raise TMDBServiceError(f"Universal search for '{query}' failed.")

        results = []
        for item in payload.get("results", []):
            media_type = item.get("media_type")
            if media_type not in ("movie", "tv"):
                continue
            is_movie = media_type == "movie"
            results.append({
                "tmdb_id": item.get("id"),
                "media_type": media_type,
                "title": item.get("title", "") if is_movie else item.get("name", ""),
                "overview": item.get("overview", ""),
                "poster_path": item.get("poster_path"),
                "backdrop_path": item.get("backdrop_path"),
                "vote_average": item.get("vote_average", 0.0),
                "popularity": item.get("popularity", 0.0),
                "release_date": item.get("release_date") if is_movie else item.get("first_air_date"),
            })

        return {
            "page": payload.get("page", page),
            "total_pages": payload.get("total_pages", 1),
            "total_results": payload.get("total_results", len(results)),
            "results": results,
        }



    # ------------------------------------------------------------------
    # Episodes
    # ------------------------------------------------------------------
    def get_season_episodes(self, tmdb_show_id: int, season_number: int) -> list[CachedEpisode]:
        show = self.get_show_details(tmdb_show_id)

        cached_qs = CachedEpisode.objects.filter(show=show, season_number=season_number)
        freshest = cached_qs.order_by("-last_synced_at").first()
        # Around release day TMDB fills a season in fast (placeholder "Episode 1"
        # → all 10 episodes of a binge drop), so a 12h-old copy hides most of
        # the drop from Upcoming. Seasons with an episode within ±2 days of
        # today refresh on a 1h TTL instead.
        if freshest is not None:
            today = timezone.now().date()
            near_release = cached_qs.filter(
                air_date__range=(today - timedelta(days=2), today + timedelta(days=2))
            ).exists()
            ttl = RELEASE_WINDOW_CACHE_TTL if near_release else CACHE_TTL
            if timezone.now() - freshest.last_synced_at <= ttl:
                return list(cached_qs)

        # A season TMDB genuinely doesn't have (common on TVDB/TMDB numbering
        # mismatches — run_tvtime_import hits this constantly, e.g. a show
        # TVDB numbers as 17 seasons but TMDB only has 1) 404s every time and
        # leaves nothing in CachedEpisode to short-circuit on next time. Without
        # this, reimporting the same TV Time export re-probes every dead season
        # from scratch on every attempt. Negative-cache the miss instead — a
        # season's existence doesn't change day to day the way episode details do.
        not_found_key = f"tmdb_season_404_{tmdb_show_id}_{season_number}"
        if safe_cache_get(not_found_key):
            raise TMDBNotFoundError(f"Season {season_number} of show {tmdb_show_id} not found on TMDB.")

        try:
            payload = self._request(f"/tv/{tmdb_show_id}/season/{season_number}")
        except TMDBRateLimitError:
            cached_episodes = list(cached_qs)
            if cached_episodes:
                return cached_episodes
            raise
        except TMDBNotFoundError:
            safe_cache_set(not_found_key, True, timeout=7 * 24 * 3600)
            raise
        if payload is None:
            if cached_qs.exists():
                logger.info(
                    "TMDB unreachable, serving stale season cache for show %s season %s",
                    tmdb_show_id,
                    season_number,
                )
                return list(cached_qs)
            raise TMDBServiceError(
                f"Season {season_number} of show {tmdb_show_id} unavailable and not cached."
            )

        # One INSERT ... ON CONFLICT DO UPDATE for the whole season instead
        # of a SELECT + UPDATE/INSERT per episode (update_or_create). A
        # season-heavy show (20+ episodes) previously cost 40+ queries here;
        # a full TV Time import touches hundreds of seasons, so this was a
        # real chunk of the wall-clock time run_tvtime_import spends inside
        # its 5-minute-per-chunk budget on a free-tier single-worker DB
        # connection. auto_now fields aren't populated by bulk_create, so
        # last_synced_at is set explicitly here.
        now = timezone.now()
        rows = [
            CachedEpisode(
                tmdb_id=ep["id"],
                show=show,
                season_number=ep.get("season_number", season_number),
                episode_number=ep.get("episode_number", 0),
                title=ep.get("name", ""),
                overview=ep.get("overview", ""),
                air_date=ep.get("air_date") or None,
                runtime_minutes=ep.get("runtime") or 0,
                still_path=ep.get("still_path"),
                last_synced_at=now,
            )
            for ep in payload.get("episodes", [])
        ]
        if rows:
            with transaction.atomic():
                # API requests and the worker can refresh the same show together.
                CachedShow.objects.select_for_update(no_key=True).only("tmdb_id").get(pk=show.pk)
                incoming_ids = {row.pk for row in rows}
                seasons = {row.season_number for row in rows}
                cached = list(CachedEpisode.objects.filter(
                    Q(show=show, season_number__in=seasons) | Q(pk__in=incoming_ids)
                ).only("tmdb_id", "show_id", "season_number", "episode_number"))
                by_id = {episode.pk: episode for episode in cached}
                by_number = {
                    (episode.season_number, episode.episode_number): episode
                    for episode in cached if episode.show_id == show.pk
                }
                writes = {}
                written_numbers = set()
                for row in rows:
                    number = (row.season_number, row.episode_number)
                    existing = by_id.get(row.pk)
                    occupant = by_number.get(number)
                    if existing and existing.show_id != show.pk:
                        logger.warning("Episode %s belongs to another show; retained cached episode", row.pk)
                        continue
                    if occupant and occupant.pk != row.pk:
                        if existing or occupant.pk in incoming_ids:
                            logger.warning(
                                "Conflicting episode numbering for show %s season %s episode %s; retained cache",
                                show.pk, *number,
                            )
                            continue
                        # Keep the cached ID used by watch history, rewatch, comments and older clients.
                        row.pk = occupant.pk
                    if row.pk in writes or number in written_numbers:
                        continue
                    writes[row.pk] = row
                    written_numbers.add(number)
                CachedEpisode.objects.bulk_create(
                    list(writes.values()),
                    update_conflicts=True,
                    unique_fields=["tmdb_id"],
                    update_fields=[
                        "show",
                        "season_number",
                        "episode_number",
                        "title",
                        "overview",
                        "air_date",
                        "runtime_minutes",
                        "still_path",
                        "last_synced_at",
                    ],
                )
        return list(CachedEpisode.objects.filter(show=show, season_number=season_number))

    # ------------------------------------------------------------------
    # Cast / MVP voting support (per-episode, flat list — MVPVotingSheet)
    # ------------------------------------------------------------------
    def get_episode_credits(
        self, tmdb_show_id: int, season_number: int, episode_number: int
    ) -> list[dict[str, Any]]:
        """
        Returns a lightweight, flat cast list for MVP voting:
        [{"character_id": int, "name": str, "character": str, "profile_path": str}]
        Deliberately unchanged/independent of get_episode_full_credits
        below — MVPVotingSheet.tsx depends on this exact flat shape.
        """
        payload = self._request(
            f"/tv/{tmdb_show_id}/season/{season_number}/episode/{episode_number}/credits"
        )
        if payload is None:
            raise TMDBServiceError(
                f"Credits for {tmdb_show_id} S{season_number}E{episode_number} unavailable."
            )

        cast = []
        for member in payload.get("cast", []) + payload.get("guest_stars", []):
            cast.append(
                {
                    "character_id": member.get("id"),
                    "name": member.get("name", ""),
                    "character": member.get("character", ""),
                    "profile_path": member.get("profile_path"),
                }
            )
        return cast

    def get_episode_full_credits(
        self, tmdb_show_id: int, season_number: int, episode_number: int
    ) -> dict[str, Any]:
        """
        Richer episode-level credits for the Episode Details screen:
        cast and guest_stars kept separate (unlike get_episode_credits,
        which merges them for MVP-voting purposes), plus director(s)/
        writer(s) pulled out of the crew list TMDB also returns on this
        endpoint. A second, independent method rather than changing
        get_episode_credits's shape, since MVPVotingSheet.tsx already
        depends on that one being a flat array.
        """
        payload = self._request(
            f"/tv/{tmdb_show_id}/season/{season_number}/episode/{episode_number}/credits"
        )
        if payload is None:
            raise TMDBServiceError(
                f"Credits for {tmdb_show_id} S{season_number}E{episode_number} unavailable."
            )

        def _member(m: dict) -> dict[str, Any]:
            return {
                "person_id": m.get("id"),
                "name": m.get("name", ""),
                "character": m.get("character", ""),
                "profile_path": m.get("profile_path"),
            }

        cast = [_member(m) for m in payload.get("cast", [])]
        guest_stars = [_member(m) for m in payload.get("guest_stars", [])]
        crew = payload.get("crew", [])
        directors = [c.get("name", "") for c in crew if c.get("job") == "Director"]
        writers = [c.get("name", "") for c in crew if c.get("job") in WRITER_JOBS]

        return {
            "cast": cast,
            "guest_stars": guest_stars,
            "directors": directors,
            "writers": writers,
        }

    # ------------------------------------------------------------------
    # Cast / Crew (show-level, aggregated across all episodes)
    # ------------------------------------------------------------------
    def get_show_credits(self, tmdb_show_id: int) -> dict[str, Any]:
        """
        Show-level cast/crew via TMDB's aggregate_credits (rolls up
        per-episode credits across every season, unlike the plain
        /credits endpoint, which only returns top-level created_by).
        Capped at 25 entries each, sorted by prominence (billing order
        for cast, episode count for crew), since long-running shows can
        return hundreds of aggregate entries.
        """
        cached_payload = safe_cache_get(f"tmdb_show_credits_{tmdb_show_id}")
        payload = cached_payload or self._request(f"/tv/{tmdb_show_id}/aggregate_credits")
        if payload is None:
            raise TMDBServiceError(f"Credits for show {tmdb_show_id} unavailable.")

        cast_entries = sorted(
            payload.get("cast", []), key=lambda item: item.get("order", 999)
        )[:25]
        crew_entries = sorted(
            payload.get("crew", []),
            key=lambda item: item.get("total_episode_count", 0),
            reverse=True,
        )[:25]

        cast = [
            {
                "person_id": member.get("id"),
                "name": member.get("name", ""),
                "profile_path": member.get("profile_path"),
                "character": (member.get("roles") or [{}])[0].get("character", ""),
                "episode_count": (member.get("roles") or [{}])[0].get("episode_count", 0),
            }
            for member in cast_entries
        ]
        crew = [
            {
                "person_id": member.get("id"),
                "name": member.get("name", ""),
                "profile_path": member.get("profile_path"),
                "job": (member.get("jobs") or [{}])[0].get("job", ""),
                "department": member.get("department", ""),
                "episode_count": member.get("total_episode_count", 0),
            }
            for member in crew_entries
        ]
        return {"cast": cast, "crew": crew}

    # ------------------------------------------------------------------
    # Watch providers ("Where to Watch")
    # ------------------------------------------------------------------
    def get_watch_providers(self, tmdb_show_id: int, region: str = "US") -> list[dict[str, Any]]:
        cached_payload = safe_cache_get(f"tmdb_show_providers_{tmdb_show_id}")
        payload = cached_payload or self._request(f"/tv/{tmdb_show_id}/watch/providers")
        if payload is None:
            raise TMDBServiceError(f"Watch providers for show {tmdb_show_id} unavailable.")

        if cached_payload is None:
            safe_cache_set(f"tmdb_show_providers_{tmdb_show_id}", payload, timeout=TMDB_PROVIDERS_CACHE_TTL)
        return self._regional_providers(payload, region)

    @staticmethod
    def _regional_providers(payload: dict, region: str) -> list[dict[str, Any]]:
        region_data = payload.get("results", {}).get(region, {})
        providers: dict[int, dict[str, Any]] = {}
        for access in ("flatrate", "free", "ads", "rent", "buy"):
            for provider in region_data.get(access, []):
                provider_id = provider.get("provider_id")
                if provider_id is None:
                    continue
                item = providers.setdefault(provider_id, {
                    "provider_id": provider_id,
                    "provider_name": provider.get("provider_name", ""),
                    "logo_path": provider.get("logo_path"),
                    "access_types": [],
                })
                item["access_types"].append(access)
        return list(providers.values())

    # ------------------------------------------------------------------
    # Trailers (YouTube, via TMDB's videos endpoint)
    # ------------------------------------------------------------------
    @staticmethod
    def _pick_best_video(videos: list[dict[str, Any]]) -> dict[str, Any] | None:
        """
        Picks one YouTube video to feature as "the trailer" out of TMDB's
        `videos.results` — which can contain bloopers, clips, featurettes,
        and multiple trailers in multiple languages, not just one obvious
        choice. Preference order: an official Trailer, then any Trailer,
        then an official Teaser, then any Teaser, then whatever's first.
        Non-YouTube entries (Vimeo, etc.) are dropped — the client only
        ever deep-links to YouTube.
        """
        youtube_videos = [v for v in videos if v.get("site") == "YouTube"]
        if not youtube_videos:
            return None

        def rank(v: dict[str, Any]) -> tuple[int, int]:
            type_rank = {"Trailer": 0, "Teaser": 1}.get(v.get("type"), 2)
            official_rank = 0 if v.get("official") else 1
            return (type_rank, official_rank)

        best = min(youtube_videos, key=rank)
        return {
            "key": best.get("key"),
            "name": best.get("name", ""),
            "type": best.get("type", ""),
        }

    def get_show_trailer(self, tmdb_id: int) -> dict[str, Any] | None:
        """Best YouTube trailer/teaser for a show, from the videos block cached during get_show_details."""
        cached_payload = safe_cache_get(f"tmdb_show_videos_{tmdb_id}")
        if cached_payload is None:
            payload = self._request(f"/tv/{tmdb_id}/videos")
            if payload is None:
                return None
            cached_payload = payload.get("results", [])
            safe_cache_set(f"tmdb_show_videos_{tmdb_id}", cached_payload, timeout=TMDB_STATIC_METADATA_CACHE_TTL)
        return self._pick_best_video(cached_payload)

    def get_movie_trailer(self, tmdb_id: int) -> dict[str, Any] | None:
        """Best YouTube trailer/teaser for a movie, from the videos block cached during get_movie_details."""
        cached_payload = safe_cache_get(f"tmdb_movie_videos_{tmdb_id}")
        if cached_payload is None:
            payload = self._request(f"/movie/{tmdb_id}/videos")
            if payload is None:
                return None
            cached_payload = payload.get("results", [])
            safe_cache_set(f"tmdb_movie_videos_{tmdb_id}", cached_payload, timeout=TMDB_STATIC_METADATA_CACHE_TTL)
        return self._pick_best_video(cached_payload)

    # ------------------------------------------------------------------
    # External ID Lookup
    # ------------------------------------------------------------------
    def find_by_external_id(self, external_id: str, external_source: str = "tvdb_id") -> dict[str, Any]:
        """
        Lookup items via external IDs (IMDb, TVDB, etc.). This is the call
        run_tvtime_import's _resolve_show_tmdb_id/_resolve_movie_tmdb_id
        make for EVERY item in an export, on EVERY submission — including a
        retried/resumed import of a library that already fully resolved
        last time. A tvdb_id/imdb_id -> TMDB id mapping is essentially
        permanent (a show doesn't change its external ids), so this was pure
        waste: a 400+ show library re-hit TMDB's /find/ 400+ times on every
        single retry before this task ever got to skip an already-imported
        episode. 30-day cache turns a retried/resumed import's resolution
        cost into ~zero once the library has been imported once, which is
        most of what made re-imports slow and failure-prone on a free-tier
        single-worker deployment.
        """
        payload = self._request(
            f"/find/{external_id}",
            params={"external_source": external_source},
            use_cache=True,
            cache_ttl=30 * 24 * 3600,
        )
        if payload is None:
            raise TMDBServiceError(f"Lookup for {external_source} {external_id} failed.")
        return payload

    def get_external_ids(self, tmdb_id: int) -> dict[str, Any]:
        """
        TMDB's `/tv/{id}/external_ids` — the TVDB/IMDb ids for a show.

        Only consumer is the TVmaze air-time lookup (core/airtime.py), which
        needs a non-TMDB id to join on. A show's external ids never change
        once assigned, so this is cached for 30 days like find_by_external_id
        above; the pairing means a show costs at most one TMDB call and one
        TVmaze call per month, not one per refresh sweep.

        Returns {} rather than raising on failure: an unavailable id lookup
        must degrade to "no air time shown", never fail the show refresh it
        is a side-quest of.
        """
        payload = self._request(
            f"/tv/{tmdb_id}/external_ids",
            use_cache=True,
            cache_ttl=30 * 24 * 3600,
        )
        return payload or {}

    # ------------------------------------------------------------------
    # Movie Credits & Providers (served from the cached credits block
    # populated by get_movie_details via append_to_response)
    # ------------------------------------------------------------------
    def get_movie_credits(self, tmdb_id: int) -> dict[str, Any]:
        """
        Returns top-25 cast and top-15 crew for a movie, drawn from the
        credits block cached during get_movie_details. Falls back to a
        fresh TMDB fetch if the cache miss occurs.
        """
        cached_payload = safe_cache_get(f"tmdb_movie_credits_{tmdb_id}")
        if cached_payload is None:
            payload = self._request(f"/movie/{tmdb_id}/credits")
            if payload is None:
                raise TMDBServiceError(f"Credits for movie {tmdb_id} unavailable.")
            cached_payload = payload
            safe_cache_set(f"tmdb_movie_credits_{tmdb_id}", payload, timeout=TMDB_STATIC_METADATA_CACHE_TTL)

        cast_raw = sorted(
            cached_payload.get("cast", []),
            key=lambda m: m.get("order", 999),
        )[:25]
        crew_raw = cached_payload.get("crew", [])
        crew_filtered = [m for m in crew_raw if m.get("job") in {"Director", "Producer", "Screenplay", "Story", "Writer"}][:15]

        cast = [
            {
                "person_id": m.get("id"),
                "name": m.get("name", ""),
                "profile_path": m.get("profile_path"),
                "character": m.get("character", ""),
            }
            for m in cast_raw
        ]
        crew = [
            {
                "person_id": m.get("id"),
                "name": m.get("name", ""),
                "profile_path": m.get("profile_path"),
                "job": m.get("job", ""),
                "department": m.get("department", ""),
            }
            for m in crew_filtered
        ]
        return {"cast": cast, "crew": crew}

    def get_movie_watch_providers(self, tmdb_id: int, region: str = "US") -> list[dict[str, Any]]:
        """Watch providers for a movie, served from cached block or fresh fetch."""
        cached_payload = safe_cache_get(f"tmdb_movie_providers_{tmdb_id}")
        if cached_payload is None:
            payload = self._request(f"/movie/{tmdb_id}/watch/providers")
            if payload is None:
                raise TMDBServiceError(f"Watch providers for movie {tmdb_id} unavailable.")
            cached_payload = payload
            safe_cache_set(f"tmdb_movie_providers_{tmdb_id}", payload, timeout=TMDB_PROVIDERS_CACHE_TTL)

        return self._regional_providers(cached_payload, region)

    def get_movie_recommendations(self, tmdb_id: int, page: int = 1) -> dict[str, Any]:
        """Movie recommendations from TMDB, lightly cached."""
        payload = self._request(f"/movie/{tmdb_id}/recommendations", params={"page": page}, use_cache=True)
        if payload is None:
            raise TMDBServiceError(f"Recommendations for movie {tmdb_id} unavailable.")
        results = [
            {
                "tmdb_id": item.get("id"),
                "media_type": "movie",
                "title": item.get("title", ""),
                "poster_path": item.get("poster_path"),
                # TMDB always includes these on a recommendation item; kept
                # so app/movie/[id].tsx's "More Like This" cards can pass a
                # complete optimistic-routing param set (title/poster/
                # backdrop/overview/vote_average) to the next movie screen,
                # same as every other tap-through entry point in the app.
                "backdrop_path": item.get("backdrop_path"),
                "overview": item.get("overview", ""),
                "vote_average": item.get("vote_average", 0.0),
                "release_date": item.get("release_date") or None,
            }
            for item in payload.get("results", [])
        ]
        return {
            "page": payload.get("page", page),
            "total_pages": payload.get("total_pages", 1),
            "total_results": len(results),
            "results": results,
        }
