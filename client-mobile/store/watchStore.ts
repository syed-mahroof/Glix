// client-mobile/store/watchStore.ts
import type { ProfileAppearance } from '../lib/profileAppearance';
import React from 'react';
import { finishedSeason } from '../lib/episodeMilestones';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '../lib/api';
import { createDebouncedStorage, markStorageHydrated } from '../lib/persistStorage';

// Named so `onRehydrateStorage` below can pass the exact same instance
// handed to `storage:` into markStorageHydrated() — see persistStorage.ts's
// bug-fix note. Deliberately NOT createDebouncedStorage<WatchStoreState>():
// an explicit type argument here pins S before persist() below can jointly
// infer it against `partialize`'s narrower return type, which broke that
// inference entirely (five TS2322 errors on partialize/migrate — confirmed
// by adding then removing just this type argument). Left uninstantiated,
// it infers PersistStorage<unknown>, which — per PersistStorage's own
// contravariant setItem parameter — is freely assignable to whatever
// PersistedState `partialize` ends up determining, exactly like the
// original inline `storage: createDebouncedStorage()` always relied on.
const watchStorage = createDebouncedStorage();

// Bug fix (2026-08-21, "season list shows 0 watched right after marking
// episodes"): fetchWatchlist has multiple un-awaited call sites (season
// screen's mount effect AND its post-toggle refetch, Shows Hub's focus
// effect, every mutation's own post-toggle refetch elsewhere) with no
// ordering guarantee between them. `/watchlist/?page_size=all` is the
// heaviest endpoint in the app, so it's also the one most likely to still be
// in flight when a second call to it starts — and whichever response lands
// LAST wins, even if it was the one that started FIRST and is now serving
// pre-toggle data over a post-toggle refetch that already resolved. A plain
// module-scope counter (matching discoverStore's AbortController-per-call
// pattern for the same class of race, just without needing axios cancellation
// since a stale watchlist response has no side effect worth aborting
// server-side) — each call stamps the counter, and only the response from
// the LATEST call is ever applied to state. An older response finishing
// after a newer one already landed is discarded rather than clobbering it.
let watchlistFetchSeq = 0;
const WATCHLIST_FOCUS_MAX_AGE_MS = 60_000;
let lastWatchlistRead: { version: number; at: number } | undefined;
let pendingWatchlistRead: { version: number; promise: Promise<void> } | undefined;

export function invalidateWatchlistReads(): void {
  watchlistFetchSeq += 1;
  lastWatchlistRead = undefined;
  pendingWatchlistRead = undefined;
}

let movieWatchlistFetchSeq = 0;
let historyFetchSeq = 0;
let watchMutationVersion = 0;
const pendingEpisodeIds = new Set<number>();
const pendingMovieIds = new Set<number>();
// The analytics fetches run in parallel and share one error and one flag: a
// new request only clears the error when nothing else is out, and the shared
// flag drops when the last one using it ends.
let analyticsRequests = 0;
let sharedFlagRequests = 0;
const beginOther = (): { analyticsError?: null } => (analyticsRequests++ === 0 ? { analyticsError: null } : {});
const endOther = (): Record<string, never> => { analyticsRequests -= 1; return {}; };
const beginAnalytics = () => { sharedFlagRequests += 1; return beginOther(); };
/** Returns whether the shared flag stays on. */
const endAnalytics = () => { analyticsRequests -= 1; return --sharedFlagRequests > 0; };
let concurrentMovieToggles = false;
let concurrentWatchMutations = false;
let needsWatchReconciliation = false;
let widgetWatchlistConfirmed = false;
let widgetSignedOut = false;
let yearReviewFetchSeq = 0;
import { extractErrorMessage } from '../lib/errors';
import { deviceTimeZone } from '../lib/dateFormat';
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { buildWidgetPayload } from '../lib/widgetPayload';
import { writeWidgetSnapshot } from '../lib/widgetStorage';
import { WatchlistWidget as AndroidWatchlistWidget } from '../widgets/android/WatchlistWidget';
import { UpcomingWidget as AndroidUpcomingWidget } from '../widgets/android/UpcomingWidget';
import { themed } from '../widgets/android/theme';
import { clearMovieWidget, followMovies } from '../lib/movieWidgetSync';

// iOS widgets (expo-widgets) push data via Widget.updateSnapshot() rather
// than shared file storage — this only resolves on iOS after a native
// build, so it's guarded the same defensive way as SharedPreferences above.
let IOSWidgets: { WatchlistWidget?: { updateSnapshot: (props: any) => void }; UpcomingWidget?: { updateSnapshot: (props: any) => void } } = {};
if (Platform.OS === 'ios') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    IOSWidgets.WatchlistWidget = require('../widgets/ios/WatchlistWidget').WatchlistWidget;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    IOSWidgets.UpcomingWidget = require('../widgets/ios/UpcomingWidget').UpcomingWidget;
  } catch (_e) {
    // widget extension target not built yet (Expo Go / dev-client before EAS build)
  }
}

export interface Episode {
  tmdb_id: number;
  /** Same lean-shape caveat as `overview` below: absent on episodes embedded
   *  in a WatchlistEntry — every one of those already arrives nested under
   *  its own show's `episodes` array, so the parent id would be pure
   *  repetition (confirmed unread by anything on that path). Present on
   *  episodes from the dedicated season/episode endpoints. */
  show?: number;
  season_number: number;
  episode_number: number;
  title: string;
  /** Absent on episodes embedded in a WatchlistEntry (GET /watchlist/) —
   *  the backend serves a lean episode shape there (see LEAN_EPISODE_FIELDS
   *  in serializers.py) since nothing reading `entry.show.episodes` needs a
   *  full paragraph of prose per episode, and a 400+ show library made that
   *  the single biggest contributor to the Shows Hub's response size.
   *  Always present on episodes from the dedicated season/episode
   *  endpoints (SeasonEpisodesView, EpisodeDetailView) that
   *  EpisodeRow.tsx / app/episode/[id].tsx actually render it from. */
  overview?: string;
  air_date: string | null;
  /** Exact UTC instant this episode airs, from TVmaze's per-episode
   *  `airstamp` (backend: CachedEpisode.air_datetime, core/airtime.py) —
   *  present even for streaming originals with no fixed weekly slot,
   *  unlike Show.airs_time/airs_timezone. Null until a background sync has
   *  matched it. Resolve with lib/dateFormat.ts's resolveAirInstant, which
   *  falls back to the show's slot, then to local midnight. */
  air_datetime?: string | null;
  runtime_minutes: number;
  /** Same lean-shape caveat as `overview` above. */
  still_path?: string | null;
  is_watched: boolean;
}

export interface Show {
  tmdb_id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date: string | null;
  status: 'RETURNING' | 'ENDED' | 'CANCELED' | 'IN_PRODUCTION';
  vote_average: number;
  total_seasons: number;
  total_episodes: number;
  /** ISO 639-1 code from TMDB (e.g. "en", "ko", "ja"). Blank for shows
   *  cached before this field existed, until their next TMDB refresh. */
  original_language: string;
  genres: string[];
  /** From TMDB's `next_episode_to_air` — populated even before that season's
   *  individual episodes are otherwise cached (a freshly-announced season
   *  with only a premiere date confirmed). Null once nothing is scheduled. */
  next_episode_air_date: string | null;
  /** Exact UTC instant for next_episode_air_date, from TVmaze's per-episode
   *  airstamp — same source/caveats as Episode.air_datetime. Null whenever
   *  TVmaze doesn't know this specific episode yet. */
  next_episode_air_datetime?: string | null;
  next_episode_season_number: number | null;
  next_episode_number: number | null;
  next_episode_name: string | null;
  /** The network's broadcast slot from TVmaze (backend: CachedShow /
   *  core/airtime.py) — `airs_time` is a wall clock ("21:30") that only
   *  means anything paired with `airs_timezone` (an IANA name). TMDB has
   *  no air-time data at all, which is why this comes from a second
   *  source. Both null/blank for shows with no fixed slot (most streaming
   *  originals) and for shows cached before this field existed, until
   *  their next background refresh. Resolve with lib/dateFormat.ts's
   *  formatLocalAirTime rather than reading `airs_time` directly — it is
   *  NOT in the device's timezone. */
  airs_time?: string | null;
  airs_timezone?: string | null;
  /** Which tier resolved airs_time/airs_timezone above (backend:
   *  CachedShow.air_time_source, core/airtime.py) — 'tvmaze_exact' when
   *  TVmaze published a real per-episode airstamp, 'tvmaze_slot' for its
   *  fixed weekly network slot, 'platform_estimate' for a well-known
   *  streaming-platform convention (e.g. "Netflix drops at midnight
   *  Pacific") used only when TVmaze had nothing at all, or '' for no
   *  known source. Absent (undefined) on shows cached before this field
   *  existed. A 'platform_estimate' source is what tells
   *  formatLocalAirTime to prefix its rendered time with "~" — see
   *  lib/upcoming.ts's UpcomingItem.airTimeSource. */
  air_time_source?: 'tvmaze_exact' | 'tvmaze_slot' | 'platform_estimate' | '' | null;
  episodes: Episode[];
  /** YouTube video id for the best available trailer/teaser, only present
   *  on the full ShowDetailView response (`GET /shows/{id}/`) — absent
   *  (undefined) on the lighter show shape embedded in watchlist entries. */
  trailer_key?: string | null;
}

/** Phase 75.7 — an in-progress rewatch round for this show. Null unless
 *  the user has an active round (see store's startShowRewatch);
 *  watched_episode_count/aired_episode_count are scoped to THIS round,
 *  not the original watch-through (watched_episode_count/
 *  aired_episode_count on WatchlistEntry itself). */
export interface ActiveRewatch {
  round_number: number;
  watched_episode_count: number;
  aired_episode_count: number;
}

/** GET /rewatch/shows/<tmdb_id>/'s shape — the per-episode detail
 *  show/[id].tsx needs to render rewatch-aware checkmarks, distinct from
 *  ActiveRewatch's list-view summary above (no per-episode ids there). */
export interface ShowRewatchDetail {
  round_number: number;
  watched_episode_ids: number[];
  aired_episode_count: number;
  completed: boolean;
}

/** The watchlist says a rewatch round is active but its per-episode detail
 *  hasn't loaded: a tick now would hit the original watch-through, so ask
 *  for the detail again and let the caller ignore this tap. */
export function rewatchDetailPending(showId: number): boolean {
  const { showRewatchDetail, watchlist, fetchShowRewatchDetail } = useWatchStore.getState();
  if (showRewatchDetail[showId] !== undefined) return false;
  const active = Object.values(watchlist).some((bucket) =>
    bucket.results.some((entry: WatchlistEntry) => entry.show.tmdb_id === showId && entry.active_rewatch));
  if (active) void fetchShowRewatchDetail(showId);
  return active;
}

export interface WatchlistEntry {
  id: number;
  show: Show;
  status: 'TO_WATCH' | 'UP_TO_DATE' | 'ARCHIVED';
  is_favorite: boolean;
  ignore_catchup: boolean;
  watched_episode_count: number;
  aired_episode_count: number;
  progress_percentage: number;
  /** ISO timestamp of the most recent episode watch for this show, or null
   *  if nothing watched yet. Drives recency-aware Shows Hub pill sorting. */
  last_watched_at: string | null;
  active_rewatch: ActiveRewatch | null;
  /** How many distinct seasons of this show have ANY cached episode data —
   *  see isShowComplete() below for why this matters (aired_episode_count
   *  only counts episodes actually fetched from TMDB, not every episode the
   *  show really has). */
  seasons_cached: number;
  /** The user's own stars, 0.5 to 5. Absent from an older server. */
  my_rating?: number | null;
  added_at: string;
  updated_at: string;
}

export interface WatchlistPage {
  count: number;
  total_pages: number;
  current_page: number;
  next: string | null;
  previous: string | null;
  results: WatchlistEntry[];
}

export interface WatchlistBuckets {
  to_watch: WatchlistPage;
  up_to_date: WatchlistPage;
  archived: WatchlistPage;
}

export interface HistoryEntry {
  id: string;
  episode: Episode;
  show_id: number;
  show_title: string;
  show_poster_path: string | null;
  watched_at: string;
}

export interface HistoryPage {
  count: number;
  total_pages: number;
  current_page: number;
  next: string | null;
  previous: string | null;
  results: HistoryEntry[];
}

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  profile_picture: string | null;
  is_private: boolean;
  share_taste?: boolean;
  appearance?: ProfileAppearance;
  total_time_watched: number;
  watched_days: number;
  watched_hours: number;
  watched_minutes: number;
  earned_badges: string[];
  follower_count: number;
  following_count: number;
  created_at: string;
}

export type Emotion = 'HAPPY' | 'SHOCKED' | 'SAD' | 'GOOD' | 'FUN';

interface ToggleResponse {
  episode_id: number;
  watched: boolean;
  total_time_watched: number;
  newly_earned_badges?: string[];
}

interface BulkToggleResponse {
  episode_ids: number[];
  /** Ids the server actually created/deleted a WatchState row for — a
   *  subset of episode_ids when some requested ids were unaired (see
   *  skipped_unaired_ids). */
  applied_episode_ids?: number[];
  /** Requested ids the server refused because the episode hasn't aired
   *  yet — the client's optimistic update marks all requested ids
   *  watched before this response arrives, so these need reconciling. */
  skipped_unaired_ids?: number[];
  watched: boolean;
  total_time_watched: number;
  newly_earned_badges?: string[];
}

interface MovieToggleResponse {
  movie_id: number;
  watched: boolean;
  total_time_watched: number;
  newly_earned_badges?: string[];
}

interface ShowRemoveResponse {
  show_id: number;
  watched_episode_ids: number[];
  was_favorite: boolean;
  was_status: 'TO_WATCH' | 'UP_TO_DATE' | 'ARCHIVED';
  was_ignore_catchup: boolean;
  total_time_watched: number;
}

interface MovieRemoveResponse {
  movie_id: number;
  was_watched: boolean;
  total_time_watched: number;
}

/** Everything ShowRemoveView deleted, server-authoritative — Undo replays
 *  this exactly (re-add, restore favorite/status/ignore_catchup, re-mark
 *  these exact episode ids) rather than trusting whatever the client had
 *  cached locally, same reasoning as CatchupCheckView. */
export interface RemovedShowSnapshot {
  showId: number;
  watchedEpisodeIds: number[];
  wasFavorite: boolean;
  wasStatus: 'TO_WATCH' | 'UP_TO_DATE' | 'ARCHIVED';
  wasIgnoreCatchup: boolean;
}

export interface RemovedMovieSnapshot {
  movieId: number;
  wasWatched: boolean;
}

/** Phase 67 — payload for the series-finished celebration. See
 *  WatchStoreState.completedShow. */
export interface CompletedShowInfo {
  season?: { number: number; count: number; minutes: number | null; backdrop: string | null };
  showId: number;
  title: string;
  posterPath: string | null;
}

export interface MovieEntry {
  tmdb_id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  runtime_minutes: number;
  genres_string: string;
  vote_average: number;
  /** ISO 639-1 code from TMDB (e.g. "en", "ko", "ja"). Blank for movies
   *  cached before this field existed, until their next TMDB refresh. */
  original_language: string;
  is_watched: boolean;
}

export interface MovieWatchlistItem {
  id: number;
  movie: MovieEntry;
  added_at: string;
  updated_at: string;
  /** When this movie was actually marked watched (null if never/not yet) —
   *  distinct from updated_at, which bumps on any change to the tracking
   *  row. Powers the Movies Hub's "Last Watched" pill sort. */
  watched_at: string | null;
  /** How many times this movie has been rewatched (Phase 75.7) — 0 unless
   *  the user has tapped "Watch again" at least once. Independent of
   *  watched_at/is_watched, which only ever reflect the original watch. */
  rewatch_count: number;
  /** The user's own stars, 0.5 to 5. Absent from an older server. */
  my_rating?: number | null;
  /** Latest theater visit: "IMAX 3D", "" when no format was logged, null
   *  when there was no visit. Absent from an older server. */
  theater_format?: string | null;
}

export interface MovieWatchlistBuckets {
  watch_next: MovieWatchlistItem[];
  watched: MovieWatchlistItem[];
}

const EMPTY_PAGE: WatchlistPage = {
  count: 0,
  total_pages: 1,
  current_page: 1,
  next: null,
  previous: null,
  results: [],
};

const EMPTY_HISTORY_PAGE: HistoryPage = {
  count: 0,
  total_pages: 1,
  current_page: 1,
  next: null,
  previous: null,
  results: [],
};

// ─── Analytics types ────────────────────────────────────────────────────────

export interface WatchTimeSummary {
  total_minutes: number;
  total_hours: number;
  total_days: number;
  avg_minutes_per_day: number;
  avg_minutes_per_week: number;
  avg_minutes_per_month: number;
}

export interface AnalyticsDashboard {
  series_minutes_watched?: number;
  series_hours_watched?: number;
  series_daily_pace?: number;
  total_episodes_watched: number;
  total_shows_tracked: number;
  total_minutes_watched: number;
  total_hours_watched: number;
  total_days_watched: number;
  current_streak: number;
  longest_streak: number;
  total_streak_days: number;
  badges_earned: number;
  shows_completed: number;
  shows_archived: number;
  watch_time: WatchTimeSummary;
}

export interface PeriodStat {
  period: string;
  label: string;
  episodes_watched: number;
  minutes_watched: number;
}

export interface TopShow {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  episodes_watched: number;
}

export interface AnalyticsStatistics {
  watch_time: WatchTimeSummary;
  daily: PeriodStat[];
  weekly: PeriodStat[];
  monthly: PeriodStat[];
  yearly: PeriodStat[];
  top_shows: TopShow[];
  most_watched_day: string | null;
}

export interface GenreStat {
  genre: string;
  episodes_watched: number;
  shows_watched: number;
  percentage: number;
}

export interface HeatmapDay {
  date: string;
  episodes_watched: number;
  minutes_watched: number;
  intensity: number;
}

/** One year's rollup from GET /analytics/heatmap/?range=all — `days` is
 *  sparse (only days with activity), not a dense 365-entry fill like
 *  `heatmap` above. See core/analytics_views.py::_heatmap_all_time_for_user. */
export interface HeatmapYear {
  year: number;
  episodes_watched: number;
  minutes_watched: number;
  days_active: number;
  max_episodes_in_a_day: number;
  days: HeatmapDay[];
}

export interface StreakData {
  current_streak: number;
  longest_streak: number;
  total_streak_days: number;
  last_watch_date: string | null;
  recent_activity: HeatmapDay[];
}

export interface YearReview {
  year: number;
  hours_watched: number;
  episodes_watched: number;
  shows_finished: number;
  most_watched_show: TopShow | null;
  favorite_genre: string | null;
  favorite_actor: string | null;
  longest_streak: number;
  biggest_month: string | null;
  biggest_week: string | null;
  top_shows: TopShow[];
  top_genres: { genre: string; count: number }[];
  timezone?: string;
  is_year_to_date?: boolean;
  available_years?: number[];
  minutes_watched?: number;
  series_hours?: number;
  movie_hours?: number;
  movies_watched?: number;
  first_watch_episodes?: number;
  first_watch_movies?: number;
  episode_rewatches?: number;
  movie_rewatches?: number;
  unique_shows?: number;
  unique_movies?: number;
  active_days?: number;
  minutes_per_active_day?: number;
  unknown_runtime_watches?: number;
  busiest_day?: { date: string; watches: number } | null;
  favorite_weekday?: string | null;
  rated_titles?: number;
  average_rating?: number | null;
  top_movies?: YearReviewTitle[];
  watched_shows?: YearReviewTitle[];
  watched_movies?: YearReviewTitle[];
  months?: YearReviewMonth[];
  /** Watches per local hour of day, 0–23. */
  hour_counts?: number[];
  accent_color?: string | null;
}

export interface YearReviewTitle extends TopShow {
  media_type: 'tv' | 'movie';
  backdrop_path?: string | null;
  minutes_watched: number;
  watches: number;
  rewatches: number;
  first_watched: string;
  last_watched: string;
  rating: number | null;
}

export interface YearReviewMonth {
  month: number;
  label: string;
  series_minutes: number;
  movie_minutes: number;
  episodes: number;
  movies: number;
  rewatches: number;
  top_show: { tmdb_id: number; title: string } | null;
  top_movie: { tmdb_id: number; title: string } | null;
}

export interface MonthlySummaryItem {
  month: string;
  label: string;
  hours_watched: number;
  episodes_watched: number;
  shows_finished: number;
  top_genre: string | null;
  top_show: TopShow | null;
}

export interface AchievementItem {
  slug: string;
  label: string;
  description: string;
  icon: string;
  category: string;
  earned: boolean;
  progress: number;
  progress_label: string;
}

export interface CompletionData {
  episode_completion_pct: number;
  season_completion_pct: number;
  show_completion_pct: number;
  movie_completion_pct: number;
  movies_watched: number;
  movies_tracked: number;
  episodes_watched: number;
  episodes_aired: number;
  shows_completed: number;
  shows_total: number;
}

export interface LongestMovie {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  runtime_minutes: number;
}

export interface DecadeStat {
  decade: string;
  count: number;
}

export interface RecentMovie {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  watched_at: string;
}

/** GET /analytics/movies/ — the Movies-segment counterpart to the
 *  TV-only `dashboard`/`genres`/`completion` above (Phase 74/Group H).
 *  Kept as its own slice, not merged into the existing fields, since the
 *  whole point of this addition was "existing TV numbers must not
 *  change." */
export interface LanguageStat {
  /** ISO 639-1 code (e.g. "en", "ko", "hi"), or "unknown" for a movie
   *  cached before original_language existed / not yet re-synced —
   *  see MovieCache.original_language's own comment. Map to a display
   *  name client-side the same way the language filter already does. */
  language: string;
  count: number;
  percentage: number;
}

export interface MonthStat {
  /** 1-12, current year only. */
  month: number;
  count: number;
}

export interface RatingBucket {
  /** Half-star step, 0.5-5.0. */
  rating: number;
  count: number;
}

export interface MovieAnalytics {
  movies_watched: number;
  movies_tracked: number;
  completion_pct: number;
  total_runtime_minutes: number;
  rewatch_count?: number;
  rewatch_minutes?: number;
  average_runtime_minutes: number;
  watched_this_year: number;
  longest_movie: LongestMovie | null;
  /** Shortest tracked movie with a known (non-zero) runtime — null if
   *  nothing watched has a synced runtime yet. */
  shortest_movie: LongestMovie | null;
  top_genres: { genre: string; count: number; percentage: number }[];
  by_decade: DecadeStat[];
  recent_movies: RecentMovie[];
  /** Every movie watched this calendar year, most-recent-first (capped at
   *  60 server-side) — a "Watched in {year}" browse list, not just the
   *  5-item recent_movies teaser above. */
  this_year_movies: RecentMovie[];
  by_language: LanguageStat[];
  /** Always 12 entries (months 1-12, current year), zero-filled — no
   *  client-side gap-filling needed for a Jan-Dec strip. */
  by_month: MonthStat[];
  /** The user's own half-star rating average (MovieReview, optional,
   *  gated on watched) — null when nothing's been rated yet, distinct
   *  from a 0.0 which would read as "rated everything one star". */
  average_rating: number | null;
  rated_count: number;
  /** Always 10 entries (0.5 through 5.0 in half-star steps), zero-filled. */
  rating_distribution: RatingBucket[];
}

interface AnalyticsSlice {
  dashboard: AnalyticsDashboard | null;
  statistics: AnalyticsStatistics | null;
  genres: GenreStat[];
  heatmap: HeatmapDay[];
  heatmapAll: HeatmapYear[];
  isLoadingHeatmapAll: boolean;
  movieAnalytics: MovieAnalytics | null;
  isLoadingMovieAnalytics: boolean;
  streak: StreakData | null;
  yearReview: YearReview | null;
  isLoadingYearReview: boolean;
  yearReviewError: string | null;
  monthlyRecap: MonthlySummaryItem[];
  achievements: AchievementItem[];
  completion: CompletionData | null;
  isLoadingAnalytics: boolean;
  analyticsError: string | null;
  unlockedBadges: string[];
}

// ─── Store interface ─────────────────────────────────────────────────────────

interface WatchStoreState extends AnalyticsSlice {
  watchlist: WatchlistBuckets;
  movieWatchlist: MovieWatchlistBuckets;
  history: HistoryPage;
  profile: UserProfile | null;
  isLoadingWatchlist: boolean;
  /** When the saved watch list was last read from the server (ms), and whether
   *  the newest try failed: the calendar says how old its dates are. */
  watchlistSyncedAt: number | null;
  watchlistReadFailed: boolean;
  isLoadingMovies: boolean;
  isLoadingHistory: boolean;
  isLoadingProfile: boolean;
  isResyncingStats: boolean;
  /** Timestamp of the most recent watch-affecting mutation (bumped inside
   *  fetchProfile — see its own comment). Screens with an expensive
   *  focus-triggered refetch (analytics.tsx, profile.tsx) compare this
   *  against what they last saw to skip a redundant refetch when nothing
   *  has actually changed, without needing a signal threaded through every
   *  individual toggle/bulk-toggle/rewatch action. */
  analyticsDirtyAt: number;
  error: string | null;

  /** Original-language filter (ISO 639-1 code, e.g. "ko"), shared across
   *  Profile > My Shows and My Movies. Null means "All languages". Filtering
   *  happens client-side against the already-fetched watchlist/movie cache —
   *  no new API request. Persisted so the choice sticks across restarts. */
  selectedLanguage: string | null;
  setLanguageFilter: (language: string | null) => void;

  fetchWatchlist: (options?: { reuseRecent?: boolean }) => Promise<void>;
  fetchHistory: (page?: number) => Promise<void>;
  fetchNextHistoryPage: () => Promise<void>;
  fetchProfile: () => Promise<void>;
  updateProfilePicture: (url: string) => Promise<boolean>;
  /** Returns null on success, or a human-readable error (already-taken,
   *  invalid characters, etc.) — the edit sheet shows this inline rather
   *  than a generic Snackbar, so the caller needs the specific message,
   *  not just a boolean. */
  updateUsername: (next: string) => Promise<string | null>;
  /** "Ghost mode" — excludes this user from search, activity feeds, and
   *  everyone else's view of their profile (core/social_views.py). */
  updateIsPrivate: (isPrivate: boolean) => Promise<boolean>;
  /** Recomputes total_time_watched (+ returns verified shows/movies counts)
   *  from source-of-truth rows on the backend, replacing whatever drift the
   *  incremental F()-expression counter accumulated. See Profile Hub's
   *  stats card — a tap-to-sync action, not a passive refetch. */
  resyncStats: () => Promise<boolean>;
  toggleWatchState: (episodeId: number) => Promise<void>;
  /** Resolves false when the request failed (the store has already rolled
   *  back), so screens with their own episode copy can roll back too. */
  bulkToggleWatchState: (episodeIds: number[], watched: boolean) => Promise<boolean>;
  setCatchupPreference: (showId: number, ignoreCatchup: boolean) => Promise<void>;
  clearError: () => void;
  /** Keeps the stars on My Shows / My Movies in step with a review just saved
   *  or deleted (null), without fetching the whole library again. */
  setMyRating: (kind: 'show' | 'movie', tmdbId: number, rating: number | null) => void;

  // Show actions
  addShowToWatchlist: (showId: number) => Promise<boolean>;
  /** Full delete (product decision, Phase F) — removes the Watchlist row
   *  AND every WatchState for the show's episodes, server-side. Returns a
   *  snapshot for Undo, or null if the request failed (state already
   *  rolled back). */
  removeShowFromWatchlist: (showId: number) => Promise<RemovedShowSnapshot | null>;
  undoRemoveShow: (snapshot: RemovedShowSnapshot) => Promise<void>;

  // Rewatch (Phase 75.7) — a parallel system to WatchState, never touches
  // it. showRewatchDetail is keyed by show tmdb_id and holds the one show's
  // full per-episode ticked state (show/[id].tsx's own concern); the
  // lighter `active_rewatch` summary on WatchlistEntry (round_number +
  // counts, no per-episode list) is what list views read instead.
  showRewatchDetail: Record<number, ShowRewatchDetail | null>;
  fetchShowRewatchDetail: (showId: number) => Promise<void>;
  /** Returns null on success, or a human-readable error — e.g. "watch
   *  every aired episode first." Shown inline by the caller rather than a
   *  generic Snackbar, same convention as updateUsername. */
  startShowRewatch: (showId: number) => Promise<string | null>;
  cancelShowRewatch: (showId: number) => Promise<boolean>;
  toggleRewatchEpisode: (episodeId: number, showId: number) => Promise<boolean>;

  // Movie actions
  fetchMovieWatchlist: () => Promise<void>;
  toggleMovieWatchState: (movieId: number) => Promise<boolean>;
  addMovieToWatchlist: (movieId: number) => Promise<boolean>;
  removeMovieFromWatchlist: (movieId: number) => Promise<RemovedMovieSnapshot | null>;
  undoRemoveMovie: (snapshot: RemovedMovieSnapshot) => Promise<void>;
  addMovieRewatch: (movieId: number) => Promise<boolean>;
  removeMovieRewatch: (movieId: number) => Promise<boolean>;

  // Analytics methods
  fetchDashboard: () => Promise<void>;
  fetchStatistics: () => Promise<void>;
  fetchAchievements: () => Promise<void>;
  fetchYearReview: (year?: number) => Promise<void>;
  fetchMonthlyRecap: (year?: number) => Promise<void>;
  fetchHeatmap: () => Promise<void>;
  /** Full watch history, sparse + year-grouped (?range=all) — deliberately
   *  NOT part of the useFocusEffect batch every other analytics fetch
   *  lives in; lazily fetched only when the user taps "Full history" on
   *  the Watch Activity card (Phase 74/Group G). */
  fetchHeatmapAll: () => Promise<void>;
  /** Lazy, like fetchHeatmapAll — NOT part of the useFocusEffect batch in
   *  analytics.tsx (already 6 unconditional fetches on a 4-thread Render
   *  box); fires only when the user switches to the Movies segment. */
  fetchMovieAnalytics: () => Promise<void>;
  fetchStreak: () => Promise<void>;
  fetchGenres: () => Promise<void>;
  fetchCompletion: () => Promise<void>;
  popUnlockedBadge: () => void;
  syncWidgetData: () => Promise<void>;
  clearWidgetData: () => Promise<void>;

  /** Phase 67: set exactly when a toggle/bulk-toggle action detects a real
   *  incomplete→complete transition for an Ended show (see toggleWatchState/
   *  bulkToggleWatchState) — never derived from a render/refetch, so it
   *  can't retroactively fire for a show that was already 100% watched
   *  before this feature shipped, and can't refire just from reopening the
   *  show's screen. Single value, not a queue like unlockedBadges — a show
   *  can only make this transition once, and the two current bulk call
   *  sites (Catch-Up cascade, Mark Season Watched) are both single-show. */
  completedShow: CompletedShowInfo | null;
  clearCompletedShow: () => void;
}

// Exported for useCatchupCascade.ts, which needs to re-check whether ids the
// server returned are still actually unwatched by the time its response
// lands — see that hook's staleCheckedIds guard for why.
export function findEntryAndEpisode(
  buckets: WatchlistBuckets,
  episodeId: number
): { bucketKey: keyof WatchlistBuckets; entryIndex: number; episodeIndex: number } | null {
  const bucketKeys: (keyof WatchlistBuckets)[] = ['to_watch', 'up_to_date', 'archived'];
  for (const bucketKey of bucketKeys) {
    const entries = buckets[bucketKey].results;
    for (let entryIndex = 0; entryIndex < entries.length; entryIndex += 1) {
      const episodeIndex = entries[entryIndex].show.episodes.findIndex(
        (ep) => ep.tmdb_id === episodeId
      );
      if (episodeIndex !== -1) {
        return { bucketKey, entryIndex, episodeIndex };
      }
    }
  }
  return null;
}

/** Whether a show's tracked-episode coverage is complete enough to trust an
 *  "aired vs watched" comparison at all. aired_episode_count only counts
 *  CachedEpisode rows this app has actually fetched from TMDB — ShowAddView
 *  eager-caches season 1 alone — so a show can read as "watched >= aired"
 *  purely because later seasons were never fetched, not because it's
 *  actually finished. seasons_cached (backend: WatchlistView / core.dates)
 *  is how many distinct seasons have any cached episode at all. */
export function isShowFullyCovered(entry: WatchlistEntry): boolean {
  return entry.show.total_seasons > 0 && entry.seasons_cached >= entry.show.total_seasons;
}

/** Single source of truth for "is this show actually finished" — replaces
 *  the two copy-pasted completion checks (toggleWatchState/
 *  bulkToggleWatchState) that used to drift independently. Bug fix
 *  (2026-08-21, "series complete + confetti while seasons 5-7 remain"): both
 *  now route through this, gated on isShowFullyCovered so a show with
 *  uncached later seasons never reads as complete just because everything
 *  CACHED so far is watched. CANCELED is treated the same as ENDED — a
 *  cancelled show is exactly as "nothing more is coming" as a finished
 *  one, and the old check silently never fired for it. */
export function isShowComplete(entry: WatchlistEntry): boolean {
  return (
    (entry.show.status === 'ENDED' || entry.show.status === 'CANCELED') &&
    entry.aired_episode_count > 0 &&
    entry.watched_episode_count >= entry.aired_episode_count &&
    isShowFullyCovered(entry)
  );
}

export function reconcileWatchlistBuckets(buckets: WatchlistBuckets): WatchlistBuckets {
  const results: Record<'to_watch' | 'up_to_date', WatchlistEntry[]> = { to_watch: [], up_to_date: [] };
  const changed = { to_watch: false, up_to_date: false };
  for (const key of ['to_watch', 'up_to_date'] as const) {
    for (const entry of buckets[key].results) {
      const caughtUp = entry.aired_episode_count > 0 && entry.watched_episode_count >= entry.aired_episode_count && isShowFullyCovered(entry);
      const destination = caughtUp ? 'up_to_date' : 'to_watch';
      const status = caughtUp ? 'UP_TO_DATE' : 'TO_WATCH';
      const updated: WatchlistEntry = entry.status === status ? entry : { ...entry, status };
      results[destination].push(updated);
      if (destination !== key || updated !== entry) { changed[key] = true; changed[destination] = true; }
    }
  }
  return {
    ...buckets,
    to_watch: changed.to_watch ? { ...buckets.to_watch, results: results.to_watch, count: results.to_watch.length } : buckets.to_watch,
    up_to_date: changed.up_to_date ? { ...buckets.up_to_date, results: results.up_to_date, count: results.up_to_date.length } : buckets.up_to_date,
  };
}

function rollbackEpisodes(state: WatchStoreState, previous: WatchlistBuckets, previousHistory: HistoryPage, ids: Set<number>, mutationTime: string) {
  const originals = new Map<number, Episode>();
  const originalRecency = new Map<number, string | null>();
  for (const bucket of [previous.to_watch, previous.up_to_date, previous.archived]) for (const entry of bucket.results) {
    for (const episode of entry.show.episodes) if (ids.has(episode.tmdb_id)) {
      originals.set(episode.tmdb_id, episode);
      originalRecency.set(entry.show.tmdb_id, entry.last_watched_at);
    }
  }
  const currentHistory = state.history.results.filter((row) => !ids.has(row.episode.tmdb_id));
  const restoredHistory = previousHistory.results.filter((row) => ids.has(row.episode.tmdb_id));
  const history: HistoryEntry[] = [];
  let currentIndex = 0;
  let restoredIndex = 0;
  // Both source pages already have descending timestamps; merge in O(n).
  while (currentIndex < currentHistory.length || restoredIndex < restoredHistory.length) {
    const current = currentHistory[currentIndex];
    const restored = restoredHistory[restoredIndex];
    if (!restored || (current && Date.parse(current.watched_at) >= Date.parse(restored.watched_at))) {
      history.push(current); currentIndex += 1;
    } else { history.push(restored); restoredIndex += 1; }
  }
  const latestWatchByShow = new Map<number, string>();
  const historyEpisodeIds = new Set<number>();
  for (const row of history) {
    historyEpisodeIds.add(row.episode.tmdb_id);
    if (!latestWatchByShow.has(row.show_id)) latestWatchByShow.set(row.show_id, row.watched_at);
  }
  for (const row of previousHistory.results) {
    if (row.id.startsWith('optimistic-') && row.watched_at === originalRecency.get(row.show_id) && !historyEpisodeIds.has(row.episode.tmdb_id)) originalRecency.set(row.show_id, null);
  }
  let runtimeDelta = 0;
  let watchedDelta = 0;
  const watchlist = { ...state.watchlist };
  for (const key of Object.keys(watchlist) as (keyof WatchlistBuckets)[]) {
    const results = watchlist[key].results.map((entry) => {
      if (!originalRecency.has(entry.show.tmdb_id)) return entry;
      let delta = 0;
      let changed = false;
      const episodes = entry.show.episodes.map((episode) => {
        const original = originals.get(episode.tmdb_id);
        if (!original || original.is_watched === episode.is_watched) return episode;
        changed = true;
        const direction = original.is_watched ? 1 : -1;
        delta += direction;
        runtimeDelta += direction * episode.runtime_minutes;
        return { ...episode, is_watched: original.is_watched };
      });
      if (!changed) return entry;
      watchedDelta += delta;
      const watchedCount = Math.max(0, entry.watched_episode_count + delta);
      return { ...entry, last_watched_at: entry.last_watched_at === mutationTime ? latestWatchByShow.get(entry.show.tmdb_id) ?? originalRecency.get(entry.show.tmdb_id) ?? null : entry.last_watched_at, show: { ...entry.show, episodes }, watched_episode_count: watchedCount, progress_percentage: entry.aired_episode_count > 0 ? Math.min(100, Math.round(watchedCount / entry.aired_episode_count * 1000) / 10) : 0 };
    });
    watchlist[key] = { ...watchlist[key], results };
  }
  return {
    watchlist: reconcileWatchlistBuckets(watchlist),
    history: { ...state.history, count: Math.max(0, state.history.count + watchedDelta), results: history },
    profile: state.profile ? { ...state.profile, total_time_watched: Math.max(0, state.profile.total_time_watched + runtimeDelta) } : null,
    completedShow: null,
  };
}

/** The ids not marked watched in the local watchlist (unknown ids count as
 *  unwatched). One pass over the watchlist instead of one full scan per id
 *  (a long catch-up list against a big library was O(ids × every cached
 *  episode)). Same first-match rule as findEntryAndEpisode: bucket order,
 *  then entry order. */
export function filterUnwatchedEpisodeIds(buckets: WatchlistBuckets, ids: number[]): number[] {
  const watched = new Map<number, boolean>();
  for (const bucketKey of ['to_watch', 'up_to_date', 'archived'] as const) {
    for (const entry of buckets[bucketKey].results) {
      for (const ep of entry.show.episodes) {
        if (!watched.has(ep.tmdb_id)) watched.set(ep.tmdb_id, ep.is_watched);
      }
    }
  }
  return ids.filter((id) => !watched.get(id));
}

export const useWatchStore = create<WatchStoreState>()(
  persist(
    (set, get) => ({
      watchlist: { to_watch: EMPTY_PAGE, up_to_date: EMPTY_PAGE, archived: EMPTY_PAGE },
      movieWatchlist: { watch_next: [], watched: [] },
      showRewatchDetail: {},
      history: EMPTY_HISTORY_PAGE,
  profile: null,
  isLoadingWatchlist: false,
  watchlistSyncedAt: null,
  watchlistReadFailed: false,
  isLoadingMovies: false,
  isLoadingHistory: false,
  isLoadingProfile: false,
  isResyncingStats: false,
  analyticsDirtyAt: Date.now(),
  error: null,

  selectedLanguage: null,
  setLanguageFilter: (language) => set({ selectedLanguage: language }),

  // ── Analytics state ──────────────────────────────────────────────────
  dashboard: null,
  statistics: null,
  genres: [],
  heatmap: [],
  heatmapAll: [],
  isLoadingHeatmapAll: false,
  movieAnalytics: null,
  isLoadingMovieAnalytics: false,
  streak: null,
  yearReview: null,
  isLoadingYearReview: false,
  yearReviewError: null,
  monthlyRecap: [],
  achievements: [],
  completion: null,
  isLoadingAnalytics: false,
  analyticsError: null,
  unlockedBadges: [],
  completedShow: null,

  popUnlockedBadge: () => set((state) => ({ unlockedBadges: state.unlockedBadges.slice(1) })),
  clearCompletedShow: () => set({ completedShow: null }),

  fetchWatchlist: async ({ reuseRecent } = {}) => {
    const mutationVersion = watchMutationVersion;
    if (reuseRecent && !pendingEpisodeIds.size) {
      if (pendingWatchlistRead?.version === mutationVersion) return pendingWatchlistRead.promise;
      if (lastWatchlistRead?.version === mutationVersion &&
          Date.now() - lastWatchlistRead.at < WATCHLIST_FOCUS_MAX_AGE_MS) return;
    }

    const seq = ++watchlistFetchSeq;
    const promise = (async () => {
      set({ isLoadingWatchlist: true, error: null });
      try {
        // The app derives totals, Upcoming and widgets from the full buckets.
        const response = await api.get<WatchlistBuckets>('/watchlist/?page_size=all');
        if (seq !== watchlistFetchSeq) return;
        if (mutationVersion !== watchMutationVersion || pendingEpisodeIds.size) {
          set({ isLoadingWatchlist: false });
          return;
        }
        const watchlist = reconcileWatchlistBuckets(response.data);
        lastWatchlistRead = { version: mutationVersion, at: Date.now() };
        set({ watchlist, isLoadingWatchlist: false, watchlistSyncedAt: Date.now(), watchlistReadFailed: false });
        widgetWatchlistConfirmed = true;
        widgetSignedOut = false;
        get().syncWidgetData();
      } catch (error) {
        if (seq !== watchlistFetchSeq) return;
        lastWatchlistRead = undefined;
        set({ error: extractErrorMessage(error), isLoadingWatchlist: false, watchlistReadFailed: true });
      }
    })().finally(() => {
      if (seq === watchlistFetchSeq) pendingWatchlistRead = undefined;
    });
    pendingWatchlistRead = { version: mutationVersion, promise };
    return promise;
  },

  fetchHistory: async (page = 1) => {
    const seq = ++historyFetchSeq;
    const mutationVersion = watchMutationVersion;
    set({ isLoadingHistory: true, error: null });
    try {
      const response = await api.get<HistoryPage>(`/watch-history/?page=${page}`);
      if (seq !== historyFetchSeq) return;
      if (mutationVersion !== watchMutationVersion || pendingEpisodeIds.size) { set({ isLoadingHistory: false }); return; }
      set((state) => ({
        history: page === 1 
          ? response.data 
          : {
              ...response.data,
              // A watch added since page 1 shifts the pages by one; skip repeats.
              results: [
                ...state.history.results,
                ...response.data.results.filter((r) => !state.history.results.some((h) => h.id === r.id)),
              ]
            },
        isLoadingHistory: false
      }));
    } catch (error) {
      if (seq !== historyFetchSeq) return;
      set({ error: extractErrorMessage(error), isLoadingHistory: false });
    }
  },

  fetchNextHistoryPage: async () => {
    const { history, isLoadingHistory } = get();
    if (isLoadingHistory || history.current_page >= history.total_pages) return;
    await get().fetchHistory(history.current_page + 1);
  },

  fetchProfile: async () => {
    // Phase 75.8: every watch-affecting mutation in this store (episode/
    // movie/rewatch toggles, bulk toggles) already calls fetchProfile() to
    // refresh total_time_watched — bumping this timestamp here, in the one
    // place all of them funnel through, is what lets analytics.tsx's/
    // profile.tsx's own focus-refetch guards tell "something changed since
    // I last fetched" apart from "nothing changed, skip the refetch" without
    // threading a new signal through every individual call site.
    set({ analyticsDirtyAt: Date.now() });
    set({ isLoadingProfile: true, error: null });
    try {
      const response = await api.get<UserProfile>('/profile/');
      set({ profile: response.data, isLoadingProfile: false });
    } catch (error) {
      set({ error: extractErrorMessage(error), isLoadingProfile: false });
    }
  },

  updateProfilePicture: async (url: string) => {
    const previousProfile = get().profile;
    // Optimistic — the avatar picker's own selection state closes immediately.
    set((state) => ({
      profile: state.profile ? { ...state.profile, profile_picture: url } : state.profile,
    }));
    try {
      const response = await api.patch<UserProfile>('/profile/', { profile_picture: url });
      set({ profile: response.data });
      return true;
    } catch (error) {
      set({ profile: previousProfile, error: extractErrorMessage(error) });
      return false;
    }
  },

  updateUsername: async (next: string) => {
    const previousProfile = get().profile;
    const trimmed = next.trim();
    if (!trimmed) return 'Username cannot be blank.';
    if (trimmed === previousProfile?.username) return null;
    // Optimistic — same pattern as updateProfilePicture. Not swallowed into
    // state.error on failure (unlike most other actions here) because the
    // edit sheet needs the exact validation message inline, not a Snackbar.
    set((state) => ({
      profile: state.profile ? { ...state.profile, username: trimmed } : state.profile,
    }));
    try {
      const response = await api.patch<UserProfile>('/profile/', { username: trimmed });
      set({ profile: response.data });
      return null;
    } catch (error) {
      set({ profile: previousProfile });
      return extractErrorMessage(error);
    }
  },

  updateIsPrivate: async (isPrivate: boolean) => {
    const previousProfile = get().profile;
    set((state) => ({
      profile: state.profile ? { ...state.profile, is_private: isPrivate } : state.profile,
    }));
    try {
      const response = await api.patch<UserProfile>('/profile/', { is_private: isPrivate });
      set({ profile: response.data });
      return true;
    } catch (error) {
      set({ profile: previousProfile, error: extractErrorMessage(error) });
      return false;
    }
  },

  resyncStats: async () => {
    set({ isResyncingStats: true, error: null });
    try {
      const response = await api.post<{
        total_time_watched: number;
        shows_count: number;
        movies_count: number;
      }>('/profile/resync-stats/');
      set((state) => ({
        profile: state.profile
          ? { ...state.profile, total_time_watched: response.data.total_time_watched }
          : state.profile,
        isResyncingStats: false,
      }));
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error), isResyncingStats: false });
      return false;
    }
  },

  toggleWatchState: async (episodeId: number) => {
    if (pendingEpisodeIds.has(episodeId)) return;
    const location = findEntryAndEpisode(get().watchlist, episodeId);
    if (!location) {
      set({ error: `Episode ${episodeId} not found in current watchlist state.` });
      return;
    }

    const { bucketKey, entryIndex, episodeIndex } = location;
    const previousWatchlist = get().watchlist;
    const previousHistory = get().history;
    const entrySnapshot = previousWatchlist[bucketKey].results[entryIndex];
    const episode = entrySnapshot.show.episodes[episodeIndex];
    const optimisticWatched = !episode.is_watched;
    const runtimeDelta = optimisticWatched ? episode.runtime_minutes : -episode.runtime_minutes;
    const watchedAtIso = new Date().toISOString();
    concurrentWatchMutations ||= pendingEpisodeIds.size > 0;
    pendingEpisodeIds.add(episodeId);
    watchMutationVersion += 1;

    let completionCandidate: CompletedShowInfo | null = null;
    set((state) => {
      // Only the touched bucket gets a new array/object reference — the
      // other two used to be shallow-copied unconditionally on every
      // single toggle even though nothing in them changed. That gave
      // every component subscribing to `watchlist` (and, without
      // ShowRow/ShowPosterCard's own memo — see those files — every row
      // in every bucket) a reason to re-render on a toggle that had
      // nothing to do with them, which is exactly what a checkmark tap
      // "dragging" the rest of the list along with it looks like.
      const nextWatchlist: WatchlistBuckets = {
        ...state.watchlist,
        [bucketKey]: {
          ...state.watchlist[bucketKey],
          results: [...state.watchlist[bucketKey].results],
        },
      };
      const results = nextWatchlist[bucketKey].results;
      const entry = { ...results[entryIndex] };
      const episodes = [...entry.show.episodes];
      episodes[episodeIndex] = { ...episodes[episodeIndex], is_watched: optimisticWatched };
      entry.show = { ...entry.show, episodes };
      entry.watched_episode_count = entry.watched_episode_count + (optimisticWatched ? 1 : -1);
      // Recency drives the Shows Hub bucketing (WATCH NEXT vs HAVEN'T WATCHED
      // FOR A WHILE). A just-watched episode means "watched now", so the show
      // belongs in WATCH NEXT immediately. Without this the count bumped but
      // last_watched_at stayed null, and marking the first episode of a
      // back-catalog show (next episode aired >14d ago, so not a "fresh drop")
      // jumped it straight to HAVEN'T WATCHED FOR A WHILE — and, on the Shows
      // Hub, stuck there until a full fetchWatchlist(). The server recomputes
      // the authoritative value on the next fetch; un-watching leaves it
      // untouched (the true prior timestamp isn't known client-side).
      if (optimisticWatched) entry.last_watched_at = watchedAtIso;
      entry.progress_percentage =
        entry.aired_episode_count > 0
          ? Math.round((entry.watched_episode_count / entry.aired_episode_count) * 1000) / 10
          : 0;

      // Phase 67: series-finished celebration. Fires only on the specific
      // mutation that crosses incomplete -> complete — computed from this
      // action's own before (entrySnapshot)/after (entry) counts via the
      // shared isShowComplete() predicate, never from a render or refetch,
      // so it can't retroactively fire for a show that was already 100%
      // watched before this shipped, and can't refire just from reopening
      // the show. Only the marking direction can cross this threshold.
      // isShowComplete's coverage gate (seasons_cached vs total_seasons)
      // doesn't change within this local mutation, so `entry`'s own value
      // applies to both the before/after checks below.
      const wasComplete = isShowComplete({
        ...entry,
        watched_episode_count: entrySnapshot.watched_episode_count,
        aired_episode_count: entrySnapshot.aired_episode_count,
      });
      completionCandidate =
        optimisticWatched && !wasComplete && isShowComplete(entry)
          ? { showId: entry.show.tmdb_id, title: entry.show.title, posterPath: entry.show.poster_path }
          : null;

      results[entryIndex] = entry;
      nextWatchlist[bucketKey] = { ...nextWatchlist[bucketKey], results };

      // Phase 56: the Watch History tab previously only ever refreshed on
      // mount / pull-to-refresh — marking (or unmarking) an episode watched
      // anywhere else in the app (Shows Hub row, episode screen, season
      // screen) left it stale until the user manually pulled to refresh.
      // Same optimistic-first convention as the watchlist update above.
      const history = optimisticWatched
        ? {
            ...state.history,
            count: state.history.count + 1,
            results: [
              {
                id: `optimistic-${episode.tmdb_id}`,
                episode: episodes[episodeIndex],
                show_id: entry.show.tmdb_id,
                show_title: entry.show.title,
                show_poster_path: entry.show.poster_path,
                watched_at: watchedAtIso,
              },
              ...state.history.results,
            ],
          }
        : {
            ...state.history,
            count: Math.max(0, state.history.count - 1),
            results: state.history.results.filter((h) => h.episode.tmdb_id !== episodeId),
          };

      return {
        watchlist: reconcileWatchlistBuckets(nextWatchlist),
        analyticsDirtyAt: Math.max(Date.now(), state.analyticsDirtyAt + 1),
        history,
        profile: state.profile
          ? {
              ...state.profile,
              total_time_watched: Math.max(0, state.profile.total_time_watched + runtimeDelta),
            }
          : state.profile,
      };
    });

    try {
      const response = await api.post<ToggleResponse>('/watch-state/toggle/', {
        episode_id: episodeId,
      });
      if (response.data.watched !== optimisticWatched) {
        needsWatchReconciliation = true;
        set((state) => rollbackEpisodes(state, previousWatchlist, previousHistory, new Set([episodeId]), watchedAtIso));
      }
      set((state) => {
        const current = findEntryAndEpisode(state.watchlist, episodeId);
        const currentEntry = current ? state.watchlist[current.bucketKey].results[current.entryIndex] : null;
        let nextProfile = state.profile;
        if (state.profile && !concurrentWatchMutations) {
          nextProfile = {
            ...state.profile,
            total_time_watched: response.data.total_time_watched,
            earned_badges: response.data.newly_earned_badges
              ? [...state.profile.earned_badges, ...response.data.newly_earned_badges]
              : state.profile.earned_badges,
          };
        }
        return {
          profile: nextProfile,
          completedShow: response.data.watched && currentEntry
            ? (isShowComplete(currentEntry) ? completionCandidate : finishedSeason(entrySnapshot, currentEntry, new Set([episodeId]))) ?? state.completedShow
            : state.completedShow,
          unlockedBadges: response.data.newly_earned_badges?.length
            ? [...new Set([...state.unlockedBadges, ...response.data.newly_earned_badges])]
            : state.unlockedBadges,
        };
      });
    } catch (error) {
      needsWatchReconciliation = true;
      set((state) => ({ ...rollbackEpisodes(state, previousWatchlist, previousHistory, new Set([episodeId]), watchedAtIso), error: extractErrorMessage(error) }));
    } finally {
      pendingEpisodeIds.delete(episodeId);
      watchMutationVersion += 1;
      if (!pendingEpisodeIds.size && concurrentWatchMutations) {
        concurrentWatchMutations = false;
        void get().fetchProfile();
      }
      if (!pendingEpisodeIds.size) {
        if (needsWatchReconciliation) {
          needsWatchReconciliation = false;
          // Both fetches clear `error` as they start; put back the one this
          // mutation just set (a failed tick, unaired episodes) so it shows.
          const mutationError = get().error;
          void Promise.all([get().fetchWatchlist(), get().fetchHistory()]);
          if (mutationError) set({ error: mutationError });
        }
        void get().syncWidgetData();
      }
    }
  },

  clearError: () => set({ error: null }),

  setMyRating: (kind, tmdbId, rating) => set((state) => {
    if (kind === 'movie') {
      const rate = (items: MovieWatchlistItem[]) => items.map((i) => (i.movie.tmdb_id === tmdbId ? { ...i, my_rating: rating } : i));
      return { movieWatchlist: { watch_next: rate(state.movieWatchlist.watch_next), watched: rate(state.movieWatchlist.watched) } };
    }
    const rate = (page: WatchlistPage) => ({ ...page, results: page.results.map((e) => (e.show.tmdb_id === tmdbId ? { ...e, my_rating: rating } : e)) });
    const { to_watch, up_to_date, archived } = state.watchlist;
    return { watchlist: { to_watch: rate(to_watch), up_to_date: rate(up_to_date), archived: rate(archived) } };
  }),

  fetchMovieWatchlist: async () => {
    const seq = ++movieWatchlistFetchSeq;
    set({ isLoadingMovies: true, error: null });
    try {
      const response = await api.get<MovieWatchlistBuckets>('/movies/watchlist/');
      if (seq !== movieWatchlistFetchSeq || !get().isLoadingMovies) return;
      set({ movieWatchlist: response.data, isLoadingMovies: false });
    } catch (error) {
      if (seq !== movieWatchlistFetchSeq || !get().isLoadingMovies) return;
      set({ error: extractErrorMessage(error), isLoadingMovies: false });
    }
  },

  toggleMovieWatchState: async (movieId: number) => {
    // The endpoint flips, so one request per movie at a time.
    if (pendingMovieIds.has(movieId)) return false;
    const prev = get().movieWatchlist;

    // Find the movie entry in either bucket
    const inWatchNext = prev.watch_next.find((item) => item.movie.tmdb_id === movieId);
    const inWatched = prev.watched.find((item) => item.movie.tmdb_id === movieId);
    const entry = inWatchNext ?? inWatched;
    if (!entry) return false;

    const wasWatched = entry.movie.is_watched;
    const runtimeDelta = wasWatched ? -entry.movie.runtime_minutes : entry.movie.runtime_minutes;
    // Movies have no dedicated "last watched" timestamp field like
    // WatchlistEntry.last_watched_at — `updated_at` doubles as one, bumped
    // client-side here so the My Movies "Last Watched" sort (Phase 57)
    // reflects a mark-watched immediately instead of only after the next
    // fetchMovieWatchlist(). Unmarking leaves it alone, matching the shows
    // side's "unmark doesn't move it" convention.
    const watchedAtIso = new Date().toISOString();

    // Optimistic: move between buckets and flip is_watched
    set((state) => {
      const updatedEntry = {
        ...entry,
        updated_at: !wasWatched ? watchedAtIso : entry.updated_at,
        watched_at: !wasWatched ? watchedAtIso : null,
        movie: { ...entry.movie, is_watched: !wasWatched },
      };
      const nextWatchNext = wasWatched
        ? [updatedEntry, ...state.movieWatchlist.watch_next]
        : state.movieWatchlist.watch_next.filter((i) => i.movie.tmdb_id !== movieId);
      const nextWatched = wasWatched
        ? state.movieWatchlist.watched.filter((i) => i.movie.tmdb_id !== movieId)
        : [updatedEntry, ...state.movieWatchlist.watched];

      return {
        movieWatchlist: { watch_next: nextWatchNext, watched: nextWatched },
        profile: state.profile
          ? {
              ...state.profile,
              total_time_watched: Math.max(0, state.profile.total_time_watched + runtimeDelta),
            }
          : state.profile,
      };
    });

    concurrentMovieToggles ||= pendingMovieIds.size > 0;
    pendingMovieIds.add(movieId);
    try {
      const response = await api.post<MovieToggleResponse>('/movies/watch-state/toggle/', {
        movie_id: movieId,
      });
      set((state) => {
        if (!state.profile) return {};
        return {
          profile: {
            ...state.profile,
            // Overlapping ticks answer out of order; the refetch below wins.
            total_time_watched: concurrentMovieToggles || concurrentWatchMutations
              ? state.profile.total_time_watched
              : response.data.total_time_watched,
            earned_badges: response.data.newly_earned_badges?.length
              ? [...state.profile.earned_badges, ...response.data.newly_earned_badges]
              : state.profile.earned_badges,
          },
          unlockedBadges: response.data.newly_earned_badges?.length
            ? [...new Set([...state.unlockedBadges, ...response.data.newly_earned_badges])]
            : state.unlockedBadges,
        };
      });
      return true;
    } catch (error) {
      // Put back only this movie: other ticks may have landed meanwhile.
      const without = (items: typeof prev.watched) => items.filter((i) => i.movie.tmdb_id !== movieId);
      set((state) => ({
        movieWatchlist: {
          watch_next: wasWatched ? without(state.movieWatchlist.watch_next) : [entry, ...without(state.movieWatchlist.watch_next)],
          watched: wasWatched ? [entry, ...without(state.movieWatchlist.watched)] : without(state.movieWatchlist.watched),
        },
        profile: state.profile
          ? { ...state.profile, total_time_watched: Math.max(0, state.profile.total_time_watched - runtimeDelta) }
          : state.profile,
        error: extractErrorMessage(error),
      }));
      return false;
    } finally {
      pendingMovieIds.delete(movieId);
      if (!pendingMovieIds.size && concurrentMovieToggles) {
        concurrentMovieToggles = false;
        void get().fetchProfile();
      }
    }
  },

  addMovieToWatchlist: async (movieId: number) => {
    try {
      const response = await api.post<MovieWatchlistItem>('/movies/add/', { movie_id: movieId });
      const item = response.data;
      set((state) => {
        const alreadyIn =
          state.movieWatchlist.watch_next.some((i) => i.movie.tmdb_id === movieId) ||
          state.movieWatchlist.watched.some((i) => i.movie.tmdb_id === movieId);
        if (alreadyIn) return {};
        return {
          movieWatchlist: {
            ...state.movieWatchlist,
            watch_next: [item, ...state.movieWatchlist.watch_next],
          },
        };
      });
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  removeMovieFromWatchlist: async (movieId: number) => {
    const previousMovieWatchlist = get().movieWatchlist;

    set((state) => ({
      movieWatchlist: {
        watch_next: state.movieWatchlist.watch_next.filter((i) => i.movie.tmdb_id !== movieId),
        watched: state.movieWatchlist.watched.filter((i) => i.movie.tmdb_id !== movieId),
      },
    }));

    try {
      const response = await api.delete<MovieRemoveResponse>('/movies/watchlist/remove/', {
        data: { movie_id: movieId },
      });
      get().fetchProfile();
      return { movieId: response.data.movie_id, wasWatched: response.data.was_watched };
    } catch (error) {
      set({ movieWatchlist: previousMovieWatchlist, error: extractErrorMessage(error) });
      return null;
    }
  },

  undoRemoveMovie: async (snapshot: RemovedMovieSnapshot) => {
    const added = await get().addMovieToWatchlist(snapshot.movieId);
    if (!added) return;
    try {
      if (snapshot.wasWatched) {
        await get().toggleMovieWatchState(snapshot.movieId);
      }
    } finally {
      get().fetchMovieWatchlist();
      get().fetchProfile();
    }
  },

  addMovieRewatch: async (movieId: number) => {
    try {
      await api.post(`/rewatch/movies/${movieId}/`);
      await Promise.all([get().fetchMovieWatchlist(), get().fetchProfile()]);
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  removeMovieRewatch: async (movieId: number) => {
    try {
      await api.delete(`/rewatch/movies/${movieId}/`);
      await Promise.all([get().fetchMovieWatchlist(), get().fetchProfile()]);
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  addShowToWatchlist: async (showId: number) => {
    try {
      const response = await api.post<WatchlistEntry>('/watchlist/add/', { show_id: showId });
      let entry = response.data;

      // ShowAddView's own season-1 eager-cache is best-effort and swallows
      // TMDB failures silently (transient network blips happen — TMDB SSL
      // resets, timeouts). If it lost that race, entry.show.episodes is
      // empty, and buildRows() on the Shows Hub drops any watchlist entry
      // with zero cached episodes — the show would be added but invisible
      // in every filter pill. Retry once here via the season endpoint
      // (already used by the season screen) before giving up.
      if (entry.show.episodes.length === 0 && entry.show.total_seasons > 0) {
        try {
          await api.get(`/shows/${showId}/season/1/`);
          const refetched = await api.post<WatchlistEntry>('/watchlist/add/', { show_id: showId });
          entry = refetched.data;
        } catch {
          // Still no episode data — the entry is added as-is; opening the
          // show's season screen later will backfill it.
        }
      }

      set((state) => {
        const alreadyIn =
          state.watchlist.to_watch.results.some((e) => e.show.tmdb_id === showId) ||
          state.watchlist.up_to_date.results.some((e) => e.show.tmdb_id === showId) ||
          state.watchlist.archived.results.some((e) => e.show.tmdb_id === showId);
        if (alreadyIn) return {};
        return {
          watchlist: {
            ...state.watchlist,
            to_watch: {
              ...state.watchlist.to_watch,
              count: state.watchlist.to_watch.count + 1,
              results: [entry, ...state.watchlist.to_watch.results],
            },
          },
        };
      });
      // A fetchWatchlist() already in flight was read before this add and
      // would drop the new entry when it lands; this makes it discard itself.
      watchMutationVersion += 1;
      // A freshly-added show belongs in the "Next Up" widget immediately —
      // without this it silently stayed missing until some other action
      // happened to trigger a fetchWatchlist()/toggle elsewhere.
      widgetWatchlistConfirmed = true;
      get().syncWidgetData();
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  removeShowFromWatchlist: async (showId: number) => {
    const previousWatchlist = get().watchlist;
    const bucketKeys: (keyof WatchlistBuckets)[] = ['to_watch', 'up_to_date', 'archived'];

    // Optimistic removal — disappear from Shows Hub / Upcoming immediately
    // rather than waiting on the round trip. The widget and Profile counts
    // are resynced explicitly below once the delete is confirmed.
    set((state) => {
      const next = { ...state.watchlist };
      for (const key of bucketKeys) {
        const idx = next[key].results.findIndex((e) => e.show.tmdb_id === showId);
        if (idx !== -1) {
          next[key] = {
            ...next[key],
            count: Math.max(0, next[key].count - 1),
            results: next[key].results.filter((e) => e.show.tmdb_id !== showId),
          };
          break;
        }
      }
      return { watchlist: next };
    });
    // Same as add: an in-flight fetchWatchlist() must not bring the show back.
    watchMutationVersion += 1;

    try {
      const response = await api.delete<ShowRemoveResponse>('/watchlist/remove/', {
        data: { show_id: showId },
      });
      get().fetchProfile();
      widgetWatchlistConfirmed = true;
      get().syncWidgetData();
      const data = response.data;
      return {
        showId: data.show_id,
        watchedEpisodeIds: data.watched_episode_ids,
        wasFavorite: data.was_favorite,
        wasStatus: data.was_status,
        wasIgnoreCatchup: data.was_ignore_catchup,
      };
    } catch (error) {
      // Put back only this show: other changes may have landed meanwhile.
      set((state) => {
        const next = { ...state.watchlist };
        for (const key of bucketKeys) {
          const removed = previousWatchlist[key].results.find((e) => e.show.tmdb_id === showId);
          if (removed && !next[key].results.some((e) => e.show.tmdb_id === showId)) {
            const at = previousWatchlist[key].results.indexOf(removed);
            const results = [...next[key].results];
            results.splice(at, 0, removed);
            next[key] = { ...next[key], count: next[key].count + 1, results };
          }
        }
        return { watchlist: next, error: extractErrorMessage(error) };
      });
      return null;
    } finally {
      watchMutationVersion += 1;
    }
  },

  undoRemoveShow: async (snapshot: RemovedShowSnapshot) => {
    const added = await get().addShowToWatchlist(snapshot.showId);
    if (!added) return;
    try {
      if (snapshot.wasFavorite) {
        await api.post('/watchlist/favorite/', { show_id: snapshot.showId });
      }
      if (snapshot.wasStatus === 'ARCHIVED') {
        await api.post('/watchlist/archive/', { show_id: snapshot.showId, archived: true });
      }
      if (snapshot.wasIgnoreCatchup) {
        await api.post('/watchlist/catchup-preference/', {
          show_id: snapshot.showId,
          ignore_catchup: true,
        });
      }
      // bulkToggleWatchState calls the real backend regardless of what's
      // locally cached (see its own comment) — this restores every watched
      // episode even if the freshly re-added entry only has season 1's
      // episodes cached client-side so far.
      if (snapshot.watchedEpisodeIds.length > 0) {
        await get().bulkToggleWatchState(snapshot.watchedEpisodeIds, true);
      }
    } finally {
      get().fetchWatchlist();
      get().fetchProfile();
    }
  },

  fetchShowRewatchDetail: async (showId: number) => {
    try {
      const response = await api.get<{ active_rewatch: ShowRewatchDetail | null }>(
        `/rewatch/shows/${showId}/`
      );
      set((state) => ({
        showRewatchDetail: { ...state.showRewatchDetail, [showId]: response.data.active_rewatch },
      }));
    } catch (error) {
      set({ error: extractErrorMessage(error) });
    }
  },

  startShowRewatch: async (showId: number) => {
    try {
      await api.post(`/rewatch/shows/${showId}/start/`);
      await Promise.all([get().fetchShowRewatchDetail(showId), get().fetchWatchlist()]);
      return null;
    } catch (error) {
      const message = extractErrorMessage(error);
      set({ error: message });
      return message;
    }
  },

  cancelShowRewatch: async (showId: number) => {
    try {
      await api.delete(`/rewatch/shows/${showId}/`);
      set((state) => ({ showRewatchDetail: { ...state.showRewatchDetail, [showId]: null } }));
      await Promise.all([get().fetchWatchlist(), get().fetchProfile()]);
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  toggleRewatchEpisode: async (episodeId: number, showId: number) => {
    try {
      await api.post(`/rewatch/episodes/${episodeId}/toggle/`);
      // The toggle response doesn't carry the full per-episode list back
      // (see RewatchEpisodeToggleView) — refetch the one show's detail
      // rather than hand-patching watched_episode_ids optimistically,
      // which would drift the moment a round completes (completed_at
      // changes what "the active round" even means server-side).
      await Promise.all([get().fetchShowRewatchDetail(showId), get().fetchWatchlist(), get().fetchProfile()]);
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  setCatchupPreference: async (showId: number, ignoreCatchup: boolean) => {
    const previous = Object.values(get().watchlist)
      .flatMap((bucket) => bucket.results)
      .find((entry) => entry.show.tmdb_id === showId)?.ignore_catchup ?? !ignoreCatchup;
    const apply = (value: boolean) => set((state) => {
      const bucketKeys: (keyof WatchlistBuckets)[] = ['to_watch', 'up_to_date', 'archived'];
      const nextWatchlist = { ...state.watchlist };
      for (const bucketKey of bucketKeys) {
        nextWatchlist[bucketKey] = {
          ...state.watchlist[bucketKey],
          results: state.watchlist[bucketKey].results.map((entry) =>
            entry.show.tmdb_id === showId ? { ...entry, ignore_catchup: value } : entry
          ),
        };
      }
      return { watchlist: nextWatchlist };
    });
    apply(ignoreCatchup);
    watchMutationVersion += 1;
    try {
      await api.post('/watchlist/catchup-preference/', {
        show_id: showId,
        ignore_catchup: ignoreCatchup,
      });
    } catch (error) {
      apply(previous);
      set({ error: extractErrorMessage(error) });
    } finally {
      watchMutationVersion += 1;
    }
  },

  bulkToggleWatchState: async (episodeIds: number[], watched: boolean) => {
    if (episodeIds.length === 0) return true;
    const previousWatchlist = get().watchlist;
    const previousHistory = get().history;

    // Bug fix (2026-08-07): /watch-state/toggle/ (single-episode) is a FLIP;
    // /watch-state/bulk-toggle/ (this one) is a SET. Un-awaiting the Shows
    // Hub's catch-up check (grid + list mark-watched perf fix) means the
    // episode the user directly tapped can now be committed via
    // toggleWatchState AND targeted by this same call for a confirmed
    // cascade, in either order. A bulk SET landing after the flip is a
    // no-op; a bulk SET landing BEFORE the flip is not — the flip then
    // deletes the WatchState the bulk request just created, silently
    // un-watching an episode the client still shows as watched, invisible
    // until the next fetchWatchlist(). Only sending ids whose CLIENT state
    // — captured here, before the optimistic update below touches it —
    // doesn't already match `watched` closes the window: an id
    // toggleWatchState already committed is dropped from the wire request
    // entirely, so this endpoint never touches it again. An id the client
    // has never cached (CatchupCheckView eager-caches earlier seasons the
    // client may not have loaded yet) always passes through unfiltered —
    // this can only shrink the request, never silently drop a real one.
    const requestedIds = new Set(episodeIds);
    const alreadyMatching = new Set<number>();
    const knownRequestedIds = new Set<number>();
    for (const bucket of Object.values(previousWatchlist)) {
      for (const entry of bucket.results) {
        for (const ep of entry.show.episodes) {
          if (requestedIds.has(ep.tmdb_id)) knownRequestedIds.add(ep.tmdb_id);
          if (requestedIds.has(ep.tmdb_id) && ep.is_watched === watched) {
            alreadyMatching.add(ep.tmdb_id);
          }
        }
      }
    }
    const idsToSend = [...new Set(episodeIds)].filter((id) => !alreadyMatching.has(id) && !pendingEpisodeIds.has(id));
    if (!idsToSend.length) return true;
    concurrentWatchMutations ||= pendingEpisodeIds.size > 0;
    idsToSend.forEach((id) => pendingEpisodeIds.add(id));
    watchMutationVersion += 1;

    const watchedAtIso = new Date().toISOString();
    let bulkCompletedShow: CompletedShowInfo | null = null;
    // Optimistic update for all affected episodes
    set((state: WatchStoreState) => {
      const nextWatchlist: WatchlistBuckets = {
        to_watch: { ...state.watchlist.to_watch, results: [...state.watchlist.to_watch.results] },
        up_to_date: { ...state.watchlist.up_to_date, results: [...state.watchlist.up_to_date.results] },
        archived: { ...state.watchlist.archived, results: [...state.watchlist.archived.results] },
      };
      const idSet = new Set(idsToSend);
      let totalRuntimeDelta = 0;
      // Phase 56: mirror toggleWatchState's optimistic Watch History update
      // here too — Mark/Unmark Season Watched and the Catch-Up cascade both
      // go through this path, and hit the exact same desync bug.
      const newHistoryEntries: HistoryEntry[] = [];
      const unwatchedEpisodeIds = new Set<number>();
      // Phase 67: same series-finished celebration as toggleWatchState,
      // for the bulk path (Catch-Up cascade, Mark Season Watched). Both
      // current call sites are single-show, but episodeIds is generic
      // across the whole watchlist, so this loop could in principle touch
      // more than one show — first genuine completion found wins, since
      // only one celebration can show at a time anyway (completedShow is a
      // single value, not a queue).

      for (const bucketKey of Object.keys(nextWatchlist) as (keyof WatchlistBuckets)[]) {
        nextWatchlist[bucketKey].results = nextWatchlist[bucketKey].results.map((entry) => {
          // Skip entries with none of the toggled episodes, returning the
          // exact same reference rather than rebuilding it — this used to
          // rebuild every entry in every bucket unconditionally (new
          // episodes array, new show object, new entry object) even when
          // none of its episodes were in idSet, so a single-show "Mark
          // Season Watched" (10ish episode ids) was allocating fresh
          // objects for the user's *entire* library on every call. With
          // ShowRow/ShowPosterCard now memoized, returning the same
          // reference here is what actually lets them skip re-rendering
          // every other show in the list.
          if (!entry.show.episodes.some((ep) => idSet.has(ep.tmdb_id))) return entry;

          const beforeWatchedCount = entry.watched_episode_count;
          let affected = false;
          const episodes = entry.show.episodes.map((ep) => {
            if (!idSet.has(ep.tmdb_id)) return ep;
            affected = true;
            const wasWatched = ep.is_watched;
            if (wasWatched === watched) return ep;
            totalRuntimeDelta += watched ? ep.runtime_minutes : -ep.runtime_minutes;
            const nextEp = { ...ep, is_watched: watched };
            if (watched) {
              newHistoryEntries.push({
                id: `optimistic-${ep.tmdb_id}`,
                episode: nextEp,
                show_id: entry.show.tmdb_id,
                show_title: entry.show.title,
                show_poster_path: entry.show.poster_path,
                watched_at: watchedAtIso,
              });
            } else {
              unwatchedEpisodeIds.add(ep.tmdb_id);
            }
            return nextEp;
          });
          const watchedCount = episodes.filter((ep) => ep.is_watched).length;
          const progress =
            entry.aired_episode_count > 0
              ? Math.round((watchedCount / entry.aired_episode_count) * 1000) / 10
              : 0;

          if (
            !bulkCompletedShow &&
            watched &&
            affected &&
            !isShowComplete({ ...entry, watched_episode_count: beforeWatchedCount }) &&
            isShowComplete({ ...entry, watched_episode_count: watchedCount })
          ) {
            bulkCompletedShow = { showId: entry.show.tmdb_id, title: entry.show.title, posterPath: entry.show.poster_path };
          }

          return {
            ...entry,
            show: { ...entry.show, episodes },
            watched_episode_count: watchedCount,
            progress_percentage: progress,
            // Same recency-for-bucketing reason as toggleWatchState: marking
            // episodes watched (e.g. a Catch-Up cascade) means "watched now",
            // so the show belongs in WATCH NEXT immediately. Bumped only for
            // entries actually touched, and only in the watch direction — an
            // un-mark ("Unmark Season Watched") leaves last_watched_at alone.
            last_watched_at: affected && watched ? watchedAtIso : entry.last_watched_at,
          };
        });
      }

      const history = watched
        ? newHistoryEntries.length > 0
          ? {
              ...state.history,
              count: state.history.count + newHistoryEntries.length,
              results: [...newHistoryEntries, ...state.history.results],
            }
          : state.history
        : unwatchedEpisodeIds.size > 0
          ? {
              ...state.history,
              count: Math.max(
                0,
                state.history.count -
                  state.history.results.filter((h) => unwatchedEpisodeIds.has(h.episode.tmdb_id)).length
              ),
              results: state.history.results.filter((h) => !unwatchedEpisodeIds.has(h.episode.tmdb_id)),
            }
          : state.history;

      return {
        watchlist: reconcileWatchlistBuckets(nextWatchlist),
        analyticsDirtyAt: Math.max(Date.now(), state.analyticsDirtyAt + 1),
        history,
        profile: state.profile
          ? { ...state.profile, total_time_watched: Math.max(0, state.profile.total_time_watched + totalRuntimeDelta) }
          : state.profile,
      };
    });

    try {
      const response = await api.post<BulkToggleResponse>('/watch-state/bulk-toggle/', {
        episode_ids: idsToSend,
        watched,
      });
      // Catch-up can include predecessors the server cached after this
      // screen loaded. Reconcile their counts/history from the server.
      if (idsToSend.some((id) => !knownRequestedIds.has(id))) needsWatchReconciliation = true;
      if (response.data.skipped_unaired_ids?.length) {
        const skipped = new Set(response.data.skipped_unaired_ids);
        set((state: WatchStoreState) => ({ ...rollbackEpisodes(state, previousWatchlist, previousHistory, skipped, watchedAtIso), error: `${skipped.size} episode(s) haven't aired yet and were not marked watched.` }));
      }
      set((state: WatchStoreState) => {
        let confirmedCompletion: CompletedShowInfo | null = null;
        if (bulkCompletedShow) for (const bucket of [state.watchlist.to_watch, state.watchlist.up_to_date, state.watchlist.archived]) {
          const entry = bucket.results.find((item) => item.show.tmdb_id === bulkCompletedShow?.showId);
          if (entry && isShowComplete(entry)) { confirmedCompletion = bulkCompletedShow; break; }
        }
        if (watched && !confirmedCompletion) {
          const changed = new Set(idsToSend);
          const keys = ['to_watch', 'up_to_date', 'archived'] as const;
          const previous = new Map(keys.flatMap(key =>
            previousWatchlist[key].results.map(item => [item.show.tmdb_id, item] as const)));
          for (const key of keys) {
            for (const entry of state.watchlist[key].results) {
              if (!entry.show.episodes.some(ep => changed.has(ep.tmdb_id))) continue;
              confirmedCompletion = finishedSeason(previous.get(entry.show.tmdb_id), entry, changed);
              if (confirmedCompletion) break;
            }
            if (confirmedCompletion) break;
          }
        }
        return {
          completedShow: confirmedCompletion ?? state.completedShow,
          profile: state.profile && !concurrentWatchMutations ? {
            ...state.profile,
            total_time_watched: response.data.total_time_watched,
            earned_badges: response.data.newly_earned_badges?.length
              ? [...state.profile.earned_badges, ...response.data.newly_earned_badges]
              : state.profile.earned_badges,
          } : state.profile,
          unlockedBadges: response.data.newly_earned_badges?.length
            ? [...new Set([...state.unlockedBadges, ...response.data.newly_earned_badges])]
            : state.unlockedBadges,
        };
      });
      return true;
    } catch (error) {
      needsWatchReconciliation = true;
      set((state: WatchStoreState) => ({ ...rollbackEpisodes(state, previousWatchlist, previousHistory, new Set(idsToSend), watchedAtIso), error: extractErrorMessage(error) }));
      return false;
    } finally {
      idsToSend.forEach((id) => pendingEpisodeIds.delete(id));
      watchMutationVersion += 1;
      if (!pendingEpisodeIds.size && concurrentWatchMutations) {
        concurrentWatchMutations = false;
        void get().fetchProfile();
      }
      if (!pendingEpisodeIds.size) {
        if (needsWatchReconciliation) {
          needsWatchReconciliation = false;
          // Both fetches clear `error` as they start; put back the one this
          // mutation just set (a failed tick, unaired episodes) so it shows.
          const mutationError = get().error;
          void Promise.all([get().fetchWatchlist(), get().fetchHistory()]);
          if (mutationError) set({ error: mutationError });
        }
        void get().syncWidgetData();
      }
    }
  },

  // ── Analytics fetch methods ──────────────────────────────────────────

  fetchDashboard: async () => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const res = await api.get<AnalyticsDashboard>('/analytics/dashboard/');
      set({ dashboard: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  fetchStatistics: async () => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const res = await api.get<AnalyticsStatistics>('/analytics/statistics/', { params: { timezone: deviceTimeZone() } });
      set({ statistics: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  fetchAchievements: async () => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const res = await api.get<AchievementItem[]>('/analytics/achievements/');
      set({ achievements: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  fetchYearReview: async (year?: number) => {
    const seq = ++yearReviewFetchSeq;
    set({ isLoadingYearReview: true, yearReviewError: null });
    try {
      let timezone = 'UTC';
      try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { /* UTC fallback */ }
      const params = { ...(year ? { year } : {}), timezone };
      const res = await api.get<YearReview>('/analytics/year-review/', { params });
      if (seq !== yearReviewFetchSeq) return;
      set({ yearReview: res.data, isLoadingYearReview: false });
    } catch (error) {
      if (seq !== yearReviewFetchSeq) return;
      set({ yearReviewError: extractErrorMessage(error), isLoadingYearReview: false });
    }
  },

  fetchMonthlyRecap: async (year?: number) => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const params = { ...(year ? { year } : {}), timezone: deviceTimeZone() };
      const res = await api.get<MonthlySummaryItem[]>('/analytics/monthly-summary/', { params });
      set({ monthlyRecap: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  fetchHeatmap: async () => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const res = await api.get<HeatmapDay[]>('/analytics/heatmap/', { params: { timezone: deviceTimeZone() } });
      set({ heatmap: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  fetchHeatmapAll: async () => {
    set({ isLoadingHeatmapAll: true, ...beginOther() });
    try {
      const res = await api.get<{ years: HeatmapYear[] }>('/analytics/heatmap/', {
        params: { range: 'all', timezone: deviceTimeZone() },
      });
      set({ heatmapAll: res.data.years, isLoadingHeatmapAll: false, ...endOther() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingHeatmapAll: false, ...endOther() });
    }
  },

  fetchMovieAnalytics: async () => {
    set({ isLoadingMovieAnalytics: true, ...beginOther() });
    try {
      const res = await api.get<MovieAnalytics>('/analytics/movies/', { params: { timezone: deviceTimeZone() } });
      set({ movieAnalytics: res.data, isLoadingMovieAnalytics: false, ...endOther() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingMovieAnalytics: false, ...endOther() });
    }
  },

  fetchStreak: async () => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const res = await api.get<StreakData>('/analytics/streak/', { params: { timezone: deviceTimeZone() } });
      set({ streak: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  fetchGenres: async () => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const res = await api.get<GenreStat[]>('/analytics/genres/');
      set({ genres: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  fetchCompletion: async () => {
    set({ isLoadingAnalytics: true, ...beginAnalytics() });
    try {
      const res = await api.get<CompletionData>('/analytics/completion/');
      set({ completion: res.data, isLoadingAnalytics: endAnalytics() });
    } catch (error) {
      set({ analyticsError: extractErrorMessage(error), isLoadingAnalytics: endAnalytics() });
    }
  },

  syncWidgetData: async () => {
    try {
      const { to_watch, up_to_date } = get().watchlist;
      // Upcoming episodes belong to caught-up shows just as much as behind
      // ones — a show sitting in UP TO DATE is precisely the one whose next
      // episode the user is waiting on, and excluding that bucket is why the
      // widget could look empty for an otherwise-current watchlist.
      const entries = [...to_watch.results, ...up_to_date.results];
      // Mount can precede Zustand hydration. An initializing/failed empty
      // store must not erase the headless widget's last usable snapshot.
      if (widgetSignedOut || (!widgetWatchlistConfirmed && (!useWatchStore.persist.hasHydrated() || !entries.length))) return;

      // Payload shape and every rule behind it (next-episode pick, 45-day
      // window, caps) live in lib/widgetPayload.ts, shared with the
      // Android headless task handler so a widget redraw with the app
      // closed builds exactly the same thing. Note the payload carries no
      // precomputed durations — countdowns and air times are resolved by
      // the widgets themselves at render, so they stay correct however
      // long ago this sync ran.
      const widgetData = buildWidgetPayload(to_watch.results, entries);

      if (Platform.OS === 'android') {
        await writeWidgetSnapshot(widgetData);
        // Proactively redraw rather than waiting for Android's own
        // updatePeriodMillis interval — no-ops safely (empty widget list)
        // if the native module isn't linked yet (Expo Go / dev-client).
        requestWidgetUpdate({
          widgetName: 'WatchlistWidget',
          renderWidget: () => React.createElement(AndroidWatchlistWidget, { data: widgetData }),
          widgetNotFound: () => {},
        }).catch(() => {});
        requestWidgetUpdate({
          widgetName: 'UpcomingWidget',
          renderWidget: ({ width }) => themed(widgetData.upcoming.length, (palette) => React.createElement(AndroidUpcomingWidget, { data: widgetData, palette, width })),
          widgetNotFound: () => {},
        }).catch(() => {});
      } else if (Platform.OS === 'ios') {
        IOSWidgets.WatchlistWidget?.updateSnapshot({ watchlist: widgetData.watchlist });
        IOSWidgets.UpcomingWidget?.updateSnapshot({ upcoming: widgetData.upcoming });
      }
    } catch (error) {
      console.warn('Failed to sync widget data', error);
    }
  },

  clearWidgetData: async () => {
    widgetWatchlistConfirmed = false;
    widgetSignedOut = true;
    try {
      // loggedOut distinguishes "signed out" from a genuinely empty
      // watchlist — both used to write the identical {watchlist: [],
      // upcoming: []} shape, so the widgets showed "Your watchlist is
      // empty" after logout instead of prompting the user to log back in.
      const emptyData = {
        watchlist: [],
        upcoming: [],
        loggedOut: true,
        syncedAt: new Date().toISOString(),
      };
      if (Platform.OS === 'android') {
        await writeWidgetSnapshot(emptyData);
        requestWidgetUpdate({
          widgetName: 'WatchlistWidget',
          renderWidget: () => React.createElement(AndroidWatchlistWidget, { data: emptyData }),
          widgetNotFound: () => {},
        }).catch(() => {});
        requestWidgetUpdate({
          widgetName: 'UpcomingWidget',
          renderWidget: () => themed(0, (palette) => React.createElement(AndroidUpcomingWidget, { data: emptyData, palette })),
          widgetNotFound: () => {},
        }).catch(() => {});
      } else if (Platform.OS === 'ios') {
        IOSWidgets.WatchlistWidget?.updateSnapshot({ watchlist: [], loggedOut: true });
        IOSWidgets.UpcomingWidget?.updateSnapshot({ upcoming: [], loggedOut: true });
      }
    } catch (error) {
      console.warn('Failed to clear widget data', error);
    }
    await clearMovieWidget();
  },
    }),
    {
      name: 'watchtracker-store',
      storage: watchStorage,
      // Unblocks watchStorage's write gate the moment hydration actually
      // finishes (success OR failure — a broken/corrupt blob still counts
      // as "resolved," and a first-ever install with nothing in AsyncStorage
      // must not stay gated forever). See persistStorage.ts's bug-fix note.
      onRehydrateStorage: () => () => {
        markStorageHydrated(watchStorage);
      },
      version: 2,
      // v0 -> v1: preferredLayout/toggleLayout (one global list/grid choice)
      // replaced by defaultLayout + per-scope layoutOverrides (Phase 75.5).
      // v1 -> v2 (2026-08-21, "Default layout resets on his phone"):
      // defaultLayout/layoutOverrides moved OUT of this store into their own
      // preferencesStore/watchtracker-prefs key — this blob also carries the
      // entire watchlist, which on a large library is large enough that
      // AsyncStorage can fail to read it back, and a failed read silently
      // resets whatever preference lived in here alongside it. See
      // preferencesStore.ts's header for the full story, including the
      // one-time seed that carries an existing user's choice across. Both
      // fields are simply dropped here now rather than migrated forward —
      // preferencesStore reads them out of this same on-disk blob itself,
      // directly, before this migration's own rewrite can strip them.
      migrate: (persistedState: unknown, version: number) => {
        const state = (persistedState ?? {}) as Record<string, unknown>;
        const { preferredLayout, defaultLayout, layoutOverrides, ...rest } = state;
        void version;
        void preferredLayout;
        void defaultLayout;
        void layoutOverrides;
        return rest;
      },
      partialize: (state) => ({
        watchlist: state.watchlist,
        watchlistSyncedAt: state.watchlistSyncedAt,
        // Without this, movieWatchlist never survived an app restart (unlike
        // watchlist, right above) — a cold launch always started it back at
        // the empty default until whatever screen first fetches it (Movies
        // tab / profile/movies) happened to mount, which meant Profile's "My
        // Movies" badge could read 0 immediately next to a watch-time stat
        // that already includes those same movies' minutes.
        movieWatchlist: state.movieWatchlist,
        profile: state.profile,
        selectedLanguage: state.selectedLanguage,
        dashboard: state.dashboard,
        streak: state.streak,
        // statistics/genres/heatmap/yearReview/monthlyRecap/achievements/
        // completion are deliberately NOT persisted: analytics.tsx resets
        // lastFetchedAtRef to 0 on mount, so every one of these is refetched
        // unconditionally on the first focus after any cold start anyway.
        // Persisting them (heatmap alone is 365 objects) only grew the blob
        // JSON.stringify has to walk on every mutation for no benefit.
      }),
    }
  )
);

followMovies(useWatchStore);

// useLayoutFor / LayoutMode / LayoutScope moved to store/preferencesStore.ts
// (2026-08-21) — see that file's header for why.
