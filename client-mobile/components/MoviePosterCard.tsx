// client-mobile/components/MoviePosterCard.tsx
// Grid card of the Movies tab: the poster is the ticket. Running time, year
// and tick sit on the stub below the seam. Ticking turns the stub lime and
// tears it off, then the ticket leaves for Watched. The name is drawn under the
// image, so a movie without a poster can still be read.

import { useLibraryPoster } from '../store/libraryPosters';
import { flyPoster } from '../lib/posterFlight';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';

import { isReduceMotionEnabled } from '../lib/motion';
import { highlightStyles, useCardHighlight } from '../lib/useCardHighlight';
import { useQuickPeek } from './QuickPeek';
import { useDeferredCommit } from '../lib/useDeferredCommit';
import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';
import WatchTick, { EASE_OUT, useWatchTick } from './WatchTick';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w342';

// The list ticket's tear (MovieRow.tsx), turned to a stub that hangs below:
// the seam opens from the tick's side, the stub drops, then the poster leaves.
const TEAR_MS = 520;
const EXIT_DELAY = 470;
const EXIT_DURATION = 190;

export interface MoviePosterCardProps {
  highlightEnabled?: boolean;
  movieId: number;
  title: string;
  posterPath: string | null;
  /** e.g. "1h 42m", empty when unknown */
  runtime: string;
  year?: string;
  /** For the hold-to-preview card: genres, and "★ 7.4". */
  subtitle?: string;
  ratingBadge?: string;
  checkmark?: {
    isWatched: boolean;
    disabled?: boolean;
    onPress: () => void;
  };
}

// Not memoized before (Phase 74 perf pass) — same reasoning as
// ShowPosterCard/ShowRow.
function MoviePosterCardComponent({
  movieId,
  title,
  posterPath: originalPoster,
  runtime,
  year,
  subtitle,
  ratingBadge,
  checkmark,
  highlightEnabled = false,
}: MoviePosterCardProps) {
  const router = useRouter();
  const posterPath = useLibraryPoster('movie', movieId, originalPoster);
  const { theme } = useAppTheme();
  const c = theme.colors;

  const { highlighted, highlightProps } = useCardHighlight('movie', movieId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'movie', tmdbId: movieId, title, posterPath, subtitle, badge: ratingBadge,
    action: checkmark ? { label: checkmark.isWatched ? 'Mark unwatched' : 'Mark watched', done: checkmark.isWatched, disabled: checkmark.disabled, run: checkmark.onPress } : undefined }), highlightEnabled);
  const deferCommit = useDeferredCommit(movieId);
  const isAnimating = useRef(false);
  const watched = !!checkmark?.isWatched;
  const tick = useWatchTick(watched);
  const [torn, setTorn] = useState(watched);
  const used = useSharedValue(watched ? 1 : 0);
  const lime = useSharedValue(watched ? 1 : 0);
  const tear = useSharedValue(0);
  const cardOpacity = useSharedValue(1);
  const cardScale = useSharedValue(1);

  const rest = useCallback(() => {
    isAnimating.current = false;
    tick.settle(watched);
    setTorn(watched);
    used.value = watched ? 1 : 0;
    lime.value = watched ? 1 : 0;
    tear.value = 0;
  }, [watched, tick, used, lime, tear]);
  useEffect(() => {
    rest();
    cardOpacity.value = 1;
    cardScale.value = 1;
  }, [movieId, rest, cardOpacity, cardScale]);

  const handleCheckPress = useCallback(() => {
    if (!checkmark || checkmark.disabled || isAnimating.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (isReduceMotionEnabled() || checkmark.isWatched) { checkmark.onPress(); return; }
    isAnimating.current = true;
    setTorn(true);
    tick.play(true);
    lime.value = withTiming(1, { duration: 200, easing: EASE_OUT });
    tear.value = withTiming(1, { duration: TEAR_MS, easing: Easing.linear });
    cardScale.value = withDelay(EXIT_DELAY,
      withTiming(0.9, { duration: EXIT_DURATION, easing: Easing.out(Easing.cubic) }));
    cardOpacity.value = withDelay(EXIT_DELAY,
      withTiming(0, { duration: EXIT_DURATION, easing: Easing.out(Easing.ease) }));
    deferCommit(checkmark.onPress, EXIT_DELAY + EXIT_DURATION, () => {
      // A mark the store refused changes nothing here, so bring the card back.
      // An accepted one leaves the list or resets above before this starts.
      rest();
      const back = () => withDelay(700, withTiming(1, { duration: EXIT_DURATION }));
      cardOpacity.value = back();
      cardScale.value = back();
    });
  }, [checkmark, deferCommit, rest, tick, lime, tear, cardOpacity, cardScale]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));

  // Transforms and opacity only, so nothing is laid out again. A watched
  // movie's stub stays on, hanging a little loose.
  const stubStyle = useAnimatedStyle(() => {
    const t = tear.value;
    const fall = Math.max(0, (t - 0.58) / 0.42);
    return {
      opacity: 1 - fall * fall,
      transform: [
        { translateY: 5 * used.value + 58 * fall * fall },
        { rotate: `${interpolate(t, [0, 0.16, 0.58, 1], [0, 0, 7, 16]) - 1.5 * used.value}deg` },
      ],
    };
  });
  const limeStyle = useAnimatedStyle(() => ({ opacity: lime.value }));

  const onLime = highlighted || torn;
  // The punched corners show the page behind the card.
  const hole = { backgroundColor: c.bg };

  return (
    <Animated.View style={[styles.wrap, cardStyle]}>
      <PressableScale
        {...highlightProps}
        {...peekProps}
        style={highlightStyles.gridSurface}
        onPress={(event) => { flyPoster(event, posterPath, true); router.push(`/movie/${movieId}`); }}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <View style={[styles.posterFrame, { backgroundColor: c.bgElevated }]}>
          <Text style={[styles.name, { color: c.textSecondary }]} numberOfLines={4} accessibilityElementsHidden importantForAccessibility="no">{title}</Text>
          <Image
            source={posterPath ? { uri: `${POSTER_BASE_URL}${posterPath}` } : undefined}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
            recyclingKey={String(movieId)}
            cachePolicy="memory-disk"
          />
          <View style={[styles.hole, styles.holeLeft, styles.holeUp, hole]} />
          <View style={[styles.hole, styles.holeRight, styles.holeUp, hole]} />
        </View>

        <Animated.View style={[styles.stub, stubStyle]}>
          {/* The glass is mostly black: over neon it reads as a dark film. */}
          {highlighted
            ? <View style={[StyleSheet.absoluteFill, { backgroundColor: c.accentFill }]} />
            : <LinearGradient colors={[c.glassGradTop, c.glassGradBot]} style={StyleSheet.absoluteFill} />}
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.accentFill }, limeStyle]} />
          <Svg style={styles.seam} width="100%" height={3}>
            <Line x1="8" y1="1.5" x2="100%" y2="1.5" stroke={hole.backgroundColor} strokeWidth={2.4} strokeLinecap="round" strokeDasharray="0.1 5" />
          </Svg>
          <View style={[styles.hole, styles.holeLeft, styles.holeDown, hole]} />
          <View style={[styles.hole, styles.holeRight, styles.holeDown, hole]} />
          <View style={styles.words}>
            <Text style={[styles.runtime, { color: onLime ? c.onAccent : c.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={1.2} adjustsFontSizeToFit>{runtime || year}</Text>
            {!!runtime && !!year && <Text style={[styles.year, { color: onLime ? c.onAccent : c.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{year}</Text>}
          </View>
          {checkmark && (
            <Pressable
              onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
              onLongPress={highlightProps.onLongPress}
              disabled={checkmark.disabled}
              hitSlop={8}
              style={checkmark.disabled && styles.checkDisabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: checkmark.isWatched, disabled: checkmark.disabled }}
              accessibilityLabel={
                checkmark.disabled
                  ? "Hasn't released yet"
                  : checkmark.isWatched
                  ? 'Mark as unwatched'
                  : 'Mark as watched'
              }
            >
              <WatchTick tick={tick} size={32} highlighted={onLime} />
            </Pressable>
          )}
        </Animated.View>
      </PressableScale>
    </Animated.View>
  );
}

// Custom equality — same reasoning/pattern as ShowPosterCard.tsx's
// arePropsEqual: `checkmark` is a fresh object literal from every parent
// render, so comparing it by reference would defeat memo() every time
// regardless of whether anything user-visible changed. onPress is
// deliberately excluded — when every other field is unchanged, the
// still-mounted instance's existing closure is behaviorally identical to a
// fresh one.
function arePropsEqual(prev: MoviePosterCardProps, next: MoviePosterCardProps): boolean {
  return (
    prev.highlightEnabled === next.highlightEnabled &&
    prev.movieId === next.movieId &&
    prev.title === next.title &&
    prev.posterPath === next.posterPath &&
    prev.runtime === next.runtime &&
    prev.year === next.year &&
    prev.subtitle === next.subtitle &&
    prev.ratingBadge === next.ratingBadge &&
    prev.checkmark?.isWatched === next.checkmark?.isWatched &&
    prev.checkmark?.disabled === next.checkmark?.disabled
  );
}

export default memo(MoviePosterCardComponent, arePropsEqual);

const R = 12;
const HOLE = 12;
const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 5, paddingVertical: 6 },
  posterFrame: { width: '100%', aspectRatio: 2 / 3, borderTopLeftRadius: R, borderTopRightRadius: R, overflow: 'hidden', justifyContent: 'center' },
  name: { padding: 8, fontSize: 13, lineHeight: 17, fontWeight: '700', textAlign: 'center' },
  stub: { transformOrigin: 'left top', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingLeft: 10, paddingRight: 7, borderBottomLeftRadius: R, borderBottomRightRadius: R, overflow: 'hidden' },
  seam: { position: 'absolute', left: 0, right: 0, top: 0 },
  hole: { position: 'absolute', width: HOLE, height: HOLE, borderRadius: HOLE / 2 },
  holeLeft: { left: -HOLE / 2 },
  holeRight: { right: -HOLE / 2 },
  holeUp: { bottom: -HOLE / 2 },
  holeDown: { top: -HOLE / 2 },
  words: { flex: 1 },
  runtime: { fontSize: 13, lineHeight: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  year: { fontSize: 12, lineHeight: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  checkDisabled: { opacity: 0.35 },
});
