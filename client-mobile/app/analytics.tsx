// client-mobile/app/analytics.tsx
// Phase 12: theme-aware + Aura-structure polish — mono precision labels,
// entrance stagger on the quick-stats row, an ambient glow behind the hero
// number, and a trend chip verdict on hours watched vs. last month.

import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
  Activity,
  ArrowLeft,
  ChevronRight,
  Clapperboard,
  Flame,
  Trophy,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import AmbientGlow from '../components/AmbientGlow';
import BarRow, { type Bar } from '../components/BarRow';
import CompletionRateCard from '../components/CompletionRateCard';
import ErrorState from '../components/ErrorState';
import GenreChart from '../components/GenreChart';
import GlassSurface from '../components/GlassSurface';
import HorizontalMediaList, { type MediaItem } from '../components/HorizontalMediaList';
import { languageDisplayName } from '../components/LanguageFilterModal';
import MonthlyBarStrip from '../components/MonthlyBarStrip';
import MonthlySummaryCard from '../components/MonthlySummaryCard';
import PressableScale from '../components/PressableScale';
import { SegmentedControl } from '../components/SegmentedControl';
import StatsCard from '../components/StatsCard';
import TimeWatchedCard from '../components/TimeWatchedCard';
import TrendChip from '../components/TrendChip';
import WatchHeatmap from '../components/WatchHeatmap';
import WatchStreakCard from '../components/WatchStreakCard';
import { hoursTrend as getHoursTrend } from '../lib/hoursTrend';
import { formatRuntime } from '../lib/libraryShelves';
import { staggerEntering, usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { monoLabelStyle } from '../lib/typography';
import { useScreenActive } from '../lib/useScreenActive';
import { useWatchStore, type PeriodStat } from '../store/watchStore';
import HaloGlow from '../components/HaloGlow';

function NavRow({ label, onPress }: { label: string; onPress: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <PressableScale onPress={onPress}>
      <GlassSurface radius={14} style={styles.navRow}>
        <Text style={[styles.navRowText, { color: c.textPrimary }]}>{label}</Text>
        <ChevronRight color={c.textTertiary} size={18} />
      </GlassSurface>
    </PressableScale>
  );
}

const PERIODS = [
  { value: 'daily', label: 'Day' },
  { value: 'weekly', label: 'Week' },
  { value: 'monthly', label: 'Month' },
  { value: 'yearly', label: 'Year' },
] as const;
type Period = typeof PERIODS[number]['value'];

/** "Dec 04", "Week 49", "Dec 2026" and "2026" as short names below the bars. */
function periodBars(stats: PeriodStat[], period: Period): Bar[] {
  return stats.map(({ period: key, label, episodes_watched: value }, index) => ({
    key, value,
    said: `${label}: ${value} ${value === 1 ? 'episode' : 'episodes'}`,
    label: period === 'monthly' ? label[0] : period === 'yearly' ? label
      : period === 'weekly' ? label.replace('Week ', '')
        : (stats.length - 1 - index) % 7 === 0 ? String(Number(label.slice(-2))) : '',
  }));
}

/** Episodes watched by day, week, month or year; a tapped bar is named above. */
function EpisodesChart({ statistics }: { statistics: Record<Period, PeriodStat[]> }) {
  const { theme: { colors: c } } = useAppTheme();
  const [period, setPeriod] = useState<Period>('monthly');
  const [picked, setPicked] = useState<string | null>(null);
  const bars = periodBars(statistics[period], period);
  const lit = bars.find((bar) => bar.key === picked) ?? bars[bars.length - 1];
  return (
    <GlassSurface radius={16} style={styles.chartCard}>
      <Text style={[styles.chartTitle, { color: c.textPrimary }]}>Episodes watched</Text>
      <SegmentedControl segments={[...PERIODS]} selectedValue={period} onValueChange={(next) => { setPeriod(next); setPicked(null); }} />
      {lit ? (
        <>
          <Text accessibilityLiveRegion="polite" style={[styles.chartRead, { color: c.textSecondary }]}>{lit.said}</Text>
          <BarRow bars={bars} selected={lit.key} onSelect={setPicked} />
        </>
      ) : <Text style={[styles.chartRead, { color: c.textSecondary }]}>No data yet</Text>}
    </GlassSurface>
  );
}

export default function AnalyticsScreen() {
  const router = useRouter();
  const today = new Date();
  const year = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const { theme } = useAppTheme();
  const c = theme.colors;
  const reduceMotion = usePrefersReducedMotion();

  const fetchDashboard = useWatchStore((s) => s.fetchDashboard);
  const fetchGenres = useWatchStore((s) => s.fetchGenres);
  const fetchHeatmap = useWatchStore((s) => s.fetchHeatmap);
  const fetchStreak = useWatchStore((s) => s.fetchStreak);
  const fetchCompletion = useWatchStore((s) => s.fetchCompletion);
  const fetchMonthlyRecap = useWatchStore((s) => s.fetchMonthlyRecap);
  const fetchStatistics = useWatchStore((s) => s.fetchStatistics);
  const analyticsDirtyAt = useWatchStore((s) => s.analyticsDirtyAt);

  const dashboard = useWatchStore((s) => s.dashboard);
  const statistics = useWatchStore((s) => s.statistics);
  const genres = useWatchStore((s) => s.genres);
  const heatmap = useWatchStore((s) => s.heatmap);
  const streak = useWatchStore((s) => s.streak);
  const completion = useWatchStore((s) => s.completion);
  const monthlyRecap = useWatchStore((s) => s.monthlyRecap);
  const isLoading = useWatchStore((s) => s.isLoadingAnalytics);
  const analyticsError = useWatchStore((s) => s.analyticsError);

  // Movies segment (Phase 74/Group H) — deliberately its own lazy fetch,
  // not part of the useFocusEffect batch below (already 7 unconditional
  // requests on a 4-thread Render box). Fires once, the first time the
  // user switches to the Movies segment.
  const [segment, setSegment] = useState<'all' | 'shows' | 'movies'>('all');
  const movieAnalytics = useWatchStore((s) => s.movieAnalytics);
  const isLoadingMovieAnalytics = useWatchStore((s) => s.isLoadingMovieAnalytics);
  const fetchMovieAnalytics = useWatchStore((s) => s.fetchMovieAnalytics);
  const screenActive = useScreenActive();
  const lastMovieFetch = useRef({ at: 0, dirtyAt: -1 });

  useEffect(() => {
    if (!screenActive || segment !== 'movies') return;
    const now = Date.now();
    const previous = lastMovieFetch.current;
    if (previous.dirtyAt === analyticsDirtyAt && now - previous.at < 60_000) return;
    lastMovieFetch.current = { at: now, dirtyAt: analyticsDirtyAt };
    void fetchMovieAnalytics();
  }, [segment, screenActive, analyticsDirtyAt, fetchMovieAnalytics]);

  // This screen's stack lives inside the Profile tab and is frozen (not
  // unmounted) when the user switches tabs — a mount-only fetch left every
  // stat here (streak, heatmap, genres, completion, monthly recap) stale
  // after watching something on another tab and switching back, the same
  // staleness class Phase 56 fixed for the Watch History tab. Unlike
  // total_time_watched/history there, none of these are cheap to patch
  // from the mutation site (server-computed aggregates) — refetch on
  // focus is the minimal correct fix instead of reimplementing the
  // aggregation client-side.
  //
  // Phase 75.8: that refetch fired unconditionally on every single focus —
  // switching Analytics <-> Profile <-> Community back and forth re-ran
  // all 6 requests each time even when nothing had changed. Skipped now
  // unless either >60s has passed since the last fetch, or
  // analyticsDirtyAt (bumped by fetchProfile — see its own comment) has
  // moved since the last time this effect actually ran, i.e. a real watch
  // mutation happened somewhere in the meantime.
  //
  // CRASH FIX (2026-08-03): the identical guard on (tabs)/profile.tsx melted
  // the app — see the long comment there. That screen calls fetchProfile(),
  // which synchronously bumps analyticsDirtyAt, so with analyticsDirtyAt as
  // a useCallback dependency the effect re-triggered itself forever. This
  // screen fetches none of the endpoints that bump the flag, so it was not
  // looping in practice, but the shape is one added fetchProfile() call away
  // from the same fatal behaviour. Hardened identically: the flag is read
  // from the store at focus time instead of being a reactive dependency
  // (a focus effect only ever needs to ask "did anything change while I was
  // away"), plus a hard minimum interval as a backstop.
  const lastFetchedAtRef = useRef(0);
  const lastSeenDirtyAtRef = useRef(analyticsDirtyAt);
  const STALE_AFTER_MS = 60_000;
  const MIN_REFETCH_MS = 2_000;

  const loadAll = useCallback(() => {
    fetchDashboard();
    fetchStatistics();
    fetchGenres();
    fetchHeatmap();
    fetchStreak();
    fetchCompletion();
    fetchMonthlyRecap();
  }, [fetchDashboard, fetchStatistics, fetchGenres, fetchHeatmap, fetchStreak, fetchCompletion, fetchMonthlyRecap]);

  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastFetchedAtRef.current < MIN_REFETCH_MS) return;

      const dirtyAt = useWatchStore.getState().analyticsDirtyAt;
      const isStale = now - lastFetchedAtRef.current > STALE_AFTER_MS;
      const hasNewActivity = dirtyAt !== lastSeenDirtyAtRef.current;
      if (!isStale && !hasNewActivity) return;

      lastFetchedAtRef.current = now;
      lastSeenDirtyAtRef.current = dirtyAt;
      loadAll();
    }, [loadAll])
  );

  const seriesMinutes = dashboard?.series_minutes_watched ?? dashboard?.total_minutes_watched ?? 0;
  const totalHoursWhole = Math.floor(seriesMinutes / 60);

  // Trend verdict on hours watched vs. the previous month — reuses data
  // already fetched for Year in Review / Monthly Summary, no new endpoint.
  const hoursTrend = useMemo(() => getHoursTrend(monthlyRecap), [monthlyRecap]);

  const quickStats = [
    { label: 'Shows Done', value: dashboard?.shows_completed ?? 0, Icon: Trophy },
    { label: 'Streak', value: `${dashboard?.current_streak ?? 0}d`, Icon: Flame },
    { label: 'Best Streak', value: `${dashboard?.longest_streak ?? 0}d`, Icon: Activity },
  ];

  // Quick stats — sequenced entrance, not a dump
  const quickRows = (
    <>
      <View style={styles.statsRow}>
        {quickStats.map((stat, index) => (
          <Animated.View
            key={stat.label}
            entering={reduceMotion ? undefined : staggerEntering(index)}
            style={styles.statCard}
          >
            <StatsCard label={stat.label} value={stat.value} Icon={stat.Icon} />
          </Animated.View>
        ))}
      </View>

      {completion && <View style={styles.statsRow}>
        <StatsCard label="Eps left" value={Math.max(0, completion.episodes_aired - completion.episodes_watched)} Icon={Clapperboard} />
        <StatsCard label="Caught up" value={completion.shows_completed} Icon={Trophy} />
        <StatsCard label="Eps a day" value={dashboard?.series_daily_pace ?? '—'} Icon={Activity} />
      </View>}
      {completion && <Text style={{ color: c.textTertiary, fontSize: 11 }}>Daily pace uses first-watch episodes from the last 30 days.</Text>}
    </>
  );
  const streakAndRings = (
    <>
      {streak && (
        <WatchStreakCard
          currentStreak={streak.current_streak}
          longestStreak={streak.longest_streak}
          totalDays={streak.total_streak_days}
          recentActivity={streak.recent_activity}
        />
      )}

      {/* Completion rings */}
      {completion && (
        <CompletionRateCard
          episodePct={completion.episode_completion_pct}
          seasonPct={completion.season_completion_pct}
          showPct={completion.show_completion_pct}
          moviePct={completion.movie_completion_pct}
        />
      )}
    </>
  );
  // Series and movies together, as Profile counts them.
  const totalMinutes = dashboard?.total_minutes_watched ?? (statistics?.watch_time.total_hours ?? 0) * 60;
  const recap = monthlyRecap.filter((month) => month.episodes_watched > 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow variant="subtle" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <PressableScale
              onPress={() => router.back()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <ArrowLeft color={c.textPrimary} size={22} />
            </PressableScale>
            <View>
              <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Analytics</Text>
              <Text style={[styles.headerSub, { color: c.textTertiary }]}>Your watch history at a glance</Text>
            </View>
          </View>
          {isLoading && <ActivityIndicator color={c.accentInk} size="small" />}
        </View>

        <View style={styles.segmentWrap}>
          <SegmentedControl
            segments={[
              { value: 'all', label: 'All' },
              { value: 'shows', label: 'Shows' },
              { value: 'movies', label: 'Movies' },
            ]}
            selectedValue={segment}
            onValueChange={(v) => setSegment(v)}
          />
        </View>

        {segment === 'movies' ? (
          isLoadingMovieAnalytics && !movieAnalytics ? (
            <View style={styles.moviesLoading}>
              <ActivityIndicator color={c.accentInk} size="large" />
            </View>
          ) : analyticsError && !movieAnalytics ? (
            <ErrorState message={analyticsError} onRetry={fetchMovieAnalytics} />
          ) : movieAnalytics ? (
            <>
              <MonthlyBarStrip key={year} data={movieAnalytics.by_month} year={year} initialMonth={currentMonth} />

              <TimeWatchedCard
                days={Math.floor(movieAnalytics.total_runtime_minutes / 1440)}
                hours={Math.floor((movieAnalytics.total_runtime_minutes % 1440) / 60)}
                minutes={movieAnalytics.total_runtime_minutes % 60}
              />

              <View style={styles.statsRow}>
                <StatsCard label="Watched" value={movieAnalytics.movies_watched} Icon={Clapperboard} />
                <StatsCard label="Tracked" value={movieAnalytics.movies_tracked} Icon={Clapperboard} />
              </View>

              <View style={styles.statsRow}>
                <StatsCard label="Left to watch" value={Math.max(0, movieAnalytics.movies_tracked - movieAnalytics.movies_watched)} Icon={Clapperboard} />
                <StatsCard label="Average length" value={movieAnalytics.average_runtime_minutes > 0 ? `${Math.round(movieAnalytics.average_runtime_minutes)}m` : '—'} Icon={Activity} />
                <StatsCard label="This month" value={movieAnalytics.by_month.find((month) => month.month === currentMonth)?.count ?? 0} Icon={Clapperboard} />
              </View>
              {!!movieAnalytics.rewatch_count && <Text style={{ color: c.textSecondary, fontSize: 12 }}>Includes {movieAnalytics.rewatch_count} rewatches · {Math.round((movieAnalytics.rewatch_minutes ?? 0) / 60 * 10) / 10}h revisiting favourites</Text>}

              {(movieAnalytics.longest_movie || movieAnalytics.shortest_movie) && (
                <View style={styles.runtimeExtremesRow}>
                  {movieAnalytics.longest_movie && (
                    <GlassSurface radius={14} style={[styles.longestMovieRow, styles.runtimeExtremeCard]}>
                      <Text style={[styles.longestMovieLabel, { color: c.textSecondary }]}>Longest watched</Text>
                      <Text style={[styles.longestMovieValue, { color: c.textPrimary }]} numberOfLines={1}>
                        {movieAnalytics.longest_movie.title} · {movieAnalytics.longest_movie.runtime_minutes}m
                      </Text>
                    </GlassSurface>
                  )}
                  {movieAnalytics.shortest_movie && (
                    <GlassSurface radius={14} style={[styles.longestMovieRow, styles.runtimeExtremeCard]}>
                      <Text style={[styles.longestMovieLabel, { color: c.textSecondary }]}>Shortest watched</Text>
                      <Text style={[styles.longestMovieValue, { color: c.textPrimary }]} numberOfLines={1}>
                        {movieAnalytics.shortest_movie.title} · {movieAnalytics.shortest_movie.runtime_minutes}m
                      </Text>
                    </GlassSurface>
                  )}
                </View>
              )}

              {movieAnalytics.rated_count > 0 && (
                <GlassSurface radius={14} style={styles.longestMovieRow}>
                  <Text style={[styles.longestMovieLabel, { color: c.textSecondary }]}>Average rating</Text>
                  <Text style={[styles.longestMovieValue, { color: c.textPrimary }]}>
                    ★ {movieAnalytics.average_rating?.toFixed(1)} · {movieAnalytics.rated_count} rated
                  </Text>
                </GlassSurface>
              )}

              {movieAnalytics.top_genres.length > 0 && <GenreChart data={movieAnalytics.top_genres} />}

              {movieAnalytics.by_language.length > 0 && (
                <GenreChart
                  title="By Language"
                  maxItems={10}
                  data={movieAnalytics.by_language.map((l) => ({
                    genre: languageDisplayName(l.language),
                    percentage: l.percentage,
                  }))}
                />
              )}

              {movieAnalytics.rated_count > 0 && (
                <GenreChart
                  title="Ratings"
                  maxItems={10}
                  data={[...movieAnalytics.rating_distribution].reverse().map((r) => ({
                    genre: `★ ${r.rating}`,
                    percentage:
                      movieAnalytics.rated_count > 0
                        ? Math.round((r.count / movieAnalytics.rated_count) * 1000) / 10
                        : 0,
                  }))}
                />
              )}

              {movieAnalytics.by_decade.length > 0 && (
                <GlassSurface radius={16} style={styles.decadeCard}>
                  <Text style={[styles.decadeTitle, { color: c.textPrimary }]}>By Decade</Text>
                  {movieAnalytics.by_decade.map((d) => (
                    <View key={d.decade} style={styles.decadeRow}>
                      <Text style={[styles.decadeLabel, { color: c.textSecondary }]}>{d.decade}</Text>
                      <Text style={[styles.decadeCount, { color: c.accentInk }]}>{d.count}</Text>
                    </View>
                  ))}
                </GlassSurface>
              )}

              {movieAnalytics.this_year_movies.length > 0 && (
                <HorizontalMediaList
                  title={`Watched in ${year}`}
                  items={movieAnalytics.this_year_movies.map(
                    (m): MediaItem => ({
                      tmdb_id: m.tmdb_id,
                      media_type: 'movie',
                      title: m.title,
                      poster_path: m.poster_path,
                      vote_average: 0,
                    })
                  )}
                />
              )}

              {movieAnalytics.recent_movies.length > 0 && (
                <HorizontalMediaList
                  title="Recent Movies"
                  items={movieAnalytics.recent_movies.map(
                    (m): MediaItem => ({
                      tmdb_id: m.tmdb_id,
                      media_type: 'movie',
                      title: m.title,
                      poster_path: m.poster_path,
                      vote_average: 0,
                    })
                  )}
                />
              )}
            </>
          ) : null
        ) : /* A failed fetch left `dashboard` null while every stat below reads
            `dashboard?.x ?? 0` — rendering a confident-looking all-zero
            dashboard with no indication anything went wrong. Same silent-
            failure class fixed on achievements.tsx/statistics.tsx; show a
            real retry card instead of a fabricated "0 episodes, 0 shows". */
        analyticsError && !dashboard && !statistics && !isLoading ? (
          <ErrorState
            message={analyticsError}
            onRetry={loadAll}
          />
        ) : segment === 'all' ? (
          <>
            <GlassSurface radius={20} level={2} style={[styles.heroCard, { borderColor: c.accentDim }]}>
              <AmbientGlow size={260} />
              <Text style={[styles.heroValue, { color: c.accentInk }]} numberOfLines={1} adjustsFontSizeToFit>
                {Math.floor(totalMinutes / 60)}h
              </Text>
              <Text style={[styles.heroUnit, { color: c.textSecondary }]}>watched in total</Text>
              {statistics && (
                <>
                  <View style={[styles.heroDivider, { backgroundColor: c.hairline }]} />
                  <View style={styles.heroThirds}>
                    {([
                      [formatRuntime(Math.round(statistics.watch_time.avg_minutes_per_day)) || '0m', 'a day'],
                      [formatRuntime(Math.round(statistics.watch_time.avg_minutes_per_week)) || '0m', 'a week'],
                      [statistics.most_watched_day ?? '—', 'busiest day'],
                    ] as const).map(([value, label]) => (
                      <View key={label} style={styles.heroThird}>
                        <Text style={[styles.heroThirdValue, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
                        <Text style={[styles.heroThirdLabel, { color: c.textSecondary }]} numberOfLines={1}>{label}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </GlassSurface>

            {quickRows}
            {statistics && <EpisodesChart statistics={statistics} />}

            {statistics && statistics.top_shows.length > 0 && (
              <GlassSurface radius={16} style={styles.chartCard}>
                <Text style={[styles.chartTitle, { color: c.textPrimary }]}>Top shows</Text>
                {statistics.top_shows.map((show, index) => (
                  <PressableScale key={show.tmdb_id} onPress={() => router.push(`/show/${show.tmdb_id}`)} style={styles.topRow}>
                    <Text style={[styles.topRank, { color: c.accentInk }]}>{index + 1}</Text>
                    <Image source={show.poster_path ? { uri: `https://image.tmdb.org/t/p/w92${show.poster_path}` } : undefined}
                      style={[styles.topPoster, { backgroundColor: c.bgElevated }]} contentFit="cover" cachePolicy="memory-disk" />
                    <Text style={[styles.topTitle, { color: c.textPrimary }]} numberOfLines={2}>{show.title}</Text>
                    <Text style={[styles.topCount, { color: c.textSecondary }]}>{show.episodes_watched} eps</Text>
                  </PressableScale>
                ))}
              </GlassSurface>
            )}

            {streakAndRings}
            {heatmap.length > 0 && <WatchHeatmap data={heatmap} />}
          </>
        ) : (
          <>
            {/* Hero stat */}
            <GlassSurface radius={20} level={2} style={[styles.heroCard, { borderColor: c.accentDim }]}>
              <AmbientGlow size={260} />
              <Text style={[styles.heroValue, { color: c.accentInk }]}>{totalHoursWhole}</Text>
              <View style={styles.heroUnitRow}>
                <Text style={[styles.heroUnit, monoLabelStyle, { color: c.textSecondary }]}>hours watched</Text>
                {hoursTrend && (
                  <TrendChip direction={hoursTrend.direction} label={hoursTrend.label} />
                )}
              </View>
              <View style={[styles.heroDivider, { backgroundColor: c.hairline }]} />
              <View style={styles.heroSubStats}>
                <View style={styles.heroSubStat}>
                  <Text style={[styles.heroSubValue, { color: c.textPrimary }]}>{dashboard?.total_episodes_watched ?? 0}</Text>
                  <Text style={[styles.heroSubLabel, monoLabelStyle, { color: c.textTertiary }]}>Episodes</Text>
                </View>
                <View style={styles.heroSubStat}>
                  <Text style={[styles.heroSubValue, { color: c.textPrimary }]}>{dashboard?.total_shows_tracked ?? 0}</Text>
                  <Text style={[styles.heroSubLabel, monoLabelStyle, { color: c.textTertiary }]}>Shows</Text>
                </View>
                <View style={styles.heroSubStat}>
                  <Text style={[styles.heroSubValue, { color: c.textPrimary }]}>{dashboard?.badges_earned ?? 0}</Text>
                  <Text style={[styles.heroSubLabel, monoLabelStyle, { color: c.textTertiary }]}>Badges</Text>
                </View>
              </View>
            </GlassSurface>

            {/* Time breakdown */}
            <TimeWatchedCard
              days={Math.floor(seriesMinutes / 1440)}
              hours={Math.floor((seriesMinutes % 1440) / 60)}
              minutes={seriesMinutes % 60}
            />

            {/* Genre chart */}
            {genres.length > 0 && <GenreChart data={genres} />}

            {recap.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Month by month</Text>
                {recap.map((item) => <MonthlySummaryCard key={item.month} item={item} />)}
              </>
            )}
          </>
        )}

        {/* Navigation rows */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>More Insights</Text>
        <NavRow label="Achievements & Badges" onPress={() => router.push('/achievements')} />
        <NavRow label="Year in Review" onPress={() => router.push('/year-review')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 48,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 13,
    marginTop: 2,
  },
  segmentWrap: {
    marginTop: 4,
  },
  moviesLoading: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  runtimeExtremesRow: {
    flexDirection: 'row',
    gap: 10,
  },
  // Modifier for longestMovieRow when two cards sit side by side (see
  // runtimeExtremesRow above) — NOT on the base style, which is also used
  // standalone (average rating card) where flex:1 inside the screen's
  // vertical ScrollView content would misbehave (grows to fill remaining
  // scroll height instead of sizing to its own content).
  runtimeExtremeCard: {
    flex: 1,
  },
  longestMovieRow: {
    padding: 16,
    gap: 4,
  },
  longestMovieLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  longestMovieValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  decadeCard: {
    padding: 16,
    gap: 10,
  },
  decadeTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  decadeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  decadeLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  decadeCount: {
    fontSize: 13,
    fontWeight: '800',
  },
  heroCard: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    alignItems: 'center',
    gap: 4,
  },
  heroValue: {
    fontSize: 72,
    fontWeight: '900',
    letterSpacing: -3,
    lineHeight: 76,
  },
  heroUnitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  heroUnit: {
    fontSize: 13,
  },
  heroDivider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  heroSubStats: {
    flexDirection: 'row',
    gap: 32,
  },
  heroSubStat: {
    alignItems: 'center',
    gap: 2,
  },
  heroSubValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  heroSubLabel: {
    fontSize: 10,
  },
  heroThirds: { flexDirection: 'row', alignSelf: 'stretch' },
  heroThird: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  heroThirdValue: { fontSize: 18, fontWeight: '800' },
  heroThirdLabel: { fontSize: 12, fontWeight: '600' },
  chartCard: { padding: 16, gap: 10 },
  chartTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  chartRead: { fontSize: 13, fontWeight: '600' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  topRank: { width: 16, fontSize: 14, fontWeight: '800' },
  topPoster: { width: 32, height: 48, borderRadius: 6 },
  topTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
  topCount: { fontSize: 12, fontWeight: '600' },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  navRowText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
