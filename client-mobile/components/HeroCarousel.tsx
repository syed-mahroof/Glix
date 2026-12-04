import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { useWindowDimensions, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { BLEED_BASE_URL, BLUR, BlurLayer, EDGE, DARK_WASH, LIGHT_WASH, STRIPS, type WashStyle } from './ArtworkWash';
import PressableScale from './PressableScale';
import { usePrefersReducedMotion } from '../lib/motion';
import { useScreenActive } from '../lib/useScreenActive';
import { useAppTheme, withAlpha } from '../lib/theme';

const HEIGHT = 450;
// Caption's bottom edge above the photo's edge. The dots are centred on the
// View Details row, which is 48 px tall.
const CAPTION_INSET = 28;
// Full-bleed at SCREEN_WIDTH: on a 3x-density phone (iPhone Pro / most
// Android flagships, ~390-430pt wide) that's ~1170-1290 physical pixels —
// w1280 is the correctly-sized TMDB backdrop tier for this, not oversized.
// (A smaller tier here would visibly soften the one image in the app most
// meant to be admired full-screen; left at TMDB's native choice.)
const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w1280';

// "Ambient wash" (2026-12-01, Apple TV / Spotify / Netflix): a blurred copy
// of the artwork fades in over the photo's bottom edge (progressive blur),
// then keeps going `wash` px below it and eases into the page colour. The
// hero pulls the next section (For You) up over the wash with a matching
// negative margin, so its first row sits inside the film's colour. The wash
// lives behind the pager and crossfades between slides as you swipe instead
// of sliding with each page. A scrim sits only under the caption, never over
// the colour, and the dots sit on the View Details row.
//   • dark  — the colour eases to black.
//   • light — the colour eases through a pastel tint into the paper. The
//     caption scrim fades to clear at the photo's edge so black never meets
//     paper (that is what turns grey), and a faint white sheen keeps the
//     pastel luminous instead of dusty. Replaces the 2026-11-18 "lifted card".
// Caption styles (white text, dark glass badge) sit on the photo, so they
// are theme-invariant. Blurred layers mount only for the visible slide ± 1.
// The recipe itself (blur, edge overscan, band, fade stops) is shared with
// the title screens in ArtworkWash.tsx.

export interface HeroMedia {
  tmdb_id: number;
  media_type: 'tv' | 'movie';
  title: string;
  backdrop_path: string | null;
  overview: string;
  // Optional — not every caller has these, but movie/[id].tsx and
  // show/[id].tsx both read them for a richer optimistic render (poster +
  // rating visible immediately, not just backdrop/overview). The Discover
  // feed's hero items (DiscoverMediaItem) always have both; forwarded when
  // present rather than left out, so the fallback UI doesn't depend on
  // which entry point the user tapped from.
  poster_path?: string | null;
  vote_average?: number;
}

interface Props {
  items: HeroMedia[];
  /** The page's vertical scroll offset (Discover's existing `scrollY`). When
   *  given, the wash behaves like a pinned backdrop: it drifts up slower than
   *  the content and dims into the page colour as you scroll away. */
  pageScrollY?: SharedValue<number>;
}

// Pinned ambient (Apple TV): over the first PIN_DIM px of page scroll the
// wash eases (smoothstep) into the page colour, while moving at PIN_DRIFT of
// the scroll speed, so the colour lingers behind the next rows and fades
// instead of sliding off with them. One transform + opacity on one view, on
// the UI thread; no re-renders. Reduce Motion keeps the dim, skips the drift.
const PIN_DIM = 520;
const PIN_DRIFT = 0.3;

function useAutoPlay(
  scrollRef: React.RefObject<Animated.ScrollView | null>,
  itemsCount: number,
  width: number,
  enabled: boolean
): [number, (index: number) => void] {
  const [currentIndex, setCurrentIndex] = useState(0);
  React.useEffect(() => {
    if (!enabled || itemsCount < 2) return;
    const timer = setTimeout(() => {
      const next = (currentIndex + 1) % itemsCount;
      scrollRef.current?.scrollTo({ x: next * width, animated: true });
      setCurrentIndex(next);
    }, 5000);
    return () => clearTimeout(timer);
  }, [itemsCount, currentIndex, width, enabled, scrollRef]);
  React.useEffect(() => {
    setCurrentIndex(0);
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [itemsCount, width, scrollRef]);
  return [currentIndex, setCurrentIndex];
}

// Bug fix (2026-08-07): this body used to live inline inside HeroCarousel's
// `items.map(...)`, calling useAnimatedStyle() once per item — a
// Rules-of-Hooks violation (the number of hooks HeroCarousel itself calls
// changed whenever items.length did, e.g. the Discover feed hero
// refreshing from a persisted snapshot to a server response), which throws
// "Rendered more/fewer hooks than during the previous render" and, short of
// throwing, forces every item's shared-value subscription to be torn down
// and rebuilt on every render regardless. Extracting one hook call per
// component instance is the actual fix, not just a style preference —
// React tracks hook identity per component instance/key here, so
// items.length changing just mounts/unmounts whole HeroSlide instances.
interface HeroSlideProps {
  item: HeroMedia;
  index: number;
  scrollX: SharedValue<number>;
  onPress: (item: HeroMedia) => void;
  width: number;
  height: number;
  reducedMotion: boolean;
  wash: WashStyle;
  /** Mount the blurred layers (current slide ± 1 only). */
  showBleed: boolean;
}

const HeroSlide = React.memo(function HeroSlide({
  item,
  index,
  scrollX,
  onPress,
  width,
  height,
  reducedMotion,
  wash,
  showBleed,
}: HeroSlideProps) {
  const animatedStyle = useAnimatedStyle(() => {
    if (reducedMotion) return { transform: [{ translateX: 0 }] };
    const inputRange = [(index - 1) * width, index * width, (index + 1) * width];
    const translateX = interpolate(
      scrollX.value,
      inputRange,
      [width * 0.4, 0, -width * 0.4],
      Extrapolation.CLAMP
    );
    return {
      transform: [{ translateX }],
    };
  });

  const key = `${item.media_type}-${item.tmdb_id}`;
  const blurUri = showBleed && item.backdrop_path ? `${BLEED_BASE_URL}${item.backdrop_path}` : null;
  // Shared by the band and AmbientWash so the colour lines up at the seam.
  const layerH = height + wash.wash + 60;
  const { band } = wash;

  return (
    <View style={[styles.slide, { width, height: height + wash.wash }]}>
      <View style={[styles.card, { height }]}>
        <Animated.View style={[styles.imageContainer, { width, height }, animatedStyle]}>
          <Image
            source={item.backdrop_path ? { uri: `${POSTER_BASE_URL}${item.backdrop_path}` } : undefined}
            recyclingKey={key}
            style={styles.image}
            contentFit="cover"
            transition={reducedMotion ? 0 : 200}
            cachePolicy="memory-disk"
          />
          {/* Progressive blur over the bottom edge, inside the parallax
              container so it stays aligned with the photo while swiping. */}
          {blurUri &&
            Array.from({ length: STRIPS }, (_, i) => (
              <BlurLayer
                key={i}
                uri={blurUri}
                top={height - band + (i * band) / STRIPS}
                h={band / STRIPS + 1}
                layerH={layerH}
                opacity={Math.pow((i + 1) / STRIPS, wash.curve)}
                recyclingKey={`${key}-band`}
              />
            ))}
        </Animated.View>
      </View>

      {/* Caption scrim only. It peaks behind the text and ends at the photo's
          edge exactly where AmbientWash's fade starts. */}
      <LinearGradient
        colors={wash.scrim}
        locations={wash.scrimStops}
        style={[styles.clip, { top: height * wash.scrimTop, height: height * (1 - wash.scrimTop) }]}
      />

      {/* Content */}
      <View style={[styles.content, { bottom: wash.wash + CAPTION_INSET }]}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{item.media_type === 'movie' ? 'MOVIE' : 'SERIES'}</Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.overview} numberOfLines={2}>
          {item.overview}
        </Text>

        <PressableScale accessibilityRole="button" accessibilityLabel={`View ${item.title}`} style={styles.btn} onPress={() => onPress(item)}>
          <Text style={styles.btnText}>View Details</Text>
        </PressableScale>
      </View>
    </View>
  );
});

/** One slide's blurred artwork behind the pager. Its opacity
 *  follows the swipe, so the colour crossfades between films instead of
 *  sliding with the page. Same source/blur/geometry as the slide's band,
 *  so at rest it continues the photo with no seam. */
const AmbientWash = React.memo(function AmbientWash({
  uri,
  index,
  scrollX,
  pageWidth,
  layerH,
  recyclingKey,
}: {
  uri: string;
  index: number;
  scrollX: SharedValue<number>;
  pageWidth: number;
  layerH: number;
  recyclingKey: string;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(scrollX.value / Math.max(pageWidth, 1) - index), [0, 1], [1, 0], Extrapolation.CLAMP),
  }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Image
        source={{ uri }}
        style={[styles.layer, { top: 0, height: layerH }]}
        contentFit="cover"
        blurRadius={BLUR}
        recyclingKey={recyclingKey}
        cachePolicy="memory-disk"
      />
    </Animated.View>
  );
});

interface HeroDotProps {
  index: number;
  scrollX: SharedValue<number>;
  activeColor: string;
  baseColor: string;
  pageWidth: number;
}

const HeroDot = React.memo(function HeroDot({ index, scrollX, activeColor, baseColor, pageWidth }: HeroDotProps) {
  const dotStyle = useAnimatedStyle(() => {
    const inputRange = [(index - 1) * pageWidth, index * pageWidth, (index + 1) * pageWidth];
    const width = interpolate(scrollX.value, inputRange, [8, 20, 8], Extrapolation.CLAMP);
    const opacity = interpolate(scrollX.value, inputRange, [0.3, 1, 0.3], Extrapolation.CLAMP);
    const isActive =
      scrollX.value >= index * pageWidth - pageWidth / 2 &&
      scrollX.value <= index * pageWidth + pageWidth / 2;
    return {
      width,
      opacity,
      backgroundColor: isActive ? activeColor : baseColor,
    };
  });
  return <Animated.View style={[styles.dot, dotStyle]} />;
});

function HeroCarousel({ items, pageScrollY }: Props) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const isDark = theme.name === 'dark';
  const scrollX = useSharedValue(0);
  const scrollRef = useRef<Animated.ScrollView>(null);
  const screenActive = useScreenActive();
  const reducedMotion = usePrefersReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const height = HEIGHT + Math.max(0, fontScale - 1) * 120;
  const [dragging, setDragging] = useState(false);
  const [currentIndex, setCurrentIndex] = useAutoPlay(scrollRef, items.length, width, screenActive && !reducedMotion && !dragging);

  // Soft tick when a user's swipe lands on a new slide; autoplay is silent.
  const swiped = useRef(false);
  const indexRef = useRef(currentIndex);
  indexRef.current = currentIndex;
  const landed = useCallback(
    (index: number) => {
      if (swiped.current && index !== indexRef.current) void Haptics.selectionAsync().catch(() => {});
      swiped.current = false;
      setCurrentIndex(index);
    },
    [setCurrentIndex]
  );

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
    onMomentumEnd: (event) => {
      runOnJS(landed)(Math.round(event.contentOffset.x / width));
    },
  });

  const handlePress = useCallback((item: HeroMedia) => {
    const params = {
      title: item.title,
      backdrop_path: item.backdrop_path || '',
      overview: item.overview,
      poster_path: item.poster_path || '',
      vote_average: (item.vote_average ?? 0).toString(),
    };
    if (item.media_type === 'movie') {
      router.push({ pathname: `/movie/${item.tmdb_id}` as any, params });
    } else {
      router.push({ pathname: `/show/${item.tmdb_id}` as any, params });
    }
  }, [router]);

  const pinnedStyle = useAnimatedStyle(() => {
    if (!pageScrollY) return {};
    const y = Math.max(0, pageScrollY.value);
    const t = Math.min(1, y / PIN_DIM);
    return {
      opacity: 1 - t * t * (3 - 2 * t),
      // The wash is inside the scrolled content, so pushing it back down by
      // (1 - drift) of the offset leaves it moving up at `drift` on screen.
      transform: [{ translateY: reducedMotion ? 0 : y * (1 - PIN_DRIFT) }],
    };
  });

  if (!items || items.length === 0) return null;
  const wash = isDark ? DARK_WASH : LIGHT_WASH;

  return (
    <View style={[styles.container, { width, height: height + wash.wash, marginBottom: -wash.wash }]}>
      {/* Clipped: each wash image is 60 px taller than the container (to hide
          the blur's dark bottom edge), and must not spill past the fade. The
          clip box itself moves with pinnedStyle; the container doesn't clip,
          so the drifting wash can extend below it behind the next rows. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clipAll, pinnedStyle]}>
          {items.map((item, index) =>
            item.backdrop_path && Math.abs(index - currentIndex) <= 1 ? (
              <AmbientWash
                key={`${item.media_type}-${item.tmdb_id}`}
                uri={`${BLEED_BASE_URL}${item.backdrop_path}`}
                index={index}
                scrollX={scrollX}
                pageWidth={width}
                layerH={height + wash.wash + 60}
                recyclingKey={`${item.media_type}-${item.tmdb_id}-band`}
              />
            ) : null
          )}
          {/* Light only: a faint white sheen mid-wash keeps the pastel
              luminous; it starts at zero so there is no line at the photo. */}
          {wash.sheen && (
            <LinearGradient
              colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']}
              locations={[0, 0.5, 1]}
              style={[styles.clip, { top: height, height: wash.wash }]}
            />
          )}
          <LinearGradient
            colors={wash.fade.map((a) => withAlpha(c.bg, a)) as unknown as readonly [string, string, ...string[]]}
            locations={wash.fadeStops as unknown as readonly [number, number, ...number[]]}
            style={[styles.clip, { top: height, height: wash.wash }]}
          />
      </Animated.View>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => {
          swiped.current = true;
          setDragging(true);
        }}
        onScrollEndDrag={() => setDragging(false)}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
      >
        {items.map((item, index) => (
          <HeroSlide
            key={`${item.media_type}-${item.tmdb_id}`}
            item={item}
            index={index}
            scrollX={scrollX}
            onPress={handlePress}
            width={width}
            height={height}
            reducedMotion={reducedMotion}
            wash={wash}
            showBleed={Math.abs(index - currentIndex) <= 1}
          />
        ))}
      </Animated.ScrollView>

      {/* Pagination dots: on the photo, right of View Details. */}
      <View pointerEvents="none" style={[styles.pagination, { top: height - CAPTION_INSET - 27 }]}>
        {items.map((_, i) => (
          <HeroDot
            key={i}
            index={i}
            scrollX={scrollX}
            activeColor={c.accentFill}
            baseColor="rgba(255,255,255,0.8)"
            pageWidth={width}
          />
        ))}
      </View>
    </View>
  );
}

export default React.memo(HeroCarousel);

const styles = StyleSheet.create({
  container: {
    height: HEIGHT,
  },
  slide: {
    overflow: 'hidden',
  },
  card: {
    overflow: 'hidden',
  },
  clip: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  layer: {
    position: 'absolute',
    left: -EDGE,
    right: -EDGE,
  },
  imageContainer: {
    height: HEIGHT,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  content: {
    position: 'absolute',
    left: 20,
    right: 20,
    gap: 12,
    alignItems: 'flex-start',
  },
  // Sits directly on the backdrop photo (a caption badge, not app chrome) —
  // stays a fixed dark glass wash in both themes, same as SearchResultCard's
  // rating badge.
  badge: {
    backgroundColor: 'rgba(30, 30, 30, 0.65)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -1,
    lineHeight: 38,
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  overview: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  btn: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 24,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  clipAll: {
    overflow: 'hidden',
  },
  pagination: {
    position: 'absolute',
    right: 20,
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
});
