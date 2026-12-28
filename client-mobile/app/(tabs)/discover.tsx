// client-mobile/app/(tabs)/discover.tsx
// Glix V2 — Discover Hub (Phase 4 Full Rebuild)
// Universal search + segmented TV/Movie feed + filter bottom sheet.

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowUpRight, ChevronRight, Clock3, Film, Search, SlidersHorizontal, Tv, WifiOff, X } from 'lucide-react-native';
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  AnimatedStyle,
  Extrapolation,
  FadeIn,
  FadeOut,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';

import DiscoverFilterSheet, { ACCESS, SORTS } from '../../components/DiscoverFilterSheet';
import GenreGrid from '../../components/GenreGrid';
import GlassBlur from '../../components/GlassBlur';
import GlassSurface from '../../components/GlassSurface';
import HeroCarousel, { type HeroMedia } from '../../components/HeroCarousel';
import HorizontalMediaList, { type PosterSelection } from '../../components/HorizontalMediaList';
import DiscoverPosterPeek from '../../components/DiscoverPosterPeek';
import MediaSkeleton from '../../components/MediaSkeleton';
import PressableScale from '../../components/PressableScale';
import TitlePeekPressable from '../../components/TitlePeekPressable';
import { openDiscoverPeek } from '../../components/QuickPeek';
import { languageDisplayName } from '../../components/LanguageFilterModal';
import { MOVIE_GENRES, TV_GENRES } from '../../lib/genres';
import { SNAP_SPRING, usePrefersReducedMotion } from '../../lib/motion';
import { useWatchStore } from '../../store/watchStore';
import { useScreenActive } from '../../lib/useScreenActive';
import { useAppTheme } from '../../lib/theme';
import { useColdStartHint } from '../../lib/warmup';
import {
  ActiveSegment,
  DiscoverFeedResponse,
  DiscoverFilters,
  DiscoverMediaItem,
  ForYouItem,
  FeedSection,
  hasDiscoverFilters,
  useDiscoverStore,
} from '../../store/discoverStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w342';

// ─── Debounce Hook ─────────────────────────────────────────────────────────────

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

// ─── Animated Segment Control ──────────────────────────────────────────────────

// Real lucide icons — this used to be raw emoji (📺/🎬) in the label
// string, which read as amateurish next to the rest of the app's icon
// language. Reuses the same Tv/Film glyphs as the main bottom tab bar for
// a consistent, premium icon vocabulary.
const SEGMENTS = [
  { value: 'tv' as const, label: 'Shows', Icon: Tv },
  { value: 'movie' as const, label: 'Movies', Icon: Film },
];

function AnimatedSegmentControl({
  value,
  onChange,
}: {
  value: 'tv' | 'movie';
  onChange: (v: 'tv' | 'movie') => void;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { width } = useWindowDimensions();
  const segmentWidth = (width - 44) / 2;
  const indicatorX = useSharedValue(value === 'tv' ? 0 : segmentWidth);

  useEffect(() => {
    indicatorX.value = withSpring(value === 'tv' ? 0 : segmentWidth, SNAP_SPRING);
  }, [value, segmentWidth, indicatorX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  return (
    <View style={[seg.wrapper, { borderColor: c.edgeLight }]}>
      {/* This toggle floats directly over the HeroCarousel backdrop image —
          a translucent wash alone was invisible against a bright photo.
          Same two-layer recipe as LiquidTabBar: blur whatever's behind,
          then a theme tint ON TOP of the blur for real contrast. */}
      <GlassBlur intensity={24} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.heroGlassFill }]} />
      {/* Sliding indicator — solid fill (not a translucent wash), matching
          the same "black icon/text on solid yellow" active-state language
          already established on the bottom tab bar and main SegmentedControl. */}
      <Animated.View
        style={[seg.indicator, { width: segmentWidth, backgroundColor: c.accentFill }, indicatorStyle]}
      />
      {SEGMENTS.map((seg_item) => {
        const isActive = value === seg_item.value;
        return (
          <PressableScale
            key={seg_item.value}
            accessibilityRole="tab"
            accessibilityLabel={seg_item.label}
            accessibilityState={{ selected: isActive }}
            style={[seg.tab, { width: segmentWidth }]}
            onPress={() => {
              if (!isActive) void Haptics.selectionAsync().catch(() => {});
              onChange(seg_item.value);
            }}
          >
            <seg_item.Icon
              color={isActive ? c.onAccent : c.textSecondary}
              size={15}
              strokeWidth={isActive ? 2.5 : 2}
            />
            <Text maxFontSizeMultiplier={1.4} style={[seg.tabText, { color: c.textSecondary }, isActive && { color: c.onAccent }]}>
              {seg_item.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const seg = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    marginHorizontal: 20,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 2,
    minHeight: 50,
    position: 'relative',
    overflow: 'hidden',
  },
  indicator: {
    position: 'absolute',
    top: 2,
    left: 2,
    bottom: 2,
    borderRadius: 11,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    // 50 in total with the wrapper's padding and border, as on the Shows hub.
    minHeight: 46 - StyleSheet.hairlineWidth * 2,
    zIndex: 1,
  },
  tabText: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
});

// ─── Pagination footer (Phase K) ───────────────────────────────────────────────
// Keep the loaded titles visible while fetching the next page.

function LoadMoreFooter({ visible, error, onRetry }: { visible: boolean; error: string | null; onRetry: () => void }) {
  const { theme } = useAppTheme();
  if (!visible && !error) return null;
  return (
    <View style={styles.loadMoreFooter}>
      {visible ? <ActivityIndicator color={theme.colors.accentInk} /> : (
        <>
          <Text accessibilityLiveRegion="polite" style={[styles.errorText, { color: theme.colors.textSecondary }]}>{error}</Text>
          <PressableScale accessibilityRole="button" onPress={onRetry} style={[styles.retryBtn, { minHeight: 48, justifyContent: 'center' }]}>
            <Text style={{ color: theme.colors.accentInk }}>Retry loading more</Text>
          </PressableScale>
        </>
      )}
    </View>
  );
}

// ─── Search and filter results ────────────────────────────────────────────────
function useOpenDiscoverTitle(item: DiscoverMediaItem) {
  const router = useRouter();
  return () => {
    const kind = item.media_type === 'movie' ? 'movie' : 'show';
    router.push({
      pathname: `/${kind}/${item.tmdb_id}` as any,
      params: {
        title: item.title,
        poster_path: item.poster_path || '',
        vote_average: item.vote_average.toString(),
        backdrop_path: item.backdrop_path || '',
        overview: item.overview || '',
      },
    });
  };
}

function titleMetadata(item: Pick<HeroMedia, 'media_type' | 'release_date'>) {
  const kind = item.media_type === 'movie' ? 'Movie' : 'Series';
  return item.release_date ? `${kind} · ${item.release_date.slice(0, 4)}` : kind;
}

function SearchResultRow({ item, onOpen }: { item: DiscoverMediaItem; onOpen: () => void }) {
  const { theme: { colors: c } } = useAppTheme();
  const open = useOpenDiscoverTitle(item);
  return (
    <TitlePeekPressable item={item} row={{ width: styles.rowPoster.width, inset: 4 }} accessibilityRole="button" accessibilityLabel={`${item.title}, ${titleMetadata(item)}`}
      onPress={() => { onOpen(); open(); }} style={[styles.resultRow, { borderBottomColor: c.hairline }]}>
      <Image source={item.poster_path ? `${POSTER_BASE_URL}${item.poster_path}` : undefined}
        recyclingKey={`${item.media_type}-${item.tmdb_id}`} cachePolicy="memory-disk"
        style={[styles.rowPoster, { backgroundColor: c.glassFill }]} />
      <View style={styles.resultCopy}>
        <Text style={[styles.resultTitle, { color: c.textPrimary }]}>{item.title}</Text>
        <Text style={{ color: c.textSecondary }}>{titleMetadata(item)}</Text>
      </View>
      <ChevronRight size={18} color={c.textSecondary} />
    </TitlePeekPressable>
  );
}

function SearchStart({ recent, suggestions, onSelect, onClear }: {
  recent: string[]; suggestions: DiscoverMediaItem[]; onSelect: (query: string) => void; onClear: () => void;
}) {
  const { theme: { colors: c } } = useAppTheme();
  if (!recent.length && !suggestions.length) {
    return <View style={styles.centerState}><Text style={[styles.hintText, { color: c.textSecondary }]}>Start typing to search...</Text></View>;
  }
  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.searchStart}>
      {recent.length > 0 && (
        <View>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.textPrimary }]}>Recent searches</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Clear recent searches" onPress={onClear} style={styles.textControl}>
              <Text style={[styles.cancelText, { color: c.accentInk }]}>Clear</Text>
            </PressableScale>
          </View>
          <View style={[styles.recentList, { borderColor: c.hairline }]}>
            {recent.map((query) => (
              <PressableScale key={query} accessibilityRole="button" onPress={() => onSelect(query)} style={[
                styles.recentRow, { borderBottomColor: c.hairline },
              ]}>
                <Clock3 color={c.textSecondary} size={17} />
                <Text style={[styles.resultCopy, styles.resultTitle, { color: c.textPrimary }]}>{query}</Text>
                <ArrowUpRight color={c.textSecondary} size={16} />
              </PressableScale>
            ))}
          </View>
        </View>
      )}
      {suggestions.length > 0 && (
        <View>
          <Text accessibilityRole="header" style={[styles.sectionTitle, styles.suggestionHeading, { color: c.textPrimary }]}>Try a title</Text>
          <View style={styles.suggestions}>
            {suggestions.map((item) => (
              <PressableScale key={`${item.media_type}-${item.tmdb_id}`} accessibilityRole="button"
                accessibilityLabel={`Search for ${item.title}`} onPress={() => onSelect(item.title)} style={styles.suggestion}>
                <Image source={item.poster_path ? `${POSTER_BASE_URL}${item.poster_path}` : undefined} cachePolicy="memory-disk"
                  style={[styles.suggestionPoster, { backgroundColor: c.glassFill }]} />
                <Text style={[styles.resultTitle, { color: c.textPrimary }]} numberOfLines={2}>{item.title}</Text>
                <Text style={[styles.suggestionMetadata, { color: c.textSecondary }]}>{titleMetadata(item)}</Text>
              </PressableScale>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

function ActiveFilterChips({ segment }: { segment: ActiveSegment }) {
  const { theme: { colors: c } } = useAppTheme();
  const selectedGenreId = useDiscoverStore((s) => s.selectedGenreId);
  const selectedProviderIds = useDiscoverStore((s) => s.selectedProviderIds);
  const providers = useDiscoverStore((s) => s.providerOptions);
  const sortOrder = useDiscoverStore((s) => s.sortOrder);
  const language = useDiscoverStore((s) => s.selectedLanguage);
  const animeOnly = useDiscoverStore((s) => s.animeOnly);
  const monetization = useDiscoverStore((s) => s.monetization);
  const recent = useDiscoverStore((s) => s.recentReleases);
  const { applyFilters, resetFilters } = useDiscoverStore.getState();
  const genre = (segment === 'movie' ? MOVIE_GENRES : TV_GENRES).find((item) => item.id === selectedGenreId);
  const chips: { key: string; label: string; reset: Partial<DiscoverFilters> }[] = [];
  if (selectedGenreId !== null) chips.push({ key: 'genre', label: genre?.name ?? 'Genre', reset: { selectedGenreId: null } });
  if (language) chips.push({ key: 'language', label: languageDisplayName(language), reset: { selectedLanguage: null } });
  if (animeOnly) chips.push({ key: 'anime', label: 'Anime', reset: { animeOnly: false } });
  if (recent) chips.push({ key: 'recent', label: 'New releases', reset: { recentReleases: false } });
  for (const id of selectedProviderIds) {
    chips.push({ key: `provider-${id}`, label: providers.find((provider) => provider.provider_id === id)?.provider_name ?? `Platform ${id}`,
      reset: { selectedProviderIds: selectedProviderIds.filter((current) => current !== id) } });
  }
  if (monetization !== 'flatrate|free|ads') {
    chips.push({ key: 'access', label: ACCESS.find((item) => item.key === monetization)?.label ?? 'Access', reset: { monetization: 'flatrate|free|ads' } });
  }
  if (sortOrder !== 'trending') {
    chips.push({ key: 'sort', label: SORTS.find((item) => item.key === sortOrder)?.label ?? 'Sort', reset: { sortOrder: 'trending' } });
  }
  return (
    <View style={styles.filters}>
      <View style={styles.sectionHeading}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.textPrimary }]}>Applied filters</Text>
        <PressableScale accessibilityRole="button" onPress={resetFilters} style={styles.textControl}>
          <Text style={[styles.cancelText, { color: c.accentInk }]}>Clear all</Text>
        </PressableScale>
      </View>
      <View style={styles.chips}>
        {chips.map(({ key, label, reset }) => (
          <PressableScale key={key} accessibilityRole="button" accessibilityLabel={`Remove ${label} filter`}
            onPress={() => applyFilters(reset)} style={[styles.chip, { backgroundColor: c.accentDim, borderColor: c.hairline }]}>
            <Text style={[styles.chipText, { color: c.textPrimary }]}>{label}</Text>
            <X color={c.accentInk} size={14} />
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

function FilterResultCard({ item }: { item: DiscoverMediaItem }) {
  const open = useOpenDiscoverTitle(item);
  const { theme: { colors: c } } = useAppTheme();
  const reducedMotion = usePrefersReducedMotion();
  const { fontScale } = useWindowDimensions();
  return (
    <TitlePeekPressable item={item} accessibilityRole="button" accessibilityLabel={`${item.title}, ${titleMetadata(item)}`} onPress={open} style={styles.matchCard}>
      <Image source={item.poster_path ? `${POSTER_BASE_URL}${item.poster_path}` : undefined}
        style={[styles.suggestionPoster, { backgroundColor: c.glassFill }]} contentFit="cover" transition={reducedMotion ? 0 : 200}
        recyclingKey={`${item.media_type}-${item.tmdb_id}`} cachePolicy="memory-disk" />
      {/* Reserve two lines so a short title cannot leave a hole in the grid. */}
      <Text style={[styles.matchTitle, { color: c.textPrimary, minHeight: 36 * fontScale }]} numberOfLines={2}>
        {item.title}
      </Text>
      <Text style={[styles.suggestionMetadata, { color: c.textSecondary }]} numberOfLines={1}>{titleMetadata(item)}</Text>
    </TitlePeekPressable>
  );
}

// ─── Search Header (Phase 83 perf) ─────────────────────────────────────────────
// Split out of DiscoverScreen's render so a searchQuery keystroke — which
// only this subtree needs to reflect — doesn't force React to re-diff
// DiscoverFeedBody's sibling subtree too. Not memoized: it's supposed to
// re-render on every keystroke, that's what shows the typed text.

interface DiscoverSearchHeaderProps {
  headerBlurStyle: AnimatedStyle<ViewStyle>;
  inputRef: React.RefObject<TextInput | null>;
  isSearchActive: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSearchFocus: () => void;
  onClearSearch: () => void;
  onCancelSearch: () => void;
  onSubmitSearch: () => void;
  filterSheetVisible: boolean;
  filterActive: boolean;
  onToggleFilterSheet: () => void;
  activeSegment: ActiveSegment;
  onSegmentChange: (segment: ActiveSegment) => void;
  /** Device status-bar inset (`useSafeAreaInsets().top`) — the header is
   *  `position: 'absolute'` at the screen root (see `headerContainer` below)
   *  so it can float over the full-bleed hero, which means it's no longer
   *  inside anything that reserves the status-bar area for it. Padding by
   *  this value keeps the search bar clear of the status bar without
   *  clipping the hero behind it — a `SafeAreaView` here would do the same
   *  padding but ALSO paint over the hero with the screen background color,
   *  which is exactly the opaque strip a full-bleed hero is meant to not have. */
  topInset: number;
  /** Reports the header's own rendered height (status bar inset + search
   *  row + segment control) once measured, so the screen can size the
   *  search/filtered result grids' top clearance to the header's REAL
   *  height instead of a hardcoded guess — see this screen's own
   *  `headerHeight` state for the full story. */
  onHeightChange: (height: number) => void;
}

function SearchControlGlass({ tint, fill }: { tint: 'dark' | 'light'; fill: string }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pillClip]}>
      <GlassBlur intensity={24} tint={tint} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
    </View>
  );
}

function DiscoverSearchHeader({
  headerBlurStyle,
  topInset,
  onHeightChange,
  inputRef,
  isSearchActive,
  searchQuery,
  onSearchChange,
  onSearchFocus,
  onClearSearch,
  onCancelSearch,
  onSubmitSearch,
  filterSheetVisible,
  filterActive,
  onToggleFilterSheet,
  activeSegment,
  onSegmentChange,
}: DiscoverSearchHeaderProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const reducedMotion = usePrefersReducedMotion();

  return (
    <View
      style={styles.headerContainer}
      pointerEvents="box-none"
      onLayout={(e) => onHeightChange(e.nativeEvent.layout.height)}
    >
      {/* Blur background (fades in on scroll), dark theme only. In light its
          fill is 88% paper, which read as an opaque white strip across the
          top once you scrolled (2026-12-01). Light keeps just the pills
          below, each with its own glass (blur + heroGlassFill). */}
      {theme.name === 'dark' && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, headerBlurStyle]}>
          <GlassBlur intensity={80} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.glassFill }]} />
          <View style={[styles.headerBorder, { backgroundColor: c.hairline }]} />
        </Animated.View>
      )}

      {/* Full-bleed hero (Discover redesign): this header floats at the
          screen's top edge, `position: 'absolute'`, with the hero rendering
          full-bleed behind it (see DiscoverScreen's `scrollContent`, which no
          longer reserves a paddingTop gap for this header). A `SafeAreaView`
          here would paint the status-bar strip with the screen background
          color — exactly the opaque band a full-bleed hero shouldn't have —
          so this is a plain View padded by the real inset instead. */}
      <View style={[styles.controlForeground, { paddingTop: topInset }]}>
        {(isSearchActive || filterActive) && (
          <Text accessibilityRole="header" style={[styles.discoverTitle, { color: c.textPrimary }]}>Discover</Text>
        )}
        {/* Search Row */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBar,
              { borderColor: c.hairline },
              isSearchActive && { borderColor: c.accentInk },
            ]}
          >
            <SearchControlGlass tint={theme.blurTint} fill={c.heroGlassFill} />
            <View style={[styles.controlForeground, styles.searchContents]}>
              <Search size={18} color={c.textSecondary} />
              <TextInput
                ref={inputRef}
                accessibilityLabel="Search shows and movies"
                style={[styles.searchInput, { color: c.textPrimary }]}
                placeholder="Search shows and movies…"
                placeholderTextColor={c.textSecondary}
                value={searchQuery}
                onChangeText={onSearchChange}
                onFocus={onSearchFocus}
                onSubmitEditing={onSubmitSearch}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
              />
              {searchQuery.length > 0 && (
                <PressableScale
                  onPress={onClearSearch}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search input"
                >
                  <X color={c.textSecondary} size={16} strokeWidth={2.5} />
                </PressableScale>
              )}
            </View>
          </View>

          {/* Filter Button */}
          {!isSearchActive && (
            <PressableScale
              style={[
                styles.filterBtn,
                { borderColor: c.hairline },
                (filterSheetVisible || filterActive) && { borderColor: c.accentInk },
              ]}
              onPress={onToggleFilterSheet}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Filter and sort"
              accessibilityState={{ selected: filterSheetVisible || filterActive }}
            >
              <SearchControlGlass
                tint={theme.blurTint}
                fill={filterSheetVisible || filterActive ? c.accentDim : c.heroGlassFill}
              />
              <View style={styles.controlForeground}>
                <SlidersHorizontal
                  color={filterSheetVisible || filterActive ? c.accentInk : c.textSecondary}
                  size={18}
                  strokeWidth={2}
                />
              </View>
              {/* A filter is applied but the sheet is closed — without
                  this dot there was no way to tell a filter was active
                  once you dismissed the sheet. */}
              {filterActive && !filterSheetVisible && (
                <View style={[styles.filterBadge, { backgroundColor: c.accentFill }]} />
              )}
            </PressableScale>
          )}

          {/* Cancel button */}
          {isSearchActive && (
            <PressableScale accessibilityRole="button" onPress={onCancelSearch} style={styles.textControl}>
              <Text style={[styles.cancelText, { color: c.accentInk }]}>Cancel</Text>
            </PressableScale>
          )}
        </View>

        {/* Segment control (hidden during search) */}
        {!isSearchActive && (
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(150)} exiting={reducedMotion ? undefined : FadeOut.duration(100)} style={styles.segmentWrapper}>
            <AnimatedSegmentControl value={activeSegment} onChange={onSegmentChange} />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

// ─── Feed Body (Phase 83 perf) ─────────────────────────────────────────────────
// Only mounted when neither search nor a filter is active. Memoized because
// its props (this segment's feed/For You data, isLoadingFeed, feedError)
// are stable across everything DiscoverSearchHeader re-renders for — a
// keystroke, opening the filter sheet — so the memo actually holds and this
// subtree (HeroCarousel + N HorizontalMediaLists + GenreGrid, each already
// memoized on its own props too) skips re-rendering along with it.
// handleRefresh/handleRetryFeed are passed down as useCallback-stable
// references from DiscoverScreen specifically so this memo isn't defeated
// by a fresh closure identity every render.

// C13 stale-while-revalidate: a persisted feed snapshot older than this is
// shown immediately (never a blank/spinner cold start) but flagged as
// possibly out of date while the background revalidation it always gets
// on mount (discoverStore's hasFetchedFeed session guard) is still in
// flight — rather than silently presenting week-old "Trending" as current.
const STALE_FEED_THRESHOLD_MS = 30 * 60 * 1000;

interface DiscoverFeedBodyProps {
  activeSegment: ActiveSegment;
  currentFeed: DiscoverFeedResponse | null;
  feedFetchedAt: number | null;
  forYouItems: ForYouItem[];
  forYouError: string | null;
  onRetryForYou: () => void;
  isLoadingFeed: boolean;
  feedError: string | null;
  isWakingBackend: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  scrollHandler: ReturnType<typeof useAnimatedScrollHandler>;
  onSelectGenre: (genreId: number) => void;
  onRetry: () => void;
  /** Measured height of the floating header (see DiscoverScreen's
   *  `headerHeight` state) — a plain number, not a ref/animated value, so
   *  this memo boundary still holds for everything else. Used only to
   *  offset the pull-to-refresh spinner below the header; the hero itself
   *  intentionally renders full-bleed BEHIND the header, unaffected by this
   *  value. */
  headerHeight: number;
  releases: FeedSection | null;
  releasesError: string | null;
  onRetryReleases: () => void;
}

function DiscoverFeedBodyComponent({
  activeSegment,
  currentFeed,
  feedFetchedAt,
  forYouItems,
  forYouError,
  onRetryForYou,
  isLoadingFeed,
  feedError,
  isWakingBackend,
  isRefreshing,
  onRefresh,
  scrollHandler,
  onSelectGenre,
  onRetry,
  headerHeight,
  releases,
  releasesError,
  onRetryReleases,
}: DiscoverFeedBodyProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [peekOpen, setPeekOpen] = useState(false);
  const [selection, setSelection] = useState<PosterSelection | null>(null);
  const showPoster = useCallback((poster: PosterSelection) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSelection(poster);
  }, []);
  const handleQuickPeek = useCallback((item: HeroMedia, onDetails: () => void) => {
    const opened = openDiscoverPeek({
      kind: item.media_type === 'movie' ? 'movie' : 'show',
      tmdbId: item.tmdb_id,
      title: item.title,
      subtitle: titleMetadata(item),
      posterPath: item.poster_path ?? null,
    }, {
      overview: item.overview,
      backdropPath: item.backdrop_path,
      onDetails,
      onClose: () => setPeekOpen(false),
    });
    if (opened) setPeekOpen(true);
  }, []);

  const isRevalidatingStaleSnapshot =
    isLoadingFeed &&
    currentFeed !== null &&
    feedFetchedAt !== null &&
    Date.now() - feedFetchedAt > STALE_FEED_THRESHOLD_MS;

  if (isLoadingFeed && !currentFeed) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: headerHeight, justifyContent: 'flex-start' }]}>
        <MediaSkeleton hero />
        {isWakingBackend && (
          <Text style={[styles.wakingText, { color: c.textTertiary }]}>
            Waking up the server — this can take up to a minute.
          </Text>
        )}
      </View>
    );
  }

  if (feedError && !currentFeed) {
    return (
      <View style={styles.errorContainer}>
        <GlassSurface radius={18} style={styles.errorCard}>
          <WifiOff color={c.textTertiary} size={32} strokeWidth={1.5} />
          <Text style={[styles.errorText, { color: c.textSecondary }]}>{feedError}</Text>
          <PressableScale
            style={[styles.retryBtn, { backgroundColor: c.accentDim, borderColor: c.accentInk }]}
            onPress={onRetry}
          >
            <Text style={[styles.retryText, { color: c.accentInk }]}>Retry</Text>
          </PressableScale>
        </GlassSurface>
      </View>
    );
  }

  return (
    <>
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      onScroll={scrollHandler}
      scrollEventThrottle={16}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={onRefresh}
          tintColor={c.accentInk}
          // Was a hardcoded 120 tuned to the old paddingTop:130 header
          // clearance — the hero is now full-bleed behind the header
          // (scrollContent no longer reserves that gap), so the pull spinner
          // needs the header's real measured height instead, or it renders
          // under the floating header instead of below it.
          progressViewOffset={headerHeight}
        />
      }
    >
      {/* A cached feed is showing, so the full error card is skipped; still say the refresh failed. */}
      {feedError && <PressableScale accessibilityRole="button" onPress={onRetry} style={{ padding: 20 }}><Text style={{ color: c.textSecondary }}>Couldn't refresh. Tap to retry.</Text></PressableScale>}
      {isRevalidatingStaleSnapshot && (
        <View style={styles.updatingBadge}>
          <ActivityIndicator size="small" color={c.textTertiary} />
          <Text style={[styles.updatingText, { color: c.textTertiary }]}>Updating…</Text>
        </View>
      )}

      {/* Hero Carousel */}
      {currentFeed?.hero && currentFeed.hero.length > 0 && (
        <HeroCarousel items={currentFeed.hero} onQuickPeek={handleQuickPeek} pauseAutoplay={peekOpen || !!selection} />
      )}

      {/* For You — cross-library recommendations, scoped to the active
          tv/movie segment (2026-07-31: previously mixed both media types
          into one shared list regardless of segment). */}
      {forYouItems.length > 0 && (
        <View style={currentFeed?.hero?.length ? styles.forYouOverHero : undefined}>
          <HorizontalMediaList title="For You" items={forYouItems} edgeFade={false} onPeek={showPoster} />
        </View>
      )}
      {forYouError && forYouItems.length === 0 && <PressableScale accessibilityRole="button" onPress={onRetryForYou} style={{ padding: 20 }}><Text style={{ color: c.textSecondary }}>Recommendations unavailable. Tap to retry.</Text></PressableScale>}

      {releases && <HorizontalMediaList look="wide" title={releases.title} subtitle={`${releases.subtitle}${releases.is_stale ? ' · Saved results' : ''}`} items={releases.items} onPeek={showPoster} />}
      {!!releases && (releases.sources?.some((source) => source !== 'tmdb') || releases.items.some((item) => item.providers?.length)) && <View style={{ flexDirection: 'row', paddingHorizontal: 20, gap: 12 }}>
        {(releases.sources ?? []).filter((source) => source !== 'tmdb').map((source) => <PressableScale key={source}
          accessibilityRole="link" accessibilityLabel={`Data source: ${source === 'tvmaze' ? 'TVmaze' : 'Watchmode'}`}
          style={{ minHeight: 48, justifyContent: 'center' }}
          onPress={() => { void Linking.openURL(source === 'tvmaze' ? 'https://www.tvmaze.com' : 'https://www.watchmode.com').catch(() => {}); }}>
          <Text style={{ fontSize: 11, color: c.textTertiary }}>Data: {source === 'tvmaze' ? 'TVmaze' : 'Watchmode'}</Text>
        </PressableScale>)}
        {/* TMDB's terms require crediting JustWatch for the platform tiles (2026-12-04). */}
        {releases.items.some((item) => item.providers?.length) && <PressableScale
          accessibilityRole="link" accessibilityLabel="Streaming data: JustWatch"
          style={{ minHeight: 48, justifyContent: 'center' }}
          onPress={() => { void Linking.openURL('https://www.justwatch.com').catch(() => {}); }}>
          <Text style={{ fontSize: 11, color: c.textTertiary }}>Streaming data: JustWatch</Text>
        </PressableScale>}
      </View>}
      {releasesError && <PressableScale accessibilityRole="button" onPress={onRetryReleases} style={{ padding: 20 }}><Text style={{ color: c.textSecondary }}>Streaming releases unavailable. Tap to retry.</Text></PressableScale>}

      {/* Sections */}
      <View style={styles.feedContent}>
        {currentFeed?.sections?.map((section) => {
          // The week's trending list. The server keeps its old title for older apps.
          const top = section.id.startsWith('trending_');
          return (
            <HorizontalMediaList key={section.id} look={top ? 'rank' : 'poster'} title={top ? 'Top 10 this week' : section.title}
              items={section.items} onPeek={showPoster} />
          );
        })}

        {/* Genre Grid */}
        <GenreGrid activeSegment={activeSegment} onSelectGenre={onSelectGenre} />
      </View>
    </Animated.ScrollView>
    {selection && (
      <DiscoverPosterPeek selection={selection} metadata={titleMetadata(selection.item)} onClose={() => setSelection(null)} />
    )}
    </>
  );
}

const DiscoverFeedBody = React.memo(DiscoverFeedBodyComponent);

// ─── Main Screen ───────────────────────────────────────────────────────────────

export default function DiscoverScreen() {
  // House rule (Phase 83 perf): one atomic selector per STATE field below
  // (so a change to one field doesn't re-render for a change to another),
  // a single getState() destructure for ACTIONS (their identities never
  // change, so individually subscribing to all 11 of them — the previous
  // shape — bought nothing but 11 dead subscriptions), and no store getter
  // called mid-render. isFilterActive() used to be called directly here,
  // which reads via get() and therefore never subscribes to anything —
  // filterActive only actually updated when some unrelated field's own
  // subscription happened to force a re-render along with it. Replaced
  // with a real derived-boolean selector below; Object.is gives correct
  // memoization for a primitive return with no useShallow needed.
  const activeSegment = useDiscoverStore((s) => s.activeSegment);
  const searchQuery = useDiscoverStore((s) => s.searchQuery);
  const filterSheetVisible = useDiscoverStore((s) => s.filterSheetVisible);
  const feedData = useDiscoverStore((s) => s.feedData);
  const feedFetchedAt = useDiscoverStore((s) => s.feedFetchedAt);
  const isLoadingFeed = useDiscoverStore((s) => s.isLoadingFeed);
  const feedError = useDiscoverStore((s) => s.feedError);
  const forYouError = useDiscoverStore((s) => s.forYouError);
  const searchResults = useDiscoverStore((s) => s.searchResults);
  const isSearching = useDiscoverStore((s) => s.isSearching);
  const isLoadingMoreSearch = useDiscoverStore((s) => s.isLoadingMoreSearch);
  const filteredResults = useDiscoverStore((s) => s.filteredResults);
  const isLoadingFiltered = useDiscoverStore((s) => s.isLoadingFiltered);
  const isLoadingMoreFiltered = useDiscoverStore((s) => s.isLoadingMoreFiltered);
  const filteredError = useDiscoverStore((s) => s.filteredError);
  const filteredNextPageError = useDiscoverStore((s) => s.filteredNextPageError);
  const filteredPage = useDiscoverStore((s) => s.filteredPage);
  const filteredTotalPages = useDiscoverStore((s) => s.filteredTotalPages);
  const forYou = useDiscoverStore((s) => s.forYou);
  const filterActive = useDiscoverStore(hasDiscoverFilters);
  const releases = useDiscoverStore((s) => s.releases[activeSegment]);
  const releasesError = useDiscoverStore((s) => s.releasesError);
  const searchError = useDiscoverStore((s) => s.searchError);
  const searchNextPageError = useDiscoverStore((s) => s.searchNextPageError);
  const recentSearches = useDiscoverStore((s) => s.recentSearches);


  const {
    setActiveSegment,
    setSearchQuery,
    toggleFilterSheet,
    fetchFeed,
    fetchReleases,
    loadMoreSearchResults,
    runSearch,
    clearSearch,
    rememberSearch,
    clearRecentSearches,
    loadMoreFilteredResults,
    setSelectedGenreId,
    fetchGenreCovers,
    fetchForYou,
  } = useDiscoverStore.getState();

  const { theme } = useAppTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  // Show the cold-start hint only when no persisted feed is available.
  const isWakingBackend = useColdStartHint(isLoadingFeed && !feedData[activeSegment]);

  const screenActive = useScreenActive();
  const watchVersion = useWatchStore((state) => state.analyticsDirtyAt);
  const inputRef = useRef<TextInput>(null);
  const [isSearchActive, setIsSearchActive] = useState(() => searchQuery.trim().length > 0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Full-bleed hero redesign: the search/filtered result grids (unlike the
  // hero feed) need to clear the floating header's REAL height, which
  // varies by device (status bar inset) and isn't knowable until the header
  // actually lays out. Seeded to a close-enough estimate
  // (insets.top + search row ~52px + segment row ~50px + spacing ~12px) so
  // the very first frame doesn't render with a visible jump once the header
  // reports its real measured height via onLayout.
  const [headerHeight, setHeaderHeight] = useState(() => insets.top + 114);

  // Debounce the search query — hit API 400ms after user stops typing
  const debouncedQuery = useDebounce(searchQuery, 400);

  const scrollY = useSharedValue(0);

  // ── Effects ────────────────────────────────────────────────────────────────

  // Initial feed, releases and genre covers for whichever segment is
  // actually active when this screen first mounts — not hardcoded to 'tv'.
  // A remount while the selected segment is already 'movie'
  // (e.g. detachInactiveScreens reclaiming this screen under memory
  // pressure, then Discover getting focused again) used to still kick off
  // a 'tv' fetch nobody asked for while the segment actually on screen got
  // nothing. Captured once via ref — every *subsequent* segment switch
  // already goes through setActiveSegment (discoverStore.ts), which fetches
  // all three itself; this effect only needs to cover the very first mount.
  const initialSegmentRef = useRef(activeSegment);
  useEffect(() => {
    const segment = initialSegmentRef.current;
    fetchFeed(segment);
    fetchGenreCovers(segment);
    fetchReleases(segment);
  }, []);

  useEffect(() => {
    if (!screenActive || filterActive || isSearchActive) return;
    void fetchForYou(activeSegment, { watchVersion });
  }, [screenActive, filterActive, isSearchActive, activeSegment, watchVersion, fetchForYou]);

  // Run search when debounced query changes
  useEffect(() => {
    if (isSearchActive && debouncedQuery === searchQuery && debouncedQuery.trim()) {
      void runSearch(debouncedQuery);
    }
  }, [debouncedQuery, searchQuery, isSearchActive, runSearch]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleSegmentChange = useCallback(
    (seg: 'tv' | 'movie') => {
      setActiveSegment(seg);
    },
    [setActiveSegment]
  );

  const handleSearchFocus = () => {
    setIsSearchActive(true);
  };

  const handleCancelSearch = () => {
    clearSearch();
    setIsSearchActive(false);
    inputRef.current?.blur();
  };

  const handleSelectSearch = (title: string) => {
    rememberSearch(title);
    setSearchQuery(title);
    inputRef.current?.blur();
  };

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.all([fetchFeed(activeSegment, true), fetchReleases(activeSegment, true), fetchForYou(activeSegment, { watchVersion, force: true })]);
    setIsRefreshing(false);
  }, [activeSegment, fetchFeed, fetchReleases, fetchForYou, watchVersion]);

  // Stable identity (not an inline arrow in the JSX below) so DiscoverFeedBody's
  // React.memo actually holds when the parent re-renders for an unrelated
  // reason (e.g. the filter sheet opening over the feed).
  const handleRetryFeed = useCallback(() => {
    void fetchFeed(activeSegment, true);
  }, [activeSegment, fetchFeed]);
  const handleRetryReleases = useCallback(() => { void fetchReleases(activeSegment, true); }, [activeSegment, fetchReleases]);
  const handleRetryForYou = useCallback(() => {
    void fetchForYou(activeSegment, { watchVersion, force: true });
  }, [activeSegment, fetchForYou, watchVersion]);

  // ── Animated styles ────────────────────────────────────────────────────────

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const headerBlurStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 80], [0, 1], Extrapolation.CLAMP),
  }));

  // ── Render: data ────────────────────────────────────────────────────────────

  const currentFeed = feedData[activeSegment];
  const otherFeed = feedData[activeSegment === 'tv' ? 'movie' : 'tv'];
  const suggestions: DiscoverMediaItem[] = [];
  if (isSearchActive && !searchQuery.trim()) {
    const [featured, ...more] = currentFeed?.hero ?? [];
    const candidates = [featured, otherFeed?.hero[0], ...more, ...(otherFeed?.hero.slice(1) ?? [])];
    for (const item of candidates) {
      if (item && !suggestions.some((candidate) => candidate.title === item.title)) suggestions.push(item);
      if (suggestions.length === 3) break;
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      {/* ── Sticky Header ─────────────────────────────────────────────────── */}
      <DiscoverSearchHeader
        headerBlurStyle={headerBlurStyle}
        inputRef={inputRef}
        isSearchActive={isSearchActive}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchFocus={handleSearchFocus}
        onClearSearch={clearSearch}
        onCancelSearch={handleCancelSearch}
        onSubmitSearch={() => rememberSearch(searchQuery)}
        filterSheetVisible={filterSheetVisible}
        filterActive={filterActive}
        onToggleFilterSheet={toggleFilterSheet}
        activeSegment={activeSegment}
        onSegmentChange={handleSegmentChange}
        topInset={insets.top}
        onHeightChange={setHeaderHeight}
      />

      {/* ── Body ──────────────────────────────────────────────────────────── */}

      {isSearchActive ? (
        // ── Search Results ─────────────────────────────────────────────────
        <View style={[styles.searchResults, { marginTop: headerHeight }]}>
          {isSearching ? (
              <MediaSkeleton />
          ) : searchError ? (
            <View style={styles.centerState}>
              <Text style={{ color: c.textSecondary }}>{searchError}</Text>
              <PressableScale accessibilityRole="button" onPress={() => void runSearch(searchQuery)} style={styles.retryBtn}><Text style={{ color: c.accentInk }}>Retry search</Text></PressableScale>
            </View>
          ) : searchResults.length > 0 ? (
            <FlashList
              // Keep the row list's layout cache separate from the filter grid.
              key="search-rows"
              data={searchResults}
              keyExtractor={(item) => `${item.media_type}-${item.tmdb_id}`}
              contentContainerStyle={styles.searchGrid}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              renderItem={({ item }) => <SearchResultRow item={item} onOpen={() => rememberSearch(searchQuery)} />}
              onEndReached={() => void loadMoreSearchResults()}
              onEndReachedThreshold={0.5}
              ListFooterComponent={<LoadMoreFooter visible={isLoadingMoreSearch} error={searchNextPageError} onRetry={() => void loadMoreSearchResults(true)} />}
            />
          ) : searchQuery.trim().length > 0 ? (
            <View style={styles.centerState}>
              <Text accessibilityLiveRegion="polite" style={[styles.emptyText, { color: c.textSecondary }]}>
                No results for "{searchQuery.trim()}"
              </Text>
              <PressableScale accessibilityRole="button" onPress={clearSearch} style={styles.textControl}>
                <Text style={[styles.cancelText, { color: c.accentInk }]}>Clear search</Text>
              </PressableScale>
            </View>
          ) : (
            <SearchStart recent={recentSearches} suggestions={suggestions} onSelect={handleSelectSearch} onClear={clearRecentSearches} />
          )}
        </View>
      ) : filterActive ? (
        <View style={[styles.searchResults, { marginTop: headerHeight }]}>
          <FlashList
            key="filtered-grid"
            data={filteredResults}
            keyExtractor={(item) => `${item.media_type}-${item.tmdb_id}`}
            numColumns={2}
            contentContainerStyle={styles.searchGrid}
            renderItem={({ item }) => <FilterResultCard item={item} />}
            onEndReached={filteredResults.length ? () => void loadMoreFilteredResults() : undefined}
            onEndReachedThreshold={0.5}
            ListHeaderComponent={
              <>
                <ActiveFilterChips segment={activeSegment} />
                {filteredResults.length > 0 && (
                  <Text accessibilityRole="header" style={[styles.sectionTitle, styles.matchesTitle, { color: c.textPrimary }]}>Matches</Text>
                )}
              </>
            }
            ListFooterComponent={<LoadMoreFooter visible={isLoadingMoreFiltered && filteredResults.length > 0} error={filteredNextPageError} onRetry={() => void loadMoreFilteredResults(true)} />}
            ListEmptyComponent={isLoadingFiltered ? (
              <MediaSkeleton />
            ) : filteredError ? (
              <View style={styles.errorContainer}>
                <GlassSurface radius={18} style={styles.errorCard}>
                  <WifiOff color={c.textTertiary} size={32} strokeWidth={1.5} />
                  <Text style={[styles.errorText, { color: c.textSecondary }]}>{filteredError}</Text>
                  <PressableScale
                    style={[styles.retryBtn, { backgroundColor: c.accentDim, borderColor: c.accentInk }]}
                    onPress={() => useDiscoverStore.getState().fetchFilteredResults()}
                  >
                    <Text style={[styles.retryText, { color: c.accentInk }]}>Retry</Text>
                  </PressableScale>
                </GlassSurface>
              </View>
            ) : (
              <View style={styles.centerState}>
                <Text style={[styles.emptyText, { color: c.textSecondary }]}>
                  No results match this filter. Try another country or access type.
                </Text>
                {filteredPage < filteredTotalPages && !filteredNextPageError && (
                  <PressableScale accessibilityRole="button" disabled={isLoadingMoreFiltered} onPress={() => void loadMoreFilteredResults()} style={styles.retryBtn}>
                    <Text style={{ color: c.accentInk }}>{isLoadingMoreFiltered ? 'Loading…' : 'Check more titles'}</Text>
                  </PressableScale>
                )}
                <PressableScale accessibilityRole="button" onPress={toggleFilterSheet} style={styles.retryBtn}>
                  <Text style={{ color: c.accentInk }}>Adjust filters</Text>
                </PressableScale>
              </View>
            )}
          />
        </View>
      ) : (
        // ── Feed ───────────────────────────────────────────────────────────
        <DiscoverFeedBody
          activeSegment={activeSegment}
          currentFeed={currentFeed}
          feedFetchedAt={feedFetchedAt[activeSegment]}
          forYouItems={forYou[activeSegment]}
          forYouError={forYouError}
          onRetryForYou={handleRetryForYou}
          isLoadingFeed={isLoadingFeed}
          feedError={feedError}
          isWakingBackend={isWakingBackend}
          isRefreshing={isRefreshing}
          onRefresh={handleRefresh}
          scrollHandler={scrollHandler}
          onSelectGenre={setSelectedGenreId}
          onRetry={handleRetryFeed}
          headerHeight={headerHeight}
          releases={releases}
          releasesError={releasesError}
          onRetryReleases={handleRetryReleases}
        />
      )}

      {/* ── Filter Bottom Sheet (rendered above everything) ────────────────── */}
      <DiscoverFilterSheet activeSegment={activeSegment} />
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  wakingText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  updatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  updatingText: {
    fontSize: 12,
    fontWeight: '600',
  },

  // Header
  headerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  headerBorder: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  // The web backdrop filter creates a stacking context of its own.
  controlForeground: { position: 'relative', zIndex: 1 },
  searchContents: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    padding: 0,
  },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  // Shared by the blur+tint layers inside searchBar/filterBtn — matches
  // both containers' own borderRadius as a belt-and-suspenders clip
  // (parent `overflow: 'hidden'` should be enough, but Android has had
  // corner-clipping quirks with absolutely-positioned children before).
  pillClip: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  filterBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    zIndex: 1,
  },
  textControl: { minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' },
  discoverTitle: { fontSize: 28, fontWeight: '800', marginHorizontal: 20, marginTop: 6 },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  segmentWrapper: {
    paddingBottom: 12,
  },

  // Feed content
  feedContent: {
    flex: 1,
    paddingBottom: 120,
  },
  // Hero inset (28) + list margin (24) - 38 leaves 14 before the title line.
  forYouOverHero: { marginTop: -38 },
  scrollContent: {
    // Full-bleed hero redesign: was 130 (a hardcoded guess at the sticky
    // header's height) to keep feed content clear of the floating header.
    // The hero is now DELIBERATELY meant to render behind the header
    // instead — HeroCarousel starts at y=0, full width, with the header
    // floating on top of it via its own `position: 'absolute'` + zIndex.
    // Content that comes after the hero (For You, sections, genre grid)
    // still needs to clear the header, but the hero itself provides that
    // clearance visually — its own gradient scrim reaches well past any
    // header height, so no separate paddingTop is needed here.
    paddingTop: 0,
  },

  // Search / filtered results — flat lists with no hero behind them, so
  // (unlike scrollContent above) these DO need to clear the floating
  // header's real height. marginTop is applied inline at each call site
  // from `headerHeight` state (measured via the header's own onLayout —
  // see DiscoverScreen) rather than a hardcoded guess here.
  searchResults: {
    flex: 1,
  },
  searchGrid: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 120,
  },
  searchStart: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 120, gap: 20 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '700', flexShrink: 1 },
  recentList: { borderTopWidth: StyleSheet.hairlineWidth },
  recentRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 10, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  resultCopy: { flex: 1 },
  resultTitle: { fontSize: 15, fontWeight: '700' },
  resultRow: { alignItems: 'center', flexDirection: 'row', minHeight: 72, gap: 12, paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  rowPoster: { width: 40, height: 60, borderRadius: 8 },
  suggestionHeading: { marginBottom: 12 },
  suggestions: { flexDirection: 'row', gap: 10 },
  suggestion: { width: '31%', gap: 3 },
  suggestionPoster: { width: '100%', aspectRatio: 2 / 3, borderRadius: 10, marginBottom: 4 },
  suggestionMetadata: { fontSize: 12 },
  filters: { paddingHorizontal: 4, gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  matchesTitle: { marginTop: 18, marginHorizontal: 4, marginBottom: 6 },
  matchCard: { flex: 1, padding: 5 },
  matchTitle: { fontSize: 14, lineHeight: 18, fontWeight: '700' },
  loadMoreFooter: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
  hintText: {
    fontSize: 15,
    fontWeight: '400',
  },

  // Error
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  errorCard: {
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 28,
    paddingVertical: 32,
    width: '100%',
  },
  errorText: {
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: 21,
  },
  retryBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
