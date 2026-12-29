// client-mobile/app/(tabs)/movies.tsx
// Glix V2 — Movies Hub
// Dense FlashList of movie rows under two main tabs,
// animated checkmarks identical to Phase 2.5 ShowRow, and
// deferred commits that survive cell recycling.

import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Film, ListChecks } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';

import GlassSurface from '../../components/GlassSurface';
import HaloGlow from '../../components/HaloGlow';
import MoviePosterCard from '../../components/MoviePosterCard';
import ViewToggle from '../../components/ViewToggle';
import { useSwipeUndo } from '../../components/SwipeWatched';
import MovieRow from '../../components/MovieRow';
import PressableScale from '../../components/PressableScale';
import RowSkeleton from '../../components/RowSkeleton';
import { SegmentedControl } from '../../components/SegmentedControl';
import { hasAired } from '../../lib/dateFormat';
import { clearFlashListLayoutCacheOnChange } from '../../lib/flashListLayout';
import { useAppTheme } from '../../lib/theme';
import { MovieWatchlistItem, useWatchStore } from '../../store/watchStore';
import { useLayoutFor } from '../../store/preferencesStore';

// ─── Filter categories ────────────────────────────────────────────────────────

type FilterKey = 'WATCH_NEXT' | 'WATCHED';

const FILTERS: { value: FilterKey; label: string }[] = [
  { value: 'WATCH_NEXT', label: 'Watch next' },
  { value: 'WATCHED', label: 'Watched' },
];

function formatRuntime(minutes: number): string {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function MoviesScreen() {
  const router = useRouter();
  // Scoped selectors, not a bare useWatchStore() — see app/_layout.tsx's note.
  const movieWatchlist = useWatchStore((s) => s.movieWatchlist);
  const isLoadingMovies = useWatchStore((s) => s.isLoadingMovies);
  const error = useWatchStore((s) => s.error);
  const clearError = useWatchStore((s) => s.clearError);
  const fetchMovieWatchlist = useWatchStore((s) => s.fetchMovieWatchlist);
  const toggleMovieWatchState = useWatchStore((s) => s.toggleMovieWatchState);
  const layout = useLayoutFor('movies');
  const { highlightFilter } = useLocalSearchParams<{ highlightFilter?: string }>();
  const { theme } = useAppTheme();
  const c = theme.colors;

  const [filter, setFilter] = useState<FilterKey>('WATCH_NEXT');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const listRef = useRef<FlashListRef<MovieWatchlistItem>>(null);
  const previousLayoutRef = useRef(layout);

  // FlashList v2 retains grid rows' normalized minHeight when it switches to
  // its linear layout manager. Clear that incompatible measurement cache
  // before rendering the new mode; this preserves the list instance rather
  // than remounting it. See lib/flashListLayout.ts.
  if (previousLayoutRef.current !== layout) {
    previousLayoutRef.current = clearFlashListLayoutCacheOnChange(
      previousLayoutRef.current,
      layout,
      listRef
    );
  }

  // Arriving from "Add to Watchlist" (movie detail) passes highlightFilter
  // so the newly added movie's bucket is on-screen immediately.
  useEffect(() => {
    if (highlightFilter && FILTERS.some((f) => f.value === highlightFilter)) {
      setFilter(highlightFilter as FilterKey);
    }
  }, [highlightFilter]);

  useEffect(() => {
    fetchMovieWatchlist();
  }, [fetchMovieWatchlist]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchMovieWatchlist();
    setIsRefreshing(false);
  }, [fetchMovieWatchlist]);

  // Build the FlashList data from the current filter.
  // We keep items in the list until onAnimationComplete fires to avoid jumps.
  const rows = useMemo<MovieWatchlistItem[]>(() => {
    if (filter === 'WATCH_NEXT') return movieWatchlist.watch_next;
    // Client-side re-sort of the already-loaded (and typically short —
    // see MovieWatchlistView's own docstring) watched bucket, by actual
    // watch time rather than the list's default -updated_at order. Cheap
    // enough in a useMemo that it isn't worth a new backend query param
    // on a shared, already-cached endpoint (see cache_keys.py).
    return [...movieWatchlist.watched].sort(
      (a, b) => new Date(b.watched_at ?? 0).getTime() - new Date(a.watched_at ?? 0).getTime()
    );
  }, [movieWatchlist, filter]);

  // Perf fix (same cause/fix as index.tsx's handleCheckPress): closing over
  // the `movieWatchlist` selector value meant this callback's identity was
  // rebuilt on every watchlist mutation, defeating MovieRow/MoviePosterCard's
  // memo() for every visible row on every single tap. Reading
  // watchStore.getState() instead keeps this reference genuinely stable.
  const handleCheckPress = useCallback(
    (movieId: number) => {
      const { movieWatchlist: current } = useWatchStore.getState();
      const item = [...current.watch_next, ...current.watched].find(
        (i) => i.movie.tmdb_id === movieId
      );
      if (!item) return;

      if (item.movie.is_watched) {
        // Un-watching: update immediately, no exit animation needed
        toggleMovieWatchState(movieId);
      }
      // Watching path: handled by onAnimationComplete (see below)
    },
    [toggleMovieWatchState]
  );

  /** Move the movie between buckets after its confirmation feedback. */
  const handleAnimationComplete = useCallback(
    (movieId: number) => {
      toggleMovieWatchState(movieId);
    },
    [toggleMovieWatchState]
  );

  const { offerUndo, undoBar } = useSwipeUndo();
  const swipeMovie = useCallback(async (movieId: number) => {
    const current = useWatchStore.getState();
    const row = current.movieWatchlist.watch_next.find(item => item.movie.tmdb_id === movieId);
    if (!row || row.movie.is_watched || !hasAired(row.movie.release_date)) return;
    if (!await toggleMovieWatchState(movieId)) return;
    const watched = () => useWatchStore.getState().movieWatchlist.watched.find(item => item.movie.tmdb_id === movieId);
    const marked = watched();
    if (!marked?.movie.is_watched) return;
    offerUndo(`${row.movie.title} marked watched`, () => {
      if (watched() === marked) void toggleMovieWatchState(movieId);
    });
  }, [offerUndo, toggleMovieWatchState]);

  const renderItem = useCallback(
    ({ item }: { item: MovieWatchlistItem }) => (
      <MovieRow
        highlightEnabled={filter === 'WATCH_NEXT'}
        movieId={item.movie.tmdb_id}
        title={item.movie.title}
        posterPath={item.movie.poster_path}
        runtimeMinutes={item.movie.runtime_minutes}
        genresString={item.movie.genres_string}
        isWatched={item.movie.is_watched}
        releaseYear={item.movie.release_date?.slice(0, 4)}
        watchedAt={item.watched_at}
        isReleased={hasAired(item.movie.release_date)}
        onSwipeWatched={swipeMovie}
        onCheckPress={handleCheckPress}
        onAnimationComplete={handleAnimationComplete}
      />
    ),
    [handleCheckPress, handleAnimationComplete, filter, swipeMovie]
  );

  const renderGridItem = useCallback(
    ({ item }: { item: MovieWatchlistItem }) => {
      return (
        <MoviePosterCard
          highlightEnabled={filter === 'WATCH_NEXT'}
          movieId={item.movie.tmdb_id}
          title={item.movie.title}
          posterPath={item.movie.poster_path}
          runtime={formatRuntime(item.movie.runtime_minutes)}
          year={item.movie.release_date?.slice(0, 4)}
          subtitle={item.movie.genres_string || undefined}
          ratingBadge={item.movie.vote_average > 0 ? `★ ${item.movie.vote_average.toFixed(1)}` : undefined}
          checkmark={{
            isWatched: item.movie.is_watched,
            disabled: !hasAired(item.movie.release_date) && !item.movie.is_watched,
            onPress: () => toggleMovieWatchState(item.movie.tmdb_id),
          }}
        />
      );
    },
    [toggleMovieWatchState, filter]
  );

  const isEmpty = rows.length === 0 && !isLoadingMovies;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow refreshing={isRefreshing} />
      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Movies</Text>
        <View style={styles.headerRight}>
          <PressableScale
            style={[
              styles.headerIcon,
              { backgroundColor: c.glassFill, borderColor: c.hairline },
            ]}
            onPress={() => router.push('/lists?media=movie' as any)}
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

      {/* ── Main tabs, with list/grid beside them ── */}
      <View style={styles.tabsRow}>
        <View style={styles.tabs}>
          <SegmentedControl large segments={FILTERS} selectedValue={filter} onValueChange={setFilter} />
        </View>
        <ViewToggle scope="movies" box={styles.layoutBtn} />
      </View>

      {/* ── Content ── */}
      {isLoadingMovies && rows.length === 0 ? (
        <RowSkeleton card="ticket" />
      ) : isEmpty ? (
        <View style={styles.centered}>
          <GlassSurface radius={20} style={styles.emptyCard}>
            <Film color={c.textTertiary} size={56} strokeWidth={1.5} />
            <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>
              {filter === 'WATCH_NEXT' ? 'No movies in your queue' : 'No watched movies yet'}
            </Text>
            <Text style={[styles.emptySubtitle, { color: c.textTertiary }]}>
              {filter === 'WATCH_NEXT'
                ? 'Add movies from the Discover tab to build your watch list.'
                : 'Check a movie as watched and it will appear here.'}
            </Text>

            {filter === 'WATCH_NEXT' && (
              <PressableScale
                style={[styles.browseButton, { backgroundColor: c.accentFill }]}
                onPress={() => router.push('/(tabs)/discover')}
              >
                <Text style={[styles.browseButtonText, { color: c.onAccent }]}>Browse All Movies</Text>
              </PressableScale>
            )}
          </GlassSurface>
        </View>
      ) : (
        <FlashList
          // A new tab opens at the top, and a newly watched movie never pushes
          // the list down (see components/LibraryFrame.tsx).
          key={filter}
          maintainVisibleContentPosition={{ disabled: true }}
          ref={listRef}
          // Perf fix (2026-08-07): see the identical note on (tabs)/index.tsx's
          // watchlist FlashList — FlashList v2 handles a numColumns change on
          // its existing layout manager instance, no remount needed.
          data={rows}
          keyExtractor={(item) => String(item.movie.tmdb_id)}
          renderItem={layout === 'grid' ? renderGridItem : renderItem}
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
      {undoBar}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  headerTitle: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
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
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  tabs: { flex: 1 },
  layoutBtn: { width: 50, height: 50 },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 120,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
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
  browseButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
  },
  browseButtonText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
