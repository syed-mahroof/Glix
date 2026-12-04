// client-mobile/app/(tabs)/index.tsx
// Glix V2 — Shows Hub
// Dual-tab layout (mirrors TV Time): a top-level segmented control switches
// between WATCH LIST (dense FlashList of tracked episodes with pill filters
// and the circular checkmarks) and UPCOMING (a nested List/Calendar toggle
// showing everything airing next).

import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, ChevronDown, ChevronUp, LayoutGrid, List as ListIcon, ListChecks, RefreshCw, Tv } from 'lucide-react-native';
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
import FilterPill from '../../components/FilterPill';
import GlassSurface from '../../components/GlassSurface';
import HaloGlow from '../../components/HaloGlow';
import EndCreditsBanner from '../../components/EndCreditsBanner';
import HistoryRow from '../../components/HistoryRow';
import HubHeadingSwitch, { HubKind } from '../../components/HubHeadingSwitch';
import LayoutToggle from '../../components/LayoutToggle';
import PressableScale from '../../components/PressableScale';
import RollingText from '../../components/RollingText';
import RowSkeleton from '../../components/RowSkeleton';
import { SegmentedControl } from '../../components/SegmentedControl';
import ShowPosterCard from '../../components/ShowPosterCard';
import ShowRow from '../../components/ShowRow';
import Snackbar from '../../components/Snackbar';
import UpcomingGroupCard from '../../components/UpcomingGroupCard';
import { isAnimeByGenresAndLanguage } from '../../lib/anime';
import {
  formatCountdown,
  formatDaysAgo,
  hasAiredAt,
  pad,
  resolveAirInstant,
  resolveDisplayDateIso,
  todayLocalIso,
} from '../../lib/dateFormat';
import { clearFlashListLayoutCacheOnChange } from '../../lib/flashListLayout';
import { useIntroWindow } from '../../lib/motion';
import { useScreenActive } from '../../lib/useScreenActive';
import { useCardHighlight } from '../../lib/useCardHighlight';
import { useAppTheme } from '../../lib/theme';
import {
  buildUpcomingItems,
  formatEpisodeRange,
  groupUpcomingItemsByDate,
  pickNextEpisode,
  UpcomingItem,
  UpcomingListEntry,
} from '../../lib/upcoming';
import { useCatchupCascade } from '../../lib/useCatchupCascade';
import { Episode, HistoryEntry, isShowFullyCovered, useWatchStore, WatchlistBuckets, WatchlistEntry } from '../../store/watchStore';
import { useLayoutFor, usePreferencesStore } from '../../store/preferencesStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

// ─── Top-level / nested tabs ────────────────────────────────────────────────────

type HubTab = 'watchlist' | 'upcoming';
type UpcomingView = 'list' | 'calendar';

// ─── Filter categories (Watch List tab) ────────────────────────────────────────

type FilterKey = 'WATCH_NEXT' | 'ATTENTION' | 'NOT_STARTED' | 'HISTORY';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'WATCH_NEXT', label: 'WATCH NEXT' },
  { key: 'ATTENTION', label: "HAVEN'T WATCHED FOR A WHILE" },
  { key: 'NOT_STARTED', label: "HAVEN'T STARTED" },
  { key: 'HISTORY', label: 'WATCH HISTORY' },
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
  /** episode.air_date resolved to the DEVICE's local calendar day via
   *  resolveDisplayDateIso (lib/dateFormat.ts), not the raw TMDB string —
   *  see buildRows' own comment on why this row-level field exists at all.
   *  Null iff there's no episode or no air_date at all. */
  displayAirDate: string | null;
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
      isAired: hasAiredAt(episode?.air_date, episode?.air_datetime, entry.show.airs_time, entry.show.airs_timezone),
      displayAirDate,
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

/** Ticking "now" for the UPCOMING tab's live countdowns. `active` gates the
 *  interval: the WATCH LIST tab is a heavy FlashList (posters + progress
 *  rings) and doesn't show any per-second countdown, so ticking there
 *  re-rendered the whole Shows Hub once a second for nothing. Only tick while
 *  the countdowns are actually on screen. Refreshes immediately on
 *  (re)activation so a value frozen from the last active period isn't shown
 *  for up to a second after switching back. */
function useNow(intervalMs: number, active: boolean = true): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

/** Grid card overlay badge for a Watch List row: episode label when aired,
 *  or a countdown when the next episode hasn't aired yet (highlighted for
 *  same-day/next-day urgency) — the "premiere tag/countdown" badge the
 *  poster-grid design calls for. */
function gridBadgeForRow(item: ShowEpisodeRow): { label: string; highlighted: boolean } {
  if (!item.episode) return { label: 'NO DATA', highlighted: false };
  if (item.isAired) {
    return {
      label: `S${pad(item.episode.season_number)} · E${pad(item.episode.episode_number)}`,
      highlighted: false,
    };
  }
  if (!item.displayAirDate) return { label: 'UPCOMING', highlighted: false };
  const todayMs = new Date().setHours(0, 0, 0, 0);
  const airMs = new Date(`${item.displayAirDate}T00:00:00`).getTime();
  const diffDays = Math.round((airMs - todayMs) / 86400000);
  if (diffDays <= 0) return { label: 'TODAY', highlighted: true };
  if (diffDays === 1) return { label: 'TOMORROW', highlighted: true };
  return { label: `+${diffDays} DAYS`, highlighted: false };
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
      onPress={() => router.push(`/show/${showId}`)}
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

// ─── Upcoming Row (Upcoming > List tab) ────────────────────────────────────────

function UpcomingRow({
  item,
  now,
  onMarkWatched,
}: {
  item: UpcomingItem;
  now: Date;
  /** Omitted (no checkmark rendered) when the episode hasn't aired yet — a
   *  future episode can't be marked watched (WatchStateToggleView rejects
   *  it server-side), so there's no point showing a tappable control that
   *  would just error. Present for TODAY items and for the aired-but-
   *  overdue items buildUpcomingItems() now keeps in this list (Phase G). */
  onMarkWatched?: (item: UpcomingItem) => void;
}) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const target = resolveAirInstant(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone);
  const { formatted, isImminent, dayOfWeek } = formatCountdown(target, now);
  const displayDateIso = resolveDisplayDateIso(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone);
  const isAired = hasAiredAt(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone, now);
  // Distinct from isAired: a TODAY item is technically "aired" (markable —
  // WatchStateToggleView's own gate is air_date <= today) but still shows
  // its normal countdown text; only a genuinely past date (Phase G's
  // overdue items) swaps to the "OVERDUE" label — formatCountdown clamps a
  // negative diff to 00:00:00, which would misleadingly read as "airing
  // right now" instead of "N days ago" for those.
  const isOverdue = displayDateIso < todayLocalIso(now);
  const canMarkWatched = isAired && item.episodeId != null && !!onMarkWatched;

  return (
    <PressableScale
      style={[styles.upcomingRow, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
      onPress={() =>
        router.push({
          pathname: `/show/${item.tmdbShowId}` as any,
          params: { title: item.showTitle, poster_path: item.posterPath ?? '' },
        })
      }
      accessibilityRole="button"
      accessibilityLabel={`${item.showTitle} — S${pad(item.seasonNumber)}E${pad(item.episodeNumber)}`}
    >
      <Image
        source={item.posterPath ? { uri: `${POSTER_BASE_URL}${item.posterPath}` } : undefined}
        style={[styles.upcomingPoster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        transition={150}
        recyclingKey={String(item.tmdbShowId)}
        cachePolicy="memory-disk"
      />
      <View style={styles.upcomingTextCol}>
        <Text style={[styles.upcomingShowTitle, { color: c.textPrimary }]} numberOfLines={1}>
          {item.showTitle}
        </Text>
        <Text style={[styles.upcomingEpLabel, { color: c.textSecondary }]} numberOfLines={1}>
          S{pad(item.seasonNumber)}E{pad(item.episodeNumber)} · {item.episodeTitle}
        </Text>
        <RollingText
          itemKey={item.key}
          text={isOverdue ? formatDaysAgo(displayDateIso, now) : `${formatted} (${dayOfWeek})`}
          style={[
            styles.upcomingCountdown,
            { color: c.textSecondary },
            isImminent && { color: c.accentInk },
            isOverdue && { color: c.negative },
          ]}
        />
      </View>
      {canMarkWatched && (
        <PressableScale
          onPress={(event) => {
            event.stopPropagation();
            onMarkWatched!(item);
          }}
          hitSlop={10}
          style={[styles.upcomingCheckBtn, { borderColor: c.hairline }]}
          accessibilityRole="button"
          accessibilityLabel="Mark as watched"
        >
          <View style={[styles.upcomingCheckCircle, { borderColor: c.accentFill }]} />
        </PressableScale>
      )}
    </PressableScale>
  );
}

// ─── Upcoming Section Header (day-wise grouping) ───────────────────────────────

/** Past-dated headers (LAST WEEK / LAST MONTH — recently-aired episodes the
 *  user hasn't marked) are collapsible and default closed, so a catch-up
 *  section can never swallow the screen ahead of the genuinely future
 *  TODAY/TOMORROW/weekday sections. Every future header is a plain,
 *  non-interactive date label, unchanged from Phase 18. */
function UpcomingSectionHeader({
  label,
  count,
  collapsible,
  collapsed,
  onToggleCollapse,
}: {
  label: string;
  count: number;
  collapsible?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const isCollapsible = !!collapsible && onToggleCollapse != null;

  const pill = (
    <View style={styles.upcomingSectionHeaderRow}>
      <View
        style={[
          styles.upcomingSectionPill,
          { backgroundColor: c.glassFill, borderColor: c.hairline },
          isCollapsible && { borderColor: c.negative },
        ]}
      >
        <Text
          style={[
            styles.upcomingSectionPillText,
            { color: isCollapsible ? c.negative : c.textSecondary },
          ]}
        >
          {isCollapsible ? `${label} (${count})` : label}
        </Text>
        {isCollapsible &&
          (collapsed ? (
            <ChevronDown size={14} color={c.negative} style={styles.upcomingSectionChevron} />
          ) : (
            <ChevronUp size={14} color={c.negative} style={styles.upcomingSectionChevron} />
          ))}
      </View>
    </View>
  );

  if (!isCollapsible) return pill;

  return (
    <PressableScale
      onPress={onToggleCollapse}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${count} missed episodes`}
      accessibilityState={{ expanded: !collapsed }}
    >
      {pill}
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
  const upcomingListRef = useRef<FlashListRef<UpcomingListEntry>>(null);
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

  const upcomingItems = useMemo(
    () => buildUpcomingItems([...watchlist.to_watch.results, ...watchlist.up_to_date.results]),
    [watchlist]
  );
  // Resolved once per watchlist change; the countdown tick below and the
  // release-refetch timer used to re-resolve every item on every tick.
  const upcomingInstants = useMemo(
    () => upcomingItems.map((item) => resolveAirInstant(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone).getTime()),
    [upcomingItems]
  );

  // Phase 75.8: ticked at a flat 1s whenever the Upcoming List view was
  // active, regardless of whether anything was actually about to air —
  // re-rendering the whole list every second even when the soonest item
  // was weeks out. Only ticks that fast when something is genuinely
  // imminent (<1h away); otherwise a 60s tick is plenty for a countdown
  // measured in days. Deliberately NOT memoized on `upcomingItems` alone —
  // this component already re-renders once per tick (useNow's own state
  // update below) while active, so a plain recompute against Date.now() at
  // each of those renders is what lets crossing the 1h boundary self-correct
  // without waiting on the next watchlist refetch.
  //
  // Perf fix (2026-08-07): this used to run unconditionally on every render
  // of ShowsScreen, including every render of the WATCH LIST tab and the
  // Upcoming GRID view, where its result (tickIntervalMs) is never read —
  // useNow(_, active=false) below ignores it entirely. Each iteration calls
  // resolveAirInstant(), which was the single most expensive routine
  // operation in the app before dateFormat.ts's Intl.DateTimeFormat caching,
  // and even post-cache still allocates Dates per item. Skipping the whole
  // pass whenever nothing on screen actually consumes it is strictly free.
  const screenActive = useScreenActive();
  const isUpcomingListTicking = screenActive && activeTab === 'upcoming' && upcomingView === 'list';
  let soonestFutureMs = Infinity;
  if (isUpcomingListTicking) {
    const nowMs = Date.now();
    for (const instant of upcomingInstants) {
      const delta = instant - nowMs;
      if (delta > 0 && delta < soonestFutureMs) soonestFutureMs = delta;
    }
  }
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const tickIntervalMs = soonestFutureMs < ONE_HOUR_MS ? 1000 : 60000;
  const now = useNow(tickIntervalMs, isUpcomingListTicking);

  // Arriving from "Add to Watchlist" (show detail) passes highlightFilter
  // so the newly added show's bucket is on-screen immediately instead of
  // requiring the user to hunt through pills. Also forces the WATCH LIST
  // top-level tab, in case this screen stayed mounted on UPCOMING.
  useEffect(() => {
    if (highlightFilter && FILTERS.some((f) => f.key === highlightFilter)) {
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
    void Promise.all([fetchWatchlist(), fetchHistory()]);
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
  const upcomingEntries = useMemo(
    () => groupUpcomingItemsByDate(upcomingItems, new Date(`${currentDay}T12:00:00`)),
    [upcomingItems, currentDay]
  );

  // A collapsible header itself always renders (it's the toggle affordance);
  // only the item rows beneath it hide while collapsed. Items of one bucket
  // are contiguous right after their header (buildUpcomingItems sorts by
  // airDate), so a single pass tracking "am I inside a hidden section" works.
  const visibleUpcomingEntries = useMemo(() => {
    const result: UpcomingListEntry[] = [];
    let hidingItems = false;
    for (const entry of upcomingEntries) {
      if (entry.type === 'header') {
        hidingItems = entry.collapsible && !expandedPastLabels.includes(entry.label);
        result.push(entry);
        continue;
      }
      if (!hidingItems) result.push(entry);
    }
    return result;
  }, [upcomingEntries, expandedPastLabels]);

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
          isAired={item.isAired}
          // Direct stable reference, not an inline wrapper — an inline
          // arrow here would be a fresh function every renderRow call,
          // defeating ShowRow's memo() regardless of handleCheckPress's own
          // stability. handleCheckPress now takes only episodeId (see its
          // definition above) specifically so it can be passed straight
          // through like this.
          onCheckPress={handleCheckPress}
        />
      );
    },
    [handleCheckPress, filter]
  );

  // First-load ease-in (list layouts only): rows rise in a quick wave the
  // first time each list has data, never on scroll/recycle/refresh.
  const rowsIntro = useIntroWindow(rows.length > 0);
  const upcomingIntro = useIntroWindow(activeTab === 'upcoming' && visibleUpcomingEntries.length > 0);
  const historyIntro = useIntroWindow(filter === 'HISTORY' && historyRows.length > 0);
  const renderRowEased = useCallback(
    (args: { item: ShowEpisodeRow; index: number }) => (
      <EaseIn index={args.index} active={rowsIntro}>{renderRow(args)}</EaseIn>
    ),
    [renderRow, rowsIntro]
  );

  const renderGridRow = useCallback(
    ({ item }: { item: ShowEpisodeRow }): React.ReactElement => {
      const badge = gridBadgeForRow(item);
      if (!item.episode) {
        return (
          <ShowPosterCard
            highlightEnabled={filter === 'NOT_STARTED' || filter === 'ATTENTION'}
            showId={item.showId}
            title={item.showTitle}
            posterPath={item.posterPath}
            overlayBadge={badge.label}
            subtitle="Tap to retry"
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
          overlayBadge={badge.label}
          overlayBadgeHighlighted={badge.highlighted}
          subtitle={episode.title}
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

  const renderUpcomingEntry = useCallback(
    ({ item: entry }: { item: UpcomingListEntry }): React.ReactElement =>
      entry.type === 'header' ? (
        <UpcomingSectionHeader
          label={entry.label}
          count={entry.count}
          collapsible={entry.collapsible}
          collapsed={!expandedPastLabels.includes(entry.label)}
          onToggleCollapse={entry.collapsible ? () => togglePastSection(entry.label) : undefined}
        />
      ) : entry.type === 'group' ? (
        <UpcomingGroupCard
          groupKey={entry.key}
          items={entry.items}
          now={now}
          expanded={expandedGroups.includes(entry.key)}
          onToggle={toggleUpcomingGroup}
          onMarkWatched={handleUpcomingMarkWatched}
          onMarkAllWatched={handleUpcomingMarkAll}
        />
      ) : (
        <UpcomingRow item={entry.data} now={now} onMarkWatched={handleUpcomingMarkWatched} />
      ),
    [now, handleUpcomingMarkWatched, handleUpcomingMarkAll, expandedPastLabels, togglePastSection, expandedGroups, toggleUpcomingGroup]
  );
  const renderUpcomingEased = useCallback(
    (args: { item: UpcomingListEntry; index: number }) => (
      <EaseIn index={args.index} active={upcomingIntro}>{renderUpcomingEntry(args)}</EaseIn>
    ),
    [renderUpcomingEntry, upcomingIntro]
  );

  const renderUpcomingGridEntry = useCallback(
    ({ item: entry }: { item: UpcomingListEntry }): React.ReactElement => {
      if (entry.type === 'header')
        return (
          <UpcomingSectionHeader
            label={entry.label}
            count={entry.count}
            collapsible={entry.collapsible}
            collapsed={!expandedPastLabels.includes(entry.label)}
            onToggleCollapse={entry.collapsible ? () => togglePastSection(entry.label) : undefined}
          />
        );
      // Grid: one poster for the whole drop; tapping opens the show, where
      // the season screen already lists and bulk-marks these episodes.
      const item = entry.type === 'group' ? entry.items[0] : entry.data;
      const displayDateIso = resolveDisplayDateIso(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone);
      const isOverdue = displayDateIso < todayLocalIso(now);
      const isAired = hasAiredAt(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone, now);
      const target = resolveAirInstant(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone);
      const { formatted, isImminent, dayOfWeek } = formatCountdown(target, now);
      if (entry.type === 'group')
        return (
          <ShowPosterCard
            showId={item.tmdbShowId}
            title={item.showTitle}
            posterPath={item.posterPath}
            overlayBadge={`${entry.items.length} EPISODES`}
            overlayBadgeHighlighted
            subtitle={formatEpisodeRange(entry.items)}
          />
        );
      return (
        <ShowPosterCard
          showId={item.tmdbShowId}
          title={item.showTitle}
          posterPath={item.posterPath}
          overlayBadge={isOverdue ? formatDaysAgo(displayDateIso, now) : `${formatted} (${dayOfWeek})`}
          overlayBadgeHighlighted={isImminent}
          subtitle={`S${pad(item.seasonNumber)}E${pad(item.episodeNumber)} · ${item.episodeTitle}`}
          checkmark={
            isAired && item.episodeId != null
              ? { isWatched: false, itemId: item.episodeId, onPress: () => handleUpcomingMarkWatched(item) }
              : undefined
          }
        />
      );
    },
    [now, handleUpcomingMarkWatched, expandedPastLabels, togglePastSection]
  );

  const upcomingItemType = useCallback(
    (entry: UpcomingListEntry) => entry.type,
    []
  );

  const upcomingOverrideLayout = useCallback(
    (layout: { span?: number }, entry: UpcomingListEntry, _index: number, maxColumns: number) => {
      // Section headers always span the full row width, even in the
      // 2-column grid view — otherwise a header would sit awkwardly next
      // to a poster card instead of separating the day's items cleanly.
      if (entry.type === 'header') layout.span = maxColumns;
    },
    []
  );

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
          segments={[
            { value: 'watchlist', label: 'WATCH LIST' },
            { value: 'upcoming', label: 'UPCOMING' },
          ]}
          selectedValue={activeTab}
          onValueChange={setActiveTab}
        />
      </View>

      {activeTab === 'watchlist' ? (
        <>
          {/* ── Filter Pills ── */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pillsContainer}
            style={styles.pillsScroll}
          >
            {FILTERS.map((f) => (
              <FilterPill
                key={f.key}
                label={f.label}
                active={filter === f.key}
                onPress={() => setFilter(f.key)}
              />
            ))}
          </ScrollView>

          {/* ── Layout toggle: right-aligned below the pills ── */}
          <View style={styles.layoutToggleRow}>
            <LayoutToggle scope="shows" />
          </View>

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
            <RowSkeleton />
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
          {/* ── View toggle: List / Grid / Calendar ──
              Deliberately NOT another full-width SegmentedControl — stacked
              directly under the WATCH LIST/UPCOMING bar, a second identical
              full-width pill read as "4 stacked bars." This is a compact,
              icon-only, right-aligned utility control instead — visually a
              tier below the primary tab switch, not a peer to it.
              3-way, not a separate global-toggle-plus-2-way-control: List
              and Grid both drive the same 'shows'-scoped layout the pills
              row's toggle drives on WATCH LIST, so a duplicate toggle
              stacked on top of this one would just be a second control for
              the same state. Calendar is its own view, orthogonal to
              list/grid. */}
          <View
            style={[
              styles.viewToggleRow,
              { backgroundColor: c.glassFill, borderColor: c.hairline },
            ]}
          >
            <PressableScale
              onPress={() => {
                setUpcomingView('list');
                if (layout !== 'list') setLayoutForScope('shows', 'list');
              }}
              style={[
                styles.viewToggleBtn,
                upcomingView === 'list' &&
                  layout === 'list' && { backgroundColor: c.accentFill },
              ]}
              // Asymmetric, not a flat 8 — these three sit in a row with only
              // a 4pt gap between them (viewToggleRow), so an 8pt hitSlop on
              // every side would make adjacent buttons' hit regions overlap
              // (mis-tap risk the checklist itself warns about). Vertical has
              // no neighbor, so it gets the full 8pt; horizontal stays at 2pt
              // so the two 2pt slops from neighboring buttons meet exactly at
              // the 4pt gap's midpoint, never overlapping.
              hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
              accessibilityRole="button"
              accessibilityLabel="List view"
              accessibilityState={{ selected: upcomingView === 'list' && layout === 'list' }}
            >
              <ListIcon
                color={
                  upcomingView === 'list' && layout === 'list' ? c.onAccent : c.textSecondary
                }
                size={16}
                strokeWidth={2.25}
              />
            </PressableScale>
            <PressableScale
              onPress={() => {
                setUpcomingView('list');
                if (layout !== 'grid') setLayoutForScope('shows', 'grid');
              }}
              style={[
                styles.viewToggleBtn,
                upcomingView === 'list' &&
                  layout === 'grid' && { backgroundColor: c.accentFill },
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
              accessibilityRole="button"
              accessibilityLabel="Grid view"
              accessibilityState={{ selected: upcomingView === 'list' && layout === 'grid' }}
            >
              <LayoutGrid
                color={
                  upcomingView === 'list' && layout === 'grid' ? c.onAccent : c.textSecondary
                }
                size={16}
                strokeWidth={2.25}
              />
            </PressableScale>
            <PressableScale
              onPress={() => setUpcomingView('calendar')}
              style={[
                styles.viewToggleBtn,
                upcomingView === 'calendar' && { backgroundColor: c.accentFill },
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 2, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Calendar view"
              accessibilityState={{ selected: upcomingView === 'calendar' }}
            >
              <CalendarDays
                color={upcomingView === 'calendar' ? c.onAccent : c.textSecondary}
                size={16}
                strokeWidth={2.25}
              />
            </PressableScale>
          </View>

          {isLoadingWatchlist && upcomingItems.length === 0 ? (
            <RowSkeleton />
          ) : upcomingItems.length === 0 ? (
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
              data={visibleUpcomingEntries}
              keyExtractor={(entry) => entry.key}
              renderItem={layout === 'grid' ? renderUpcomingGridEntry : renderUpcomingEased}
              getItemType={upcomingItemType}
              overrideItemLayout={layout === 'grid' ? upcomingOverrideLayout : undefined}
              numColumns={layout === 'grid' ? 3 : 1}
              extraData={[layout, expandedPastLabels, expandedGroups]}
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
              <CalendarGrid items={upcomingItems} />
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
  viewToggleRow: {
    flexDirection: 'row',
    alignSelf: 'flex-end',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 3,
    marginHorizontal: 20,
    marginBottom: 12,
  },
  viewToggleBtn: {
    width: 32,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upcomingContainer: {
    flex: 1,
  },
  layoutToggleRow: {
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  pillsScroll: { flexGrow: 0 },
  pillsContainer: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
    flexDirection: 'row',
  },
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
  upcomingSectionHeaderRow: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 10,
  },
  upcomingSectionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  upcomingSectionPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  upcomingSectionChevron: {
    marginLeft: 6,
  },
  upcomingRow: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 10,
    alignItems: 'center',
    marginBottom: 10,
  },
  upcomingPoster: { width: 54, height: 80, borderRadius: 10 },
  upcomingTextCol: { flex: 1, gap: 4 },
  upcomingShowTitle: { fontSize: 15, fontWeight: '700' },
  upcomingEpLabel: { fontSize: 12 },
  upcomingCountdown: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  upcomingCheckBtn: {
    padding: 2,
  },
  upcomingCheckCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
  },
  zombieRow: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  zombiePoster: { width: 54, height: 80, borderRadius: 10, opacity: 0.6 },
  zombieTextCol: { flex: 1, gap: 3 },
  zombieShowTitle: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  zombieSubtitle: { fontSize: 12, fontStyle: 'italic' },
});
