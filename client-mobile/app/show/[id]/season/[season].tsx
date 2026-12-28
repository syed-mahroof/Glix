// client-mobile/app/show/[id]/season/[season].tsx
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCheck, ChevronRight, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ArtworkWash from '../../../../components/ArtworkWash';
import ErrorState from '../../../../components/ErrorState';
import CascadeModal from '../../../../components/CascadeModal';
import { EpisodeRow } from '../../../../components/EpisodeRow';
import GlassSurface from '../../../../components/GlassSurface';
import PressableScale from '../../../../components/PressableScale';
import { ProgressRing } from '../../../../components/ProgressRing';
import Snackbar from '../../../../components/Snackbar';
import { api } from '../../../../lib/api';
import { comingDay, hasAiredAt, pad, resolveDisplayDateIso } from '../../../../lib/dateFormat';
import { extractErrorMessage } from '../../../../lib/errors';
import { useAppTheme } from '../../../../lib/theme';
import { useCatchupCascade } from '../../../../lib/useCatchupCascade';
import { finishedSeason } from '../../../../lib/episodeMilestones';
import { Episode, WatchlistEntry, isShowComplete, rewatchDetailPending, useWatchStore, WatchlistBuckets } from '../../../../store/watchStore';

interface ShowSummary {
  tmdb_id: number;
  title: string;
  // Already in the /shows/<id>/ response; used for the ambient wash.
  backdrop_path?: string | null;
  poster_path?: string | null;
  // Broadcast slot, for the mark-watched gate (hasAiredAt).
  airs_time?: string | null;
  airs_timezone?: string | null;
}

export default function SeasonScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { id, season } = useLocalSearchParams<{ id: string; season: string }>();
  const tmdbId = Number(id);
  const seasonNumber = Number(season);

  const fetchProfile = useWatchStore((state) => state.fetchProfile);
  const fetchWatchlist = useWatchStore((state) => state.fetchWatchlist);
  const bulkToggleWatchState = useWatchStore((state) => state.bulkToggleWatchState);
  const showRewatchDetail = useWatchStore((state) => state.showRewatchDetail[Number(id)] ?? null);
  const fetchShowRewatchDetail = useWatchStore((state) => state.fetchShowRewatchDetail);
  const toggleRewatchEpisode = useWatchStore((state) => state.toggleRewatchEpisode);

  const [show, setShow] = useState<ShowSummary | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<number>>(new Set());
  /** Episodes with a watch request on the wire. A second tap on the same
   *  episode is ignored until it lands: /watch-state/toggle/ flips server
   *  side, so an overlapping tap could flip it the wrong way. Replaces the
   *  spinner the tick used to show for the whole round trip. */
  const inFlightIds = useRef<Set<number>>(new Set());
  const pendingWatchRefresh = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSeason = useRef<{ before?: WatchlistEntry; ids: Set<number> }>({ ids: new Set() });
  const checkCompletion = useRef(false);
  const [isMarkingSeasonWatched, setIsMarkingSeasonWatched] = useState(false);

  const isValidParams = !Number.isNaN(tmdbId) && !Number.isNaN(seasonNumber);

  const loadSeason = useCallback(async () => {
    if (!isValidParams) {
      setError('Invalid show or season.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const [showRes, episodesRes] = await Promise.all([
        api.get<ShowSummary>(`/shows/${tmdbId}/`),
        api.get<Episode[]>(`/shows/${tmdbId}/season/${seasonNumber}/`),
      ]);
      setShow(showRes.data);
      setEpisodes(episodesRes.data);
      // The Catch-Up modal's check (below) is now a server-authoritative
      // call (CatchupCheckView) that reads straight from the DB and
      // eager-caches whatever it needs itself, so it no longer depends on
      // this refetch for correctness. Still kicked off: the Zustand watchlist
      // (Shows Hub pills, widget data) should reflect this season's
      // freshly-cached episodes too, so navigating back doesn't show stale
      // "next episode" state for this show. Not awaited — this screen
      // renders from its own local `episodes`/`show` state, never from the
      // Zustand watchlist, so blocking the spinner on a full unpaginated
      // `/watchlist/?page_size=all` refetch (fetchWatchlist already
      // swallows its own errors into store state) was pure added latency.
      fetchWatchlist();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [tmdbId, seasonNumber, isValidParams, fetchWatchlist]);

  useEffect(() => {
    loadSeason();
    if (isValidParams) fetchShowRewatchDetail(tmdbId);
  }, [loadSeason, isValidParams, tmdbId, fetchShowRewatchDetail]);

  // Rewatch (Phase 75.7) — when a round is active for this show, every
  // episode's DISPLAYED watched state and every checkmark tap route through
  // RewatchEpisodeState instead of WatchState, without ever touching the
  // underlying `episodes` array (which still holds the original
  // watch-through's real is_watched values, untouched).
  const rewatchWatchedIds = useMemo(
    () => new Set(showRewatchDetail?.watched_episode_ids ?? []),
    [showRewatchDetail]
  );
  const isRewatchActive = showRewatchDetail != null;
  const displayEpisodes = useMemo(
    () =>
      isRewatchActive
        ? episodes.map((ep) => ({ ...ep, is_watched: rewatchWatchedIds.has(ep.tmdb_id) }))
        : episodes,
    [episodes, isRewatchActive, rewatchWatchedIds]
  );

  const airedEpisodes = useMemo(
    () => displayEpisodes.filter((ep) => hasAiredAt(ep.air_date, ep.air_datetime, show?.airs_time, show?.airs_timezone)),
    [displayEpisodes, show]
  );
  const watchedCount = useMemo(
    () => airedEpisodes.filter((ep) => ep.is_watched).length,
    [airedEpisodes]
  );
  const progressPercentage = airedEpisodes.length
    ? Math.round((watchedCount / airedEpisodes.length) * 1000) / 10
    : 0;
  const allAiredWatched = airedEpisodes.length > 0 && watchedCount === airedEpisodes.length;
  // What the progress card names: the first aired episode still to watch,
  // else the next one to air.
  const nextUp = airedEpisodes.find((ep) => !ep.is_watched);
  const toCome = displayEpisodes.length - airedEpisodes.length;
  const nextToAir = nextUp ? undefined : displayEpisodes.find((ep) => !airedEpisodes.includes(ep));
  const nextLine = nextUp
    ? `Next: E${pad(nextUp.episode_number)}${nextUp.title ? ` · ${nextUp.title}` : ''}`
    : nextToAir
      ? nextToAir.air_date
        ? `E${pad(nextToAir.episode_number)} airs ${comingDay(resolveDisplayDateIso(nextToAir.air_date, nextToAir.air_datetime, show?.airs_time, show?.airs_timezone))}`
        : `E${pad(nextToAir.episode_number)} has no date yet`
      : airedEpisodes.length > 0 ? 'Season finished' : '';

  const refreshAfterWatch = useCallback(() => {
    const timer = pendingWatchRefresh.current;
    if (timer === null) return;
    clearTimeout(timer);
    pendingWatchRefresh.current = null;
    const shouldCheckCompletion = checkCompletion.current;
    checkCompletion.current = false;
    const season = pendingSeason.current;
    pendingSeason.current = { ids: new Set() };
    void fetchProfile();
    void fetchWatchlist().then(() => {
      if (!shouldCheckCompletion) return;
      const { to_watch, up_to_date, archived } = useWatchStore.getState().watchlist;
      const entry = [...to_watch.results, ...up_to_date.results, ...archived.results]
        .find((item) => item.show.tmdb_id === tmdbId);
      if (entry && isShowComplete(entry)) {
        useWatchStore.setState({
          completedShow: { showId: tmdbId, title: entry.show.title, posterPath: entry.show.poster_path },
        });
      } else {
        const completion = finishedSeason(season.before, entry, season.ids);
        if (completion) useWatchStore.setState({ completedShow: completion });
      }
    });
  }, [fetchProfile, fetchWatchlist, tmdbId]);

  const scheduleWatchRefresh = useCallback((mayCompleteShow = false) => {
    checkCompletion.current ||= mayCompleteShow;
    if (pendingWatchRefresh.current !== null) clearTimeout(pendingWatchRefresh.current);
    // Watch ticks update instantly. Let a run of ticks share the profile
    // and watchlist reads that reconcile them.
    pendingWatchRefresh.current = setTimeout(refreshAfterWatch, 700);
  }, [refreshAfterWatch]);

  useEffect(() => () => refreshAfterWatch(), [refreshAfterWatch]);

  /** Immediate single-episode toggle — no catch-up check. Used for
   *  un-watching (always immediate) and for watching when there's
   *  nothing chronologically prior to catch up on.
   *
   *  Deliberately still a raw POST, not the store's own toggleWatchState:
   *  that action flips based on the STORE's cached copy of the episode's
   *  is_watched, which can be stale or entirely absent for a season this
   *  screen just loaded fresh — routing through it risked flipping the
   *  wrong direction. What it WAS missing, though — see the bug-fix note
   *  below — is that bypassing the store entirely meant the store's own
   *  completedShow (the confetti celebration) never had a chance to fire
   *  for a show finished from this screen, no matter how it was finished. */
  const executeImmediateToggle = useCallback(
    async (episodeId: number) => {
      inFlightIds.current.add(episodeId);
      const target = episodes.find((ep) => ep.tmdb_id === episodeId);
      const optimisticWatched = target ? !target.is_watched : true;

      setEpisodes((prev) =>
        prev.map((ep) => (ep.tmdb_id === episodeId ? { ...ep, is_watched: optimisticWatched } : ep))
      );

      // Bug fix (2026-08-21, "finishing a show from the season screen never
      // celebrates"): snapshot completion state from the store BEFORE this
      // toggle (via the same isShowComplete() predicate the store's own
      // toggleWatchState/bulkToggleWatchState use), so the crossing into
      // complete can be detected below without duplicating the completion
      // RULE itself — only the "was it already complete" diff is redone
      // here, same shape as those two actions' own before/after checks.
      const findShowEntry = (buckets: WatchlistBuckets) =>
        [...buckets.to_watch.results, ...buckets.up_to_date.results, ...buckets.archived.results].find(
          (entry) => entry.show.tmdb_id === tmdbId
        ) ?? null;
      const entryBefore = findShowEntry(useWatchStore.getState().watchlist);
      const wasComplete = entryBefore ? isShowComplete(entryBefore) : false;

      try {
        await api.post('/watch-state/toggle/', { episode_id: episodeId });
        if (optimisticWatched && entryBefore) {
          pendingSeason.current.before ??= entryBefore;
          pendingSeason.current.ids.add(episodeId);
        }
        scheduleWatchRefresh(optimisticWatched && !wasComplete);
      } catch (err) {
        setEpisodes((prev) =>
          prev.map((ep) =>
            ep.tmdb_id === episodeId ? { ...ep, is_watched: !optimisticWatched } : ep
          )
        );
        setError(extractErrorMessage(err));
      } finally {
        inFlightIds.current.delete(episodeId);
      }
    },
    [episodes, scheduleWatchRefresh, tmdbId]
  );

  /** Marks the given episode ids watched in a single batched request
   *  (`bulkToggleWatchState` → `POST /watch-state/bulk-toggle/`), not
   *  one request per episode — critical for a show with many prior
   *  unwatched seasons. Updates local `episodes` state optimistically
   *  too, since this screen keeps its own copy independent of the
   *  Zustand watchlist. Shared as the `onFinalize` callback for both
   *  the per-episode and per-season Catch-Up modal flows below. */
  const finalizeSeasonWatch = useCallback(
    async (ids: number[], watched: boolean) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const before = new Map<number, boolean>();
      setEpisodes((prev) =>
        prev.map((ep) => {
          if (!idSet.has(ep.tmdb_id)) return ep;
          before.set(ep.tmdb_id, ep.is_watched);
          return { ...ep, is_watched: watched };
        })
      );

      setIsMarkingSeasonWatched(true);
      setError(null);
      const ok = await bulkToggleWatchState(ids, watched);
      setIsMarkingSeasonWatched(false);
      if (!ok) {
        // The store rolled back; this screen's own copy must too.
        setEpisodes((prev) =>
          prev.map((ep) => (before.has(ep.tmdb_id) ? { ...ep, is_watched: before.get(ep.tmdb_id)! } : ep))
        );
        setError(useWatchStore.getState().error ?? "Couldn't save. Check your connection and try again.");
        return;
      }

      scheduleWatchRefresh();
    },
    [bulkToggleWatchState, scheduleWatchRefresh]
  );

  // The tick went on before the catch-up check; nothing was sent yet.
  const revertUnsentTick = useCallback((ids: number[]) => {
    setEpisodes((prev) => prev.map((ep) => (ids.includes(ep.tmdb_id) ? { ...ep, is_watched: false } : ep)));
  }, []);

  const catchup = useCatchupCascade(finalizeSeasonWatch, revertUnsentTick);

  /** Rewatch-mode checkmark tap — a presence toggle within the active
   *  round, no catch-up check (rewatching presupposes the whole show is
   *  already caught up) and no local optimistic patch of `episodes` (that
   *  array is the original watch-through's own state and must stay
   *  untouched); the store's fetchShowRewatchDetail refetch after the
   *  toggle is what updates `showRewatchDetail`/`rewatchWatchedIds`. */
  const handleToggleRewatchEpisode = useCallback(
    async (episodeId: number) => {
      setTogglingIds((prev) => new Set(prev).add(episodeId));
      await toggleRewatchEpisode(episodeId, tmdbId);
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(episodeId);
        return next;
      });
    },
    [toggleRewatchEpisode, tmdbId]
  );

  /** Per-episode checkmark tap (EpisodeRow). Un-watching stays immediate;
   *  only the watch direction runs the chronological check. The check
   *  itself is an async backend round-trip (CatchupCheckView); the tick is
   *  shown optimistically before it (2026-12-03 — it used to show a
   *  spinner through the check, the toggle and a watchlist refetch). */
  const handleToggleEpisode = useCallback(
    async (episodeId: number) => {
      if (rewatchDetailPending(tmdbId)) return;
      if (isRewatchActive) {
        handleToggleRewatchEpisode(episodeId);
        return;
      }

      const target = episodes.find((ep) => ep.tmdb_id === episodeId);
      if (!target || inFlightIds.current.has(episodeId)) return;

      if (target.is_watched) {
        executeImmediateToggle(episodeId);
        return;
      }

      // Tick it now: every outcome of the catch-up check (nothing to catch
      // up, Confirm, Just this one, Never for this show) ends with this
      // episode watched, so the check and request run behind the tick.
      inFlightIds.current.add(episodeId);
      setEpisodes((prev) => prev.map((ep) => (ep.tmdb_id === episodeId ? { ...ep, is_watched: true } : ep)));
      const label = `S${pad(target.season_number)}E${pad(target.episode_number)}`;
      const shown = await catchup.checkEpisode(tmdbId, episodeId, show?.title ?? '', label);
      if (shown) {
        // The prompt's outcome bulk-sets it watched (finalizeSeasonWatch).
        inFlightIds.current.delete(episodeId);
      } else {
        // `executeImmediateToggle` reads the pre-tap `episodes` from this
        // closure, so it still sends the watch (not an unwatch).
        executeImmediateToggle(episodeId);
      }
    },
    [episodes, catchup, tmdbId, show, executeImmediateToggle, isRewatchActive, handleToggleRewatchEpisode]
  );

  const handleMarkSeasonWatched = useCallback(async () => {
    if (rewatchDetailPending(tmdbId)) return;
    const seasonUnwatchedIds = airedEpisodes.filter((ep) => !ep.is_watched).map((ep) => ep.tmdb_id);
    if (seasonUnwatchedIds.length === 0) return;

    setIsMarkingSeasonWatched(true);
    const shown = await catchup.checkSeason(
      tmdbId,
      seasonNumber,
      seasonUnwatchedIds,
      show?.title ?? '',
      `Season ${seasonNumber}`
    );
    if (!shown) {
      await finalizeSeasonWatch(seasonUnwatchedIds, true);
    } else {
      setIsMarkingSeasonWatched(false);
    }
  }, [airedEpisodes, catchup, tmdbId, seasonNumber, show, finalizeSeasonWatch]);

  /** Dynamic Mark/Unmark toggle (user-requested): once every aired episode
   *  in the season is watched, the button flips to "Unmark Season Watched"
   *  and, on tap, un-marks all of them in one batched request — no
   *  Catch-Up check needed for the un-watch direction, same rule as every
   *  other un-watch path in the app. */
  const handleToggleSeasonWatched = useCallback(() => {
    if (allAiredWatched) {
      const watchedIds = airedEpisodes.filter((ep) => ep.is_watched).map((ep) => ep.tmdb_id);
      finalizeSeasonWatch(watchedIds, false);
    } else {
      handleMarkSeasonWatched();
    }
  }, [allAiredWatched, airedEpisodes, finalizeSeasonWatch, handleMarkSeasonWatched]);

  const handleEpisodePress = useCallback(
    (episodeId: number) => {
      router.push(`/episode/${episodeId}`);
    },
    [router]
  );

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]}>
        <View style={styles.centered}>
          <ActivityIndicator color={c.accentInk} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  // Nothing loaded: an error with Retry, not an empty "0 of 0" season.
  if (error && episodes.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
        <View style={styles.header}>
          <PressableScale
            onPress={() => router.back()}
            hitSlop={8}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft color={c.textPrimary} size={22} />
          </PressableScale>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Season {seasonNumber}</Text>
        </View>
        <ErrorState message={error} onRetry={loadSeason} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      {/* Ambient wash from the show's art behind the header and the top of
          the episode list (no photo here, so it starts at the top). */}
      <ArtworkWash path={show?.backdrop_path ?? show?.poster_path} artHeight={0} washHeight={480} />
      <View style={styles.header}>
        <PressableScale
          onPress={() => router.back()}
          hitSlop={8}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft color={c.textPrimary} size={22} />
        </PressableScale>
        <View style={styles.headerTextColumn}>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Season {seasonNumber}</Text>
          {show ? (
            <Text style={[styles.headerSubtitle, { color: c.textSecondary }]} numberOfLines={1}>
              {isRewatchActive
                ? `${show.title} · Rewatching Round ${showRewatchDetail!.round_number}`
                : show.title}
            </Text>
          ) : null}
        </View>
      </View>

      {error && (
        <View style={[styles.errorBanner, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}>
          <Text style={[styles.errorText, { color: c.negative }]}>{error}</Text>
        </View>
      )}

      <FlashList
        data={displayEpisodes}
        keyExtractor={(episode) => String(episode.tmdb_id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <PressableScale
              disabled={!nextUp}
              onPress={() => nextUp && handleEpisodePress(nextUp.tmdb_id)}
              accessibilityRole={nextUp ? 'button' : 'summary'}
              accessibilityLabel={`${watchedCount} of ${airedEpisodes.length} watched. ${nextLine}`}
            >
              <GlassSurface radius={16} style={styles.progressCard}>
                <ProgressRing percentage={progressPercentage} size={52} strokeWidth={5} celebrate />
                <View style={styles.progressTextColumn}>
                  <Text style={[styles.progressTitle, { color: isRewatchActive ? c.accentInk : c.textPrimary }]}>
                    {watchedCount} of {airedEpisodes.length} {isRewatchActive ? 'rewatched' : 'watched'}
                    {toCome > 0 ? ` · ${toCome} to come` : ''}
                  </Text>
                  {!!nextLine && (
                    <Text numberOfLines={2} style={[styles.progressSubtitle, { color: c.textSecondary }]}>{nextLine}</Text>
                  )}
                </View>
                {nextUp && <ChevronRight color={c.textTertiary} size={18} />}
              </GlassSurface>
            </PressableScale>

            {/* No bulk endpoint for rewatch ticks (RewatchEpisodeToggleView
                is per-episode only) — hidden during an active round rather
                than wired to a season-wide action that doesn't exist. */}
            {!isRewatchActive && (
            <PressableScale
              onPress={handleToggleSeasonWatched}
              disabled={isMarkingSeasonWatched || airedEpisodes.length === 0}
              style={[
                styles.markButton,
                allAiredWatched
                  ? { backgroundColor: 'transparent', borderWidth: StyleSheet.hairlineWidth, borderColor: c.accentDim }
                  : { backgroundColor: c.accentFill },
                airedEpisodes.length === 0 && styles.markButtonDisabled,
              ]}
            >
              {isMarkingSeasonWatched ? (
                <ActivityIndicator color={allAiredWatched ? c.accentInk : c.onAccent} size="small" />
              ) : allAiredWatched ? (
                <>
                  <X color={c.accentInk} size={16} strokeWidth={2.5} />
                  <Text style={[styles.markButtonText, { color: c.accentInk }]}>Unmark Season Watched</Text>
                </>
              ) : (
                <>
                  <CheckCheck color={c.onAccent} size={16} strokeWidth={2.5} />
                  <Text style={[styles.markButtonText, { color: c.onAccent }]}>Mark Season Watched</Text>
                </>
              )}
            </PressableScale>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <EpisodeRow
            episode={item}
            onToggleWatched={handleToggleEpisode}
            onPress={handleEpisodePress}
            isToggling={togglingIds.has(item.tmdb_id)}
            airsTime={show?.airs_time}
            airsTimezone={show?.airs_timezone}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />

      <CascadeModal
        visible={catchup.visible}
        showTitle={catchup.showTitle}
        episodeLabel={catchup.episodeLabel}
        previousCount={catchup.previousCount}
        onConfirm={catchup.confirm}
        onCancel={catchup.cancel}
        onDismiss={catchup.dismiss}
        onNeverForThisShow={catchup.neverForShow}
      />

      <Snackbar
        visible={catchup.undoVisible}
        message={`Marked ${catchup.undoCount} episode${catchup.undoCount !== 1 ? 's' : ''} watched`}
        actionLabel="UNDO"
        onAction={catchup.performUndo}
        onDismiss={catchup.dismissUndo}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextColumn: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  headerSubtitle: {
    fontSize: 12,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  listHeader: {
    gap: 14,
    marginBottom: 16,
  },
  progressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
  },
  progressTextColumn: {
    flex: 1,
    gap: 2,
  },
  progressTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  progressSubtitle: {
    fontSize: 13,
  },
  markButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    height: 48,
  },
  markButtonDisabled: {
    opacity: 0.4,
  },
  markButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  separator: {
    height: 10,
  },
  errorBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: {
    fontSize: 13,
  },
});
