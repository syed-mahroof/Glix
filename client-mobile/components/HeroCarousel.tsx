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

import PressableScale from './PressableScale';
import { usePrefersReducedMotion } from '../lib/motion';
import { useScreenActive } from '../lib/useScreenActive';
import { useAppTheme, withAlpha } from '../lib/theme';

const HEIGHT = 450;
// Space below the artwork for the colour bleed (dark) / cast glow (light);
// the pagination dots live here instead of on the photo.
const EXT = 48;
// The bleed/glow layers use a tiny backdrop: blurred, w300 looks the same as
// w1280 and decodes ~20x cheaper.
const BLEED_BASE_URL = 'https://image.tmdb.org/t/p/w300';
// Progressive-blur band over the artwork's bottom edge (dark theme): strips
// of the blurred copy with rising opacity read as a variable blur, built from
// plain views. No mask library is installed, and expo-blur does not blur on
// Android (see GlassBlur.tsx).
const BAND = 120;
const STRIPS = 6;
const BLUR = 20;
const LIGHT_RADIUS = 28;
// Full-bleed at SCREEN_WIDTH: on a 3x-density phone (iPhone Pro / most
// Android flagships, ~390-430pt wide) that's ~1170-1290 physical pixels —
// w1280 is the correctly-sized TMDB backdrop tier for this, not oversized.
// (A smaller tier here would visibly soften the one image in the app most
// meant to be admired full-screen; left at TMDB's native choice.)
const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w1280';

// Text sits over the photo with a dark scrim, so the caption styles (white
// text, dark glass badge) are theme-invariant by design. What changes per
// theme is how the artwork meets the page below it (2026-11-18):
//   • dark  — "colour bleed": a blurred copy of the same artwork fades in
//     over the photo's bottom edge (progressive blur) and continues below
//     it, so the image's own colours run under the dots before dissolving
//     into the page black, instead of a hard fade to a flat black band.
//   • light — "lifted card": a dark photo fading into light paper always
//     passes through muddy grey, so the artwork instead ends as a card with
//     rounded bottom corners and casts a soft glow of its own colours onto
//     the paper (like Apple Music's artwork glow).
// Blurred layers are only mounted for the visible slide and its neighbours.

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
}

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
  isDark: boolean;
  /** Page background the bleed/glow dissolves into. */
  bg: string;
  /** Mount the blurred layers (current slide ± 1 only). */
  showBleed: boolean;
}

/** One clipped window onto the blurred, low-res artwork. Every strip uses the
 *  same source and blur, so they share one cached decode. `layerH` is taller
 *  than the photo so the blur's own darkened edge sits below anything
 *  visible; otherwise a seam shows at the cut. */
function BlurLayer({
  uri,
  top,
  h,
  layerH,
  opacity = 1,
  recyclingKey,
}: {
  uri: string;
  top: number;
  h: number;
  layerH: number;
  opacity?: number;
  recyclingKey: string;
}) {
  return (
    <View style={[styles.clip, { top, height: h }]}>
      <Image
        source={{ uri }}
        style={[styles.layer, { top: -top, height: layerH, opacity }]}
        contentFit="cover"
        blurRadius={BLUR}
        recyclingKey={recyclingKey}
        cachePolicy="memory-disk"
      />
    </View>
  );
}

const HeroSlide = React.memo(function HeroSlide({
  item,
  index,
  scrollX,
  onPress,
  width,
  height,
  reducedMotion,
  isDark,
  bg,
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
  const layerH = height + EXT + 60;

  return (
    <View style={[styles.slide, { width, height: height + EXT }]}>
      {/* Light: the artwork's colours cast onto the paper beneath the card. */}
      {!isDark && blurUri && (
        <>
          <BlurLayer uri={blurUri} top={height - 60} h={EXT + 120} layerH={height} opacity={0.85} recyclingKey={`${key}-glow`} />
          <LinearGradient
            colors={[withAlpha(bg, 0), withAlpha(bg, 0), withAlpha(bg, 0.75), bg]}
            locations={[0, 0.45, 0.75, 1]}
            style={[styles.clip, { top: height - 60, height: EXT + 121 }]}
          />
        </>
      )}

      <View style={[styles.card, { height }, !isDark && styles.cardLight]}>
        <Animated.View style={[styles.imageContainer, { width, height }, animatedStyle]}>
          <Image
            source={item.backdrop_path ? { uri: `${POSTER_BASE_URL}${item.backdrop_path}` } : undefined}
            recyclingKey={key}
            style={styles.image}
            contentFit="cover"
            transition={reducedMotion ? 0 : 200}
            cachePolicy="memory-disk"
          />
          {/* Dark: progressive blur over the bottom edge, inside the parallax
              container so it stays aligned with the photo while swiping. */}
          {isDark &&
            blurUri &&
            Array.from({ length: STRIPS }, (_, i) => (
              <BlurLayer
                key={i}
                uri={blurUri}
                top={height - BAND + (i * BAND) / STRIPS}
                h={BAND / STRIPS + 1}
                layerH={layerH}
                opacity={Math.pow((i + 1) / STRIPS, 1.4)}
                recyclingKey={`${key}-band`}
              />
            ))}
        </Animated.View>
        {!isDark && (
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.62)']}
            locations={[0, 0.6, 1]}
            style={styles.gradient}
          />
        )}
      </View>

      {isDark && (
        <>
          {/* The same blurred layer continues below the photo. */}
          {blurUri && (
            <Animated.View style={[styles.layer, { top: 0, height: height + EXT }, animatedStyle]}>
              <BlurLayer uri={blurUri} top={height} h={EXT + 20} layerH={layerH} recyclingKey={`${key}-band`} />
            </Animated.View>
          )}
          {/* Caption scrim, then the dissolve into the page. It only turns
              solid at the very end, so the bleed's colour shows through. */}
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.55)', withAlpha(bg, 0.88), bg]}
            locations={[0, 0.42, 0.6, 0.74, 0.9, 1]}
            style={[styles.clip, { top: height * 0.3, height: height * 0.7 + EXT }]}
          />
        </>
      )}

      {/* Content */}
      <View style={[styles.content, { bottom: EXT + 40 }]}>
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

interface HeroDotProps {
  index: number;
  scrollX: SharedValue<number>;
  /** The dots sit on the bleed (dark) or the paper (light), not the photo. */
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

function HeroCarousel({ items }: Props) {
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

  if (!items || items.length === 0) return null;

  return (
    <View style={[styles.container, { width, height: height + EXT }]}>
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
            isDark={isDark}
            bg={c.bg}
            showBleed={Math.abs(index - currentIndex) <= 1}
          />
        ))}
      </Animated.ScrollView>

      {/* Pagination dots */}
      <View style={[styles.pagination, { top: height + EXT / 2 - 3 }]}>
        {items.map((_, i) => (
          <HeroDot
            key={i}
            index={i}
            scrollX={scrollX}
            activeColor={isDark ? c.accentFill : c.accentInk}
            baseColor={isDark ? 'rgba(255,255,255,0.8)' : c.textPrimary}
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
    height: HEIGHT + EXT,
  },
  slide: {
    overflow: 'hidden',
  },
  card: {
    overflow: 'hidden',
  },
  cardLight: {
    borderBottomLeftRadius: LIGHT_RADIUS,
    borderBottomRightRadius: LIGHT_RADIUS,
  },
  clip: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  imageContainer: {
    height: HEIGHT,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  gradient: {
    ...StyleSheet.absoluteFillObject,
    top: '30%',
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
  pagination: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
});
