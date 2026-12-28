// client-mobile/app/(tabs)/index.tsx
// Glix V2 — Shows Hub
// Dual-tab layout (mirrors TV Time): a top-level segmented control switches
// between WATCH LIST (dense FlashList of tracked episodes with icon sections
// and the circular checkmarks) and UPCOMING (a nested List/Grid/Calendar row
// showing everything airing next).

import { flyPoster } from '../../lib/posterFlight';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bookmark, CalendarDays, History, Hourglass, LayoutGrid, List as ListIcon, ListChecks, Play, RefreshCw, Tv } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CalendarGrid from '../../components/CalendarGrid';
import CascadeModal from '../../components/CascadeModal';
import EaseIn from '../../components/EaseIn';
import GlassSurface from '../../components/GlassSurface';
import HaloGlow from '../../components/HaloGlow';
import EndCreditsBanner from '../../components/EndCreditsBanner';
import HistoryRow from '../../components/HistoryRow';
import HubHeadingSwitch, { HubKind } from '../../components/HubHeadingSwitch';
import IconTabs, { IconTab } from '../../components/IconTabs';
import PressableScale from '../../components/PressableScale';
import RowSkeleton from '../../components/RowSkeleton';
import { SegmentedControl } from '../../components/SegmentedControl';
import ShowPosterCard from '../../components/ShowPosterCard';
import { coverKey, useCovers } from '../../store/libraryPosters';
import { useSwipeUndo } from '../../components/SwipeWatched';
import ShowRow from '../../components/ShowRow';
import Snackbar from '../../components/Snackbar';
import { DayHeading, DayPill, GridCells, PastPills } from '../../components/UpcomingDay';
import UpcomingGroupCard from '../../components/UpcomingGroupCard';
import UpcomingRow from '../../components/UpcomingRow';
import ViewToggle from '../../components/ViewToggle';
import { isAnimeByGenresAndLanguage } from '../../lib/anime';
import {
  hasAiredAt,
  pad,
  resolveAirInstant,
  resolveDisplayDateIso,
  todayLocalIso,
} from '../../lib/dateFormat';
import { episodeReel } from '../../lib/episodeReel';
import { clearFlashListLayoutCacheOnChange } from '../../lib/flashListLayout';
import { useIntroWindow } from '../../lib/motion';
import { useNow } from '../../lib/useNow';
import { useScreenActive } from '../../lib/useScreenActive';
import { useCardHighlight } from '../../lib/useCardHighlight';
import { useAppTheme } from '../../lib/theme';
import {
  buildUpcomingItems,
  formatEpisodeRange,
  groupUpcomingItemsByDate,
  pickNextEpisode,
  UpcomingItem,
} from '../../lib/upcoming';
import { gridDays, layoutUpcoming, type UpcomingGridEntry, type UpcomingRowEntry } from '../../lib/upcomingLayout';
import { useCatchupCascade } from '../../lib/useCatchupCascade';
import { Episode, HistoryEntry, isShowFullyCovered, useWatchStore, WatchlistBuckets, WatchlistEntry } from '../../store/watchStore';
import { useLayoutFor, usePreferencesStore } from '../../store/preferencesStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

// ─── Top-level / nested tabs ────────────────────────────────────────────────────

type HubTab = 'watchlist' | 'upcoming';
type UpcomingView = 'list' | 'calendar';

// ─── Filter categories (Watch List tab) ────────────────────────────────────────

type FilterKey = 'WATCH_NEXT' | 'ATTENTION' | 'NOT_STARTED' | 'HISTORY';

const FILTERS: IconTab<FilterKey>[] = [
  { value: 'WATCH_NEXT', label: 'Watch next', Icon: Play },
  { value: 'ATTENTION', label: 'Been a while', Icon: Hourglass },
  { value: 'NOT_STARTED', label: 'Not started', Icon: Bookmark },
  { value: 'HISTORY', label: 'History', Icon: History },
];

const UPCOMING_VIEWS: IconTab<'list' | 'grid' | 'calendar'>[] = [
  { value: 'list', label: 'List', Icon: ListIcon },
  { value: 'grid', label: 'Grid', Icon: LayoutGrid },
  { value: 'calendar', label: 'Calendar', Icon: CalendarDays },
];

// ─── Types ────────────────────────────────────────────────────────────────────

interface ShowEpisodeRow {
  id: string; // unique key: `${showId}-${episodeId}`, or `zombie-${showId}`
  showId: number;
  showTitle: string;
  posterPath: string | null;
  /** Null when this entry has no cached episode data at all (e.g. two
   *  consecutive TMDB eager-cache failures right after adding a show) —
   *  the row renders a fallback "tap to retry" state instead of episode
   *  details. See ZombieRow. */
  episode: Episode | null;
  /** Whether the row's next episode has already aired. When false the
   *  checkmark is disabled — a future episode can't be marked watched. */
  isAired: boolean;
  rewatching: boolean;
  /** The season strip for ShowRow, from lib/episodeReel.ts. */
  reel: string;
  reelIndex: number;
  /** episode.air_date resolved to the DEVICE's local calendar day via
   *  resolveDisplayDateIso (lib/dateFormat.ts), not the raw TMDB string —
   *  see buildRows' own comment on why this row-level field exists at all.
   *  Null iff there's no episode or no air_date at all. */
  displayAirDate: string | null;
  /** Grid card: 0–100, and how many aired episodes are still to watch. */
  progress: number;
  left: number;
  /** For recency-aware pill sorting. ISO string or null. */
  lastWatchedAt: string | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Picks the "next" episode from a watchlist entry — the lowest-numbered
 * unwatched episode that has already aired. Falls back to the first episode
 * overall if none qualifies (to show shows with 0 episodes aired yet).
 */
/*
 * Pill criteria (mirrors TV Time's "continue watching" model, made truthful
 * to each label). Categories are exclusive; HISTORY is a non-exclusive log
 * overlay of everything with any watch activity:
 *
 *   HAVEN'T STARTED   watched === 0                  — added, no episode watched
 *   UP TO DATE        aired>0 && watched >= aired    — caught up on all aired
 *   HAVEN'T WATCHED   0 < watched < aired            — started but behind. Sorted
 *   FOR A WHILE                                        stalest-first (oldest
 *                                                       last_watched_at at top),
 *                                                       so the label is literal.
 *   WATCH HISTORY     watched > 0                    — any activity, most-recent
 *                                                       first (a proper log).
 *
 * Recency comes from the backend's last_watched_at annotation, not a hard
 * stale-threshold filter: hiding actively-behind shows from every primary
 * pill would be worse UX than surfacing them, stalest-first.
 */
function buildRows(entries: WatchlistEntry[], filter: FilterKey): ShowEpisodeRow[] {
  // HISTORY is now handled separately by the backend / watch-history/ endpoint.
  // We return empty here so the FlashList for HISTORY is fed from the new data source instead.
  if (filter === 'HISTORY') return [];

  const todayMs = Date.now();
  const INACTIVITY_MS = 14 * 24 * 60 * 60 * 1000;
  const rows: ShowEpisodeRow[] = [];

  for (const entry of entries) {
    const { aired_episode_count, watched_episode_count, status } = entry;

    if (status === 'ARCHIVED') continue; // never show archived in the main list

    // Computed once per entry — used both to categorize and to build the
    // row below, instead of the two separate calls this used to make.
    const episode = pickNextEpisode(entry);
    // Incomplete season coverage must not turn a watched finale into a next
    // episode. Keep genuinely missing episode data visible through ZombieRow.
    if (!episode && entry.show.episodes.length > 0) continue;

    // Bug fix (2026-08-21, "Watch List shows a different weekday than
    // Upcoming for the same episode"): episode.air_date is TMDB's bare,
    // network-local calendar date — the Upcoming tab was already resolving
    // it to the device's local calendar day via resolveDisplayDateIso
    // (lib/dateFormat.ts), using the episode's exact air_datetime or the
    // show's airs_time/airs_timezone broadcast slot when known. This row
    // builder never did the same resolution, so the same episode could
    // legitimately land on different calendar days between the two tabs —
    // resolved once here and threaded through every place below that used
    // to read episode.air_date directly (isFreshDrop, isAired, and the row
    // itself, which ShowRow/gridBadgeForRow format from).
    const displayAirDate = episode?.air_date
      ? resolveDisplayDateIso(
          episode.air_date,
          episode.air_datetime,
          entry.show.airs_time,
          entry.show.airs_timezone
        )
      : null;

    // Categorize
    let category: FilterKey;
    if (watched_episode_count === 0) {
      category = 'NOT_STARTED';
    } else if (aired_episode_count > 0 && watched_episode_count >= aired_episode_count && isShowFullyCovered(entry)) {
      continue; // Up to date shows are omitted from the main "to watch" queue
    } else {
      let isFreshDrop = false;
      if (displayAirDate) {
        const airMs = new Date(`${displayAirDate}T00:00:00`).getTime();
        if (todayMs - airMs <= INACTIVITY_MS) {
          isFreshDrop = true;
        }
      }

      if (isFreshDrop) {
        category = 'WATCH_NEXT';
      } else if (entry.last_watched_at) {
        const lastWatchedMs = new Date(entry.last_watched_at).getTime();
        if (todayMs - lastWatchedMs > INACTIVITY_MS) {
          category = 'ATTENTION';
        } else {
          category = 'WATCH_NEXT';
        }
      } else {
        category = 'ATTENTION';
      }
    }

    if (category !== filter) continue;

    // `episode` is null when this entry has no cached episode data at all
    // (e.g. two consecutive TMDB eager-cache failures right after adding a
    // show) — this used to silently drop the entry from every bucket
    // ("zombie" watchlist rows the user could never find or retry from the
    // Hub). Push a fallback row instead; ZombieRow/its grid equivalent
    // route into the show detail screen, which re-triggers a real fetch.
    rows.push({
      id: `show-${entry.show.tmdb_id}`,
      showId: entry.show.tmdb_id,
      showTitle: entry.show.title,
      posterPath: entry.show.poster_path,
      episode,
      rewatching: !!entry.active_rewatch,
      ...(episode ? episodeReel(entry.show.episodes, episode) : { reel: '', reelIndex: 0 }),
      isAired: hasAiredAt(episode?.air_date, episode?.air_datetime, entry.show.airs_time, entry.show.airs_timezone),
      displayAirDate,
      progress: entry.progress_percentage,
      left: Math.max(0, aired_episode_count - watched_episode_count),
      lastWatchedAt: entry.last_watched_at,
    });
  }

  // Recency-aware ordering makes the recency-labelled pills honest.
  const ms = (v: string | null) => (v ? new Date(v).getTime() : 0);
  if (filter === 'ATTENTION') {
    rows.sort((a, b) => ms(a.lastWatchedAt) - ms(b.lastWatchedAt)); // stalest first
  } else if (filter === 'WATCH_NEXT') {
    rows.sort((a, b) => ms(b.lastWatchedAt) - ms(a.lastWatchedAt)); // most recent first
  }

  return rows;
}

function getAllEntries(watchlist: WatchlistBuckets): WatchlistEntry[] {
  return [
    ...watchlist.to_watch.results,
    ...watchlist.up_to_date.results,
    ...watchlist.archived.results,
  ];
}

/** The line under the episode on a Watch List grid card: how much is left, or
 *  when the next episode airs (lime when that is today or tomorrow). */
function gridNote(item: ShowEpisodeRow): { note?: string; noteHot?: boolean } {
  if (item.isAired) return { note: item.left > 0 ? `${item.left} left` : undefined };
  if (!item.displayAirDate) return { note: 'No date yet' };
  const todayMs = new Date().setHours(0, 0, 0, 0);
  const airMs = new Date(`${item.displayAirDate}T00:00:00`).getTime();
  const diffDays = Math.round((airMs - todayMs) / 86400000);
  if (diffDays <= 0) return { note: 'Today', noteHot: true };
  if (diffDays === 1) return { note: 'Tomorrow', noteHot: true };
  return { note: `In ${diffDays} days` };
}

// ─── Zombie Row (List view fallback for zero-cached-episode entries) ──────────
// A watchlist entry can have no cached episode data at all — see the
// buildRows() comment on the null-episode row it produces. Shares ShowRow's
// footprint (poster + text column, same 100px height) for visual consistency
// in the list, but has no checkmark since there's nothing to mark watched —
// tapping through re-triggers a real TMDB fetch.
function ZombieRow({
  showId,
  showTitle,
  posterPath,
  highlightEnabled = false,
}: {
  showId: number;
  showTitle: string;
  posterPath: string | null;
  highlightEnabled?: boolean;
}) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { highlighted, highlightProps } = useCardHighlight('show', showId, highlightEnabled);
  return (
    <PressableScale
      {...highlightProps}
      style={[styles.zombieRow, { backgroundColor: highlighted ? c.accentFill : c.glassFill, borderColor: highlighted ? c.accentFill : c.hairline }]}
      onPress={(event) => { flyPoster(event, posterPath, false, { width: 56, inset: 8 }); router.push(`/show/${showId}`); }}
      accessibilityRole="button"
      accessibilityLabel={`${showTitle} — episode data unavailable, tap to retry`}
    >
      <Image
        source={posterPath ? { uri: `${POSTER_BASE_URL}${posterPath}` } : undefined}
        style={[styles.zombiePoster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        transition={150}
        recyclingKey={String(showId)}
        cachePolicy="memory-disk"
      />
      <View style={styles.zombieTextCol}>
        <Text style={[styles.zombieShowTitle, { color: highlighted ? c.onAccent : c.textPrimary }]} numberOfLines={1}>
          {showTitle}
        </Text>
        <Text style={[styles.zombieSubtitle, { color: highlighted ? c.onAccent : c.textTertiary }]}>
          Episode data unavailable — tap to retry
        </Text>
      </View>
      <RefreshCw color={highlighted ? c.onAccent : c.textTertiary} size={18} />
    </PressableScale>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ShowsScreen() {
  // Scoped selectors (not a bare useWatchStore()) — this is the default tab,
  // mounted for the app's whole lifetime, so a bare call re-rendered this
  // entire heavy screen (FlashList + posters + progress rings) on every
  // store mutation anywhere, including ones this screen doesn't render
  // anything from. See app/_layout.tsx for the full note.
  const watchlist = useWatchStore((s) => s.watchlist);
  const history = useWatchStore((s) => s.history);
  const isLoadingWatchlist = useWatchStore((s) => s.isLoadingWatchlist);
  const isLoadingHistory = useWatchStore((s) => s.isLoadingHistory);
  const error = useWatchStore((s) => s.error);
  const watchlistSyncedAt = useWatchStore((s) => s.watchlistSyncedAt);
  const watchlistReadFailed = useWatchStore((s) => s.watchlistReadFailed);
  const fetchWatchlist = useWatchStore((s) => s.fetchWatchlist);
  const fetchHistory = useWatchStore((s) => s.fetchHistory);
  const fetchNextHistoryPage = useWatchStore((s) => s.fetchNextHistoryPage);
  const clearError = useWatchStore((s) => s.clearError);
  const toggleWatchState = useWatchStore((s) => s.toggleWatchState);
  const bulkToggleWatchState = useWatchStore((s) => s.bulkToggleWatchState);
  const layout = useLayoutFor('shows');
  const setLayoutForScope = usePreferencesStore((s) => s.setLayoutForScope);
  const { highlightFilter } = useLocalSearchParams<{ highlightFilter?: string }>();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const router = useRouter();

  // Shows vs. Anime heading (Phase 75.2) — filters the WATCH LIST tab only.
  // UPCOMING is deliberately left unfiltered by hubKind: it's meant to read
  // as "everything airing next" regardless of which heading is selected, a
  // decision made explicitly rather than an oversight.
  const [hubKind, setHubKind] = useState<HubKind>('shows');
  const [activeTab, setActiveTab] = useState<HubTab>('watchlist');
  const [upcomingView, setUpcomingView] = useState<UpcomingView>('list');
  const [filter, setFilter] = useState<FilterKey>('WATCH_NEXT');
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Past sections (LAST WEEK / LAST MONTH) default closed — a bounded
  // catch-up list the user opts into, not a wall of backlog ahead of real
  // future dates. Only labels the user has explicitly opened live in here.
  const [expandedPastLabels, setExpandedPastLabels] = useState<string[]>([]);
  /** Upcoming same-day episode groups the user has opened (UpcomingGroupCard).
   *  Screen-level so FlashList cell recycling can't leak it between groups. */
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const watchlistListRef = useRef<FlashListRef<ShowEpisodeRow>>(null);
  const upcomingListRef = useRef<FlashListRef<UpcomingRowEntry | UpcomingGridEntry>>(null);
  // Two independent refs, not one shared between them — each FlashList
  // mounts/unmounts on its own (e.g. Upcoming's Calendar view unmounts
  // upcomingListRef while watchlistListRef stays mounted), so a single
  // shared "previous layout" would get stuck at the stale value whenever
  // either list wasn't currently mounted to report convergence, causing the
  // still-mounted list's cache to be re-cleared on every subsequent render.
  const previousWatchlistLayoutRef = useRef(layout);
  const previousUpcomingLayoutRef = useRef(layout);

  // Grid cells retain a row-normalizing minHeight. FlashList v2 carries that
  // measurement into its linear manager unless asked to clear its cache,
  // leaving grid-sized gaps between compact list rows after a toggle.
  if (previousWatchlistLayoutRef.current !== layout) {
    previousWatchlistLayoutRef.current = clearFlashListLayoutCacheOnChange(
      previousWatchlistLayoutRef.current,
      layout,
      watchlistListRef
    );
  }
  if (previousUpcomingLayoutRef.current !== layout) {
    previousUpcomingLayoutRef.current = clearFlashListLayoutCacheOnChange(
      previousUpcomingLayoutRef.current,
      layout,
      upcomingListRef
    );
  }

  const account = useWatchStore(s => s.profile?.id);
  const covers = useCovers(s => s.covers);
  // Chosen covers replace the show's own poster in all three Upcoming views.
  const upcomingShows = useMemo(
    () => [...watchlist.to_watch.results, ...watchlist.up_to_date.results].map((entry) => {
      const cover = account && covers[coverKey(account, 'show', entry.show.tmdb_id)];
      return cover ? { ...entry, show: { ...entry.show, poster_path: cover } } : entry;
    }),
    [watchlist, account, covers]
  );
  const upcomingItems = useMemo(() => buildUpcomingItems(upcomingShows), [upcomingShows]);
  // Resolved once per watchlist change, for the release-refetch timer.
  const upcomingInstants = useMemo(
    () => upcomingItems.map((item) => resolveAirInstant(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone).getTime()),
    [upcomingItems]
  );

  // The page's own clock moves once a minute, and only while Upcoming is on
  // screen. A row in its last day runs its own seconds (UpcomingCountdown), so
  // the list as a whole never re-renders every second.
  const screenActive = useScreenActive();
  const upcomingLive = screenActive && activeTab === 'upcoming';
  const now = useNow(60000, upcomingLive);

  // Arriving from "Add to Watchlist" (show detail) passes highlightFilter
  // so the newly added show's bucket is on-screen immediately instead of
  // requiring the user to hunt through pills. Also forces the WATCH LIST
  // top-level tab, in case this screen stayed mounted on UPCOMING.
  useEffect(() => {
    if (highlightFilter && FILTERS.some((f) => f.value === highlightFilter)) {
      setFilter(highlightFilter as FilterKey);
      setActiveTab('watchlist');
    }
  }, [highlightFilter]);

  // Catch-Up cascade modal — shared decision-tree hook (also used by the
  // season screen and episode detail screen). Un-watching bypasses this
  // entirely (handled directly in handleCheckPress's else branch below);
  // this only fires when marking an episode watched.
  // Passed directly (not wrapped in an inline arrow) — useCatchupCascade
  // latches this into a ref internally, but a stable reference here still
  // means the returned `catchup` object's identity only ever changes when
  // the modal's own state does, not on every ShowsScreen render.
  const catchup = useCatchupCascade(bulkToggleWatchState);

  const lastRefresh = useRef(0);
  useEffect(() => {
    if (!screenActive || Date.now() - lastRefresh.current < 60_000) return;
    lastRefresh.current = Date.now();
    void Promise.all([fetchWatchlist({ reuseRecent: true }), fetchHistory()]);
  }, [screenActive, fetchWatchlist, fetchHistory]);

  useEffect(() => {
    if (!screenActive) return;
    let nextRelease = Infinity;
    const currentTime = Date.now();
    for (const instant of upcomingInstants) {
      if (instant > currentTime) nextRelease = Math.min(nextRelease, instant);
    }
    if (!Number.isFinite(nextRelease)) return;
    const timeout = setTimeout(() => { void fetchWatchlist(); }, Math.min(2_147_483_647, nextRelease - currentTime + 1000));
    return () => clearTimeout(timeout);
  }, [screenActive, upcomingInstants, fetchWatchlist]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([fetchWatchlist(), fetchHistory()]);
    setIsRefreshing(false);
  }, [fetchWatchlist, fetchHistory]);

  // ── Watch History untick ──
  // Deferred on purpose: the toggle endpoint DELETES the WatchState row, so
  // an untick-then-undo would re-mark the episode with today's date and skew
  // stats/Year in Review. The row hides at once; the real toggle is sent only
  // when the undo snackbar times out, another untick starts, or the user
  // leaves Watch History — then the show is back in Watch Next at that
  // episode (pickNextEpisode = earliest aired unwatched). Undo sends nothing.
  const [pendingUntick, setPendingUntick] = useState<HistoryEntry | null>(null);
  const pendingUntickRef = useRef<HistoryEntry | null>(null);
  const commitPendingUntick = useCallback(() => {
    const entry = pendingUntickRef.current;
    if (!entry) return;
    pendingUntickRef.current = null;
    setPendingUntick(null);
    void toggleWatchState(entry.episode.tmdb_id);
  }, [toggleWatchState]);
  const handleHistoryUntick = useCallback(
    (entry: HistoryEntry) => {
      commitPendingUntick();
      pendingUntickRef.current = entry;
      setPendingUntick(entry);
    },
    [commitPendingUntick]
  );
  const undoHistoryUntick = useCallback(() => {
    pendingUntickRef.current = null;
    setPendingUntick(null);
  }, []);
  useEffect(() => {
    if (filter !== 'HISTORY' || activeTab !== 'watchlist') commitPendingUntick();
  }, [filter, activeTab, commitPendingUntick]);
  useEffect(() => () => commitPendingUntick(), [commitPendingUntick]);
  // toggleWatchState can only flip episodes of shows still on the watchlist;
  // older history rows keep a plain (non-tappable) tick.
  const untickableEpisodeIds = useMemo(() => {
    if (filter !== 'HISTORY') return null;
    const ids = new Set<number>();
    for (const entry of getAllEntries(watchlist)) {
      for (const ep of entry.show.episodes) ids.add(ep.tmdb_id);
    }
    return ids;
  }, [filter, watchlist]);
  const historyRows = useMemo(
    () => (pendingUntick ? history.results.filter((h) => h.id !== pendingUntick.id) : history.results),
    [history.results, pendingUntick]
  );

  const allEntries = useMemo(() => getAllEntries(watchlist), [watchlist]);
  // WATCH LIST rows are split by the Shows/Anime heading; UPCOMING (below)
  // is built from the unfiltered watchlist on purpose — see hubKind's note.
  const hubFilteredEntries = useMemo(
    () =>
      allEntries.filter((entry) => {
        const isAnime = isAnimeByGenresAndLanguage(entry.show.genres, entry.show.original_language);
        return hubKind === 'anime' ? isAnime : !isAnime;
      }),
    [allEntries, hubKind]
  );
  const queueOrder = useRef<{ scope: string; ids: number[] }>({ scope: '', ids: [] });
  const rows = useMemo(() => {
    const next = buildRows(hubFilteredEntries, filter);
    const scope = `${hubKind}-${filter}`;
    if (queueOrder.current.scope !== scope) queueOrder.current = { scope, ids: [] };
    const byShow = new Map(next.map((row) => [row.showId, row]));
    const ordered: ShowEpisodeRow[] = [];
    for (const id of queueOrder.current.ids) {
      const row = byShow.get(id);
      if (row) { ordered.push(row); byShow.delete(id); }
    }
    for (const row of byShow.values()) ordered.push(row);
    queueOrder.current.ids = ordered.map((row) => row.showId);
    return ordered;
  }, [hubFilteredEntries, filter, hubKind]);

  // Day-wise grouping (user-requested): TODAY/TOMORROW/weekday/exact-date
  // headers, so an episode of one show and an episode of another show
  // releasing on the same day land under one shared header instead of an
  // undifferentiated flat list. See lib/upcoming.ts's groupUpcomingItemsByDate.
  const currentDay = todayLocalIso(now);
  const upcomingRows = useMemo(() => {
    const day = new Date(`${currentDay}T12:00:00`);
    return layoutUpcoming(groupUpcomingItemsByDate(upcomingItems, day), expandedPastLabels, day);
  }, [upcomingItems, currentDay, expandedPastLabels]);
  const upcomingData: (UpcomingRowEntry | UpcomingGridEntry)[] = useMemo(
    () => (layout === 'grid' ? gridDays(upcomingRows) : upcomingRows),
    [layout, upcomingRows]
  );

  const togglePastSection = useCallback(
    (label: string) =>
      setExpandedPastLabels((prev) =>
        prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label]
      ),
    []
  );

  // Perf fix: this used to take (episodeId, showId, showTitle, seasonNumber,
  // episodeNumber) and close over `watchlist` directly, which meant its
  // identity — and therefore renderRow's, and therefore the onCheckPress
  // prop every visible ShowRow receives — was rebuilt on every single
  // watchlist mutation (i.e. every checkmark tap anywhere in the list).
  // ShowRow is memo()'d specifically to stop one row's tap from re-rendering
  // every other visible row, but a fresh onCheckPress reference each time
  // defeated that shallow-prop-equality check regardless of what else
  // changed. Single-param signature (episodeId only, matching ShowRow's
  // onCheckPress type exactly) + reading watchStore.getState() instead of
  // closing over the `watchlist` selector value makes this callback
  // reference genuinely stable across re-renders — show/season/episode/
  // label are all derivable from the episode lookup already done here, so
  // nothing is lost by not receiving them as arguments.
  const handleCheckPress = useCallback(
    (episodeId: number) => {
      const allEntries = getAllEntries(useWatchStore.getState().watchlist);
      const entry = allEntries.find((e) => e.show.episodes.some((ep) => ep.tmdb_id === episodeId));
      const episode = entry?.show.episodes.find((ep) => ep.tmdb_id === episodeId);
      if (!entry || !episode) return;

      if (episode.is_watched) {
        // Un-watching: no catch-up concern either way, update immediately
        // (no exit animation). Checking the catch-up backend here too
        // would risk popping "mark previous episodes watched?" on an
        // UN-watch tap whenever an earlier episode happens to be
        // unwatched — wrong prompt for the action being taken.
        toggleWatchState(episodeId);
        return;
      }

      // Catch-up runs independently; every modal outcome is idempotent.
      const label = `S${pad(episode.season_number)}E${pad(episode.episode_number)}`;
      catchup.checkEpisode(entry.show.tmdb_id, episodeId, entry.show.title, label);
      void toggleWatchState(episodeId);
    },
    [catchup, toggleWatchState]
  );

  /** Grid checkmark callback; list rows advance immediately in place.
   *
   *  Bug fix (2026-08-07, grid mark-watched lag): this used to `await
   *  catchup.checkEpisode(...)` before committing — a real POST to a
   *  Render free-tier dyno (up to a ~20-50s cold-start RTT) sitting
   *  directly between the tap and the store update, during which the
   *  card's checkmark sat frozen and swallowed further taps. Firing the
   *  check WITHOUT awaiting and committing immediately is exactly the
   *  contract handleCheckPress (list mode, below) already relies on: every
   *  Catch-Up modal outcome (confirm/cancel/neverForShow) finalizes this
   *  same episode watched regardless of what already happened to it, and
   *  bulkToggleWatchState now skips ids whose server state already matches
   *  before hitting the wire (see watchStore.ts), so there's no
   *  double-toggle risk no matter which resolves first. */
  const handleGridCheckPress = useCallback(
    (
      episodeId: number,
      showId: number,
      showTitle: string,
      seasonNumber: number,
      episodeNumber: number,
      isWatched: boolean
    ) => {
      if (isWatched) {
        toggleWatchState(episodeId);
        return;
      }
      const label = `S${pad(seasonNumber)}E${pad(episodeNumber)}`;
      catchup.checkEpisode(showId, episodeId, showTitle, label);
      toggleWatchState(episodeId);
    },
    [catchup, toggleWatchState]
  );

  /** Upcoming tab's inline mark-watched (Phase G) — reuses handleGridCheckPress
   *  rather than a third implementation: an Upcoming item is only ever shown
   *  while unwatched (buildUpcomingItems filters to unwatched episodes), so
   *  this is always the "mark watched" direction, same catch-up-aware flow,
   *  no exit-collapse animation to coordinate (UpcomingRow/the grid card
   *  have none, unlike ShowRow). Works for both the List and Grid views. */
  const handleUpcomingMarkWatched = useCallback(
    (item: UpcomingItem) => {
      if (item.episodeId == null) return;
      handleGridCheckPress(item.episodeId, item.tmdbShowId, item.showTitle, item.seasonNumber, item.episodeNumber, false);
    },
    [handleGridCheckPress]
  );

  const toggleUpcomingGroup = useCallback(
    (key: string) => setExpandedGroups((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key])),
    []
  );

  /** "Mark all watched" on a same-day group. Catch-up is checked from the
   *  earliest episode (covers earlier episodes of the same season and earlier
   *  seasons); the batch commits immediately, same un-awaited contract as
   *  handleGridCheckPress — every modal outcome is idempotent. */
  const handleUpcomingMarkAll = useCallback(
    (items: UpcomingItem[]) => {
      const ids = items.map((i) => i.episodeId).filter((id): id is number => id != null);
      if (ids.length === 0) return;
      const first = items[0];
      catchup.checkEpisode(first.tmdbShowId, ids[0], first.showTitle, formatEpisodeRange(items));
      void bulkToggleWatchState(ids, true);
    },
    [catchup, bulkToggleWatchState]
  );

  const { offerUndo, undoBar } = useSwipeUndo();
  const swipeEpisode = useCallback(async (episodeId: number) => {
    const findEntry = () => getAllEntries(useWatchStore.getState().watchlist)
      .find(e => e.show.episodes.some(ep => ep.tmdb_id === episodeId));
    const entry = findEntry();
    const episode = entry?.show.episodes.find(ep => ep.tmdb_id === episodeId);
    if (!entry || entry.active_rewatch || !episode || episode.is_watched ||
        !hasAiredAt(episode.air_date, episode.air_datetime, entry.show.airs_time, entry.show.airs_timezone)) return;
    const label = `S${pad(episode.season_number)}E${pad(episode.episode_number)}`;
    catchup.checkEpisode(entry.show.tmdb_id, episodeId, entry.show.title, label);
    await toggleWatchState(episodeId);
    const marked = findEntry()?.show.episodes.find(ep => ep.tmdb_id === episodeId);
    if (!marked?.is_watched) return;
    offerUndo(`${entry.show.title} · ${label} watched`, () => {
      if (findEntry()?.show.episodes.includes(marked)) void bulkToggleWatchState([episodeId], false);
    });
  }, [bulkToggleWatchState, catchup, offerUndo, toggleWatchState]);

  const renderRow = useCallback(
    ({ item }: { item: ShowEpisodeRow }): React.ReactElement => {
      if (!item.episode) {
        return <ZombieRow showId={item.showId} showTitle={item.showTitle} posterPath={item.posterPath} highlightEnabled={filter === 'NOT_STARTED' || filter === 'ATTENTION'} />;
      }
      const episode = item.episode;
      return (
        <ShowRow
          highlightEnabled={filter === 'NOT_STARTED' || filter === 'ATTENTION'}
          showId={item.showId}
          showTitle={item.showTitle}
          posterPath={item.posterPath}
          seasonNumber={episode.season_number}
          episodeNumber={episode.episode_number}
          episodeTitle={episode.title}
          episodeId={episode.tmdb_id}
          airDate={item.displayAirDate}
          isWatched={episode.is_watched}
          reel={item.reel}
          reelIndex={item.reelIndex}
          isAired={item.isAired}
          // Direct stable reference, not an inline wrapper — an inline
          // arrow here would be a fresh function every renderRow call,
          // defeating ShowRow's memo() regardless of handleCheckPress's own
          // stability. handleCheckPress now takes only episodeId (see its
          // definition above) specifically so it can be passed straight
          // through like this.
          onSwipeWatched={item.rewatching ? undefined : swipeEpisode}
          onCheckPress={handleCheckPress}
        />
      );
    },
    [handleCheckPress, filter, swipeEpisode]
  );

  // First-load ease-in (list layouts only): rows rise in a quick wave the
  // first time each list has data, never on scroll/recycle/refresh.
  const rowsIntro = useIntroWindow(rows.length > 0);
  const upcomingIntro = useIntroWindow(activeTab === 'upcoming' && upcomingData.length > 0);
  const historyIntro = useIntroWindow(filter === 'HISTORY' && historyRows.length > 0);
  const renderRowEased = useCallback(
    (args: { item: ShowEpisodeRow; index: number }) => (
      <EaseIn index={args.index} active={rowsIntro}>{renderRow(args)}</EaseIn>
    ),
    [renderRow, rowsIntro]
  );

  const renderGridRow = useCallback(
    ({ item }: { item: ShowEpisodeRow }): React.ReactElement => {
      if (!item.episode) {
        return (
          <ShowPosterCard
            highlightEnabled={filter === 'NOT_STARTED' || filter === 'ATTENTION'}
            showId={item.showId}
            title={item.showTitle}
            posterPath={item.posterPath}
            label="No data"
            note="Tap to retry"
          />
        );
      }
      const episode = item.episode;
      return (
        <ShowPosterCard
          highlightEnabled={filter === 'NOT_STARTED' || filter === 'ATTENTION'}
          showId={item.showId}
          title={item.showTitle}
          posterPath={item.posterPath}
          label={`S${pad(episode.season_number)} E${pad(episode.episode_number)}`}
          {...gridNote(item)}
          subtitle={episode.title}
          progressPercentage={item.progress}
          checkmark={{
            isWatched: episode.is_watched,
            disabled: !item.isAired && !episode.is_watched,
            itemId: episode.tmdb_id,
            onPress: () =>
              handleGridCheckPress(
                episode.tmdb_id,
                item.showId,
                item.showTitle,
                episode.season_number,
                episode.episode_number,
                episode.is_watched
              ),
          }}
        />
      );
    },
    [handleGridCheckPress, filter]
  );

  const renderUpcoming = useCallback(
    ({ item: row, index }: { item: UpcomingRowEntry | UpcomingGridEntry; index: number }): React.ReactElement => {
      const shared = { now, live: upcomingLive, onMarkWatched: handleUpcomingMarkWatched };
      switch (row.type) {
        case 'past':
          return <PastPills sections={row.sections} onToggle={togglePastSection} />;
        case 'day':
          return layout === 'grid'
            ? <DayHeading title={row.title} date={row.date} hot={row.hot} shows={row.shows} />
            : <DayPill title={row.title} date={row.date} hot={row.hot} />;
        case 'cells':
          return <GridCells look={row.look} cells={row.cells} {...shared} />;
        case 'group':
          return (
            <EaseIn index={index} active={upcomingIntro}>
              <UpcomingGroupCard
                groupKey={row.key}
                items={row.items}
                past={row.past}
                next={row.next}
                expanded={expandedGroups.includes(row.key)}
                onToggle={toggleUpcomingGroup}
                onMarkAllWatched={handleUpcomingMarkAll}
                {...shared}
              />
            </EaseIn>
          );
        case 'item':
          return (
            <EaseIn index={index} active={upcomingIntro}>
              <UpcomingRow item={row.data} past={row.past} next={row.next} {...shared} />
            </EaseIn>
          );
      }
    },
    [now, upcomingLive, layout, upcomingIntro, handleUpcomingMarkWatched, handleUpcomingMarkAll, togglePastSection, expandedGroups, toggleUpcomingGroup]
  );
  const upcomingItemType = useCallback((row: UpcomingRowEntry | UpcomingGridEntry) => (row.type === 'cells' ? row.look : row.type), []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow refreshing={isRefreshing} />
      {/* ── Header ── */}
      <View style={styles.header}>
        <HubHeadingSwitch value={hubKind} onChange={setHubKind} />
        <View style={styles.headerRight}>
          <PressableScale
            style={[styles.headerIcon, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
            onPress={() => router.push('/lists?media=tv' as any)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="My Lists"
          >
            <ListChecks color={c.accentInk} size={22} strokeWidth={2} />
          </PressableScale>
        </View>
      </View>

      {/* ── Error Banner ── */}
      {error && (
        <PressableScale
          style={[
            styles.errorBanner,
            { backgroundColor: c.negativeDim, borderColor: c.negativeBorder },
          ]}
          onPress={clearError}
        >
          <Text style={[styles.errorText, { color: c.negative }]}>{error}</Text>
        </PressableScale>
      )}

      {/* ── End Credits: 1 Dec – 15 Jan only, when the year has watches ── */}
      <EndCreditsBanner variant="shows" style={styles.endCredits} />

      {/* ── Top-level Tabs: Watch List / Upcoming ── */}
      <View style={styles.topTabsWrapper}>
        <SegmentedControl
          large
          segments={[
            { value: 'watchlist', label: 'Watch list' },
            { value: 'upcoming', label: 'Upcoming' },
          ]}
          selectedValue={activeTab}
          onValueChange={setActiveTab}
        />
      </View>

      {activeTab === 'watchlist' ? (
        <>
          {/* ── Sections, with list/grid at the end (History has one layout) ── */}
          <IconTabs
            items={FILTERS}
            value={filter}
            onChange={setFilter}
            end={filter !== 'HISTORY' && <ViewToggle scope="shows" box={styles.layoutBtn} />}
          />

          {/* ── List ── */}
          {filter === 'HISTORY' ? (
             isLoadingHistory && historyRows.length === 0 ? (
               <RowSkeleton />
             ) : historyRows.length === 0 ? (
               <View style={styles.centered}>
                 <GlassSurface radius={20} style={styles.emptyCard}>
                   <Tv color={c.textTertiary} size={48} strokeWidth={1.5} />
                   <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>Nothing here</Text>
                   <Text style={[styles.emptySubtitle, { color: c.textTertiary }]}>No watch history found.</Text>
                 </GlassSurface>
               </View>
             ) : (
               <FlashList
                 data={historyRows}
                 keyExtractor={(item) => item.id}
                 renderItem={({ item, index }) => (
                   <EaseIn index={index} active={historyIntro}>
                     <HistoryRow
                       item={item}
                       onUntick={untickableEpisodeIds?.has(item.episode.tmdb_id) ? handleHistoryUntick : undefined}
                     />
                   </EaseIn>
                 )}
                 contentContainerStyle={styles.listContent}
                 onEndReached={fetchNextHistoryPage}
                 onEndReachedThreshold={0.5}
                 refreshControl={
                   <RefreshControl
                     refreshing={isRefreshing}
                     onRefresh={handleRefresh}
                     tintColor={c.accentInk}
                   />
                 }
                 showsVerticalScrollIndicator={false}
               />
             )
          ) : isLoadingWatchlist && rows.length === 0 ? (
            <RowSkeleton card="reel" />
          ) : rows.length === 0 ? (
            <View style={styles.centered}>
              <GlassSurface radius={20} style={styles.emptyCard}>
                <Tv color={c.textTertiary} size={48} strokeWidth={1.5} />
                <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>Nothing here</Text>
                <Text style={[styles.emptySubtitle, { color: c.textTertiary }]}>
                  {filter === 'ATTENTION'
                    ? "You're all caught up — nothing needs attention."
                    : filter === 'NOT_STARTED'
                    ? `Every ${hubKind === 'anime' ? 'anime' : 'show'} in your list has been started.`
                    : `No ${hubKind === 'anime' ? 'anime' : 'shows'} to watch next.`}
                </Text>
              </GlassSurface>
            </View>
          ) : (
            <FlashList
              // Perf fix (2026-08-07): this used to key on `layout`, forcing
              // FlashList to fully unmount+remount (destroying every visible
              // ShowRow/ShowPosterCard, re-decoding every poster image) on
              // every list<->grid toggle. FlashList v2 already handles a
              // numColumns change on the existing layout manager instance
              // (verified against RecyclerViewManager.js's updateLayoutParams
              // — only `horizontal` toggling is unsupported without a
              // remount) and renderItem/extraData changing identity already
              // tells it which cells need to re-render. No key needed.
              ref={watchlistListRef}
              data={rows}
              maintainVisibleContentPosition={{ disabled: true }}
              keyExtractor={(item) => item.id}
              renderItem={layout === 'grid' ? renderGridRow : renderRowEased}
              getItemType={() => layout}
              numColumns={layout === 'grid' ? 3 : 1}
              extraData={layout}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  tintColor={c.accentInk}
                />
              }
              showsVerticalScrollIndicator={false}
            />
          )}
        </>
      ) : (
        <View style={styles.upcomingContainer}>
          {/* ── View: List / Grid / Calendar. List and Grid share the 'shows'
              layout with WATCH LIST; Calendar is its own view. ── */}
          <IconTabs
            items={UPCOMING_VIEWS}
            value={upcomingView === 'calendar' ? 'calendar' : layout}
            onChange={(view) => {
              setUpcomingView(view === 'calendar' ? 'calendar' : 'list');
              if (view !== 'calendar' && view !== layout) setLayoutForScope('shows', view);
            }}
          />

          {isLoadingWatchlist && upcomingItems.length === 0 ? (
            <RowSkeleton />
          ) : upcomingItems.length === 0 && (upcomingView === 'list' || upcomingShows.length === 0) ? (
            <View style={styles.centered}>
              <GlassSurface radius={20} style={styles.emptyCard}>
                <CalendarDays color={c.textTertiary} size={48} strokeWidth={1.5} />
                <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>Nothing here</Text>
                <Text style={[styles.emptySubtitle, { color: c.textTertiary }]}>
                  No upcoming episodes found.
                </Text>
              </GlassSurface>
            </View>
          ) : upcomingView === 'list' ? (
            <FlashList
              ref={upcomingListRef}
              data={upcomingData}
              keyExtractor={(row) => row.key}
              renderItem={renderUpcoming}
              getItemType={upcomingItemType}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  tintColor={c.accentInk}
                />
              }
              showsVerticalScrollIndicator={false}
            />
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.calendarScrollContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  tintColor={c.accentInk}
                />
              }
            >
              <CalendarGrid
                entries={upcomingShows}
                upcoming={upcomingItems}
                now={now}
                onMarkWatched={handleUpcomingMarkWatched}
                offline={watchlistReadFailed ? { savedAt: watchlistSyncedAt } : undefined}
              />
            </ScrollView>
          )}
        </View>
      )}

      {/* ── Cascade Catch-Up Modal ── */}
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

      {undoBar}
      <Snackbar
        visible={catchup.undoVisible}
        message={`Marked ${catchup.undoCount} episode${catchup.undoCount !== 1 ? 's' : ''} watched`}
        actionLabel="UNDO"
        onAction={catchup.performUndo}
        onDismiss={catchup.dismissUndo}
      />
      <Snackbar
        // keyed per episode so each untick gets its own full undo window
        key={pendingUntick?.id ?? 'no-untick'}
        visible={pendingUntick !== null}
        message={
          pendingUntick
            ? `Unmarked S${pad(pendingUntick.episode.season_number)} · E${pad(pendingUntick.episode.episode_number)}`
            : ''
        }
        actionLabel="UNDO"
        onAction={undoHistoryUntick}
        onDismiss={commitPendingUntick}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  endCredits: { marginHorizontal: 20, marginBottom: 12 },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    marginHorizontal: 20,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: { fontSize: 13 },
  topTabsWrapper: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  upcomingContainer: {
    flex: 1,
  },
  layoutBtn: { height: 36, borderRadius: 11 },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 120, // space for floating tab bar
  },
  calendarScrollContent: {
    paddingBottom: 120, // space for floating tab bar
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyCard: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 28,
    paddingVertical: 36,
    width: '100%',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  zombieRow: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 8,
    paddingRight: 24,
    alignItems: 'center',
    marginBottom: 8,
  },
  zombiePoster: { width: 56, height: 84, borderRadius: 10, opacity: 0.6 },
  zombieTextCol: { flex: 1, gap: 3 },
  zombieShowTitle: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  zombieSubtitle: { fontSize: 12, fontStyle: 'italic' },
});
