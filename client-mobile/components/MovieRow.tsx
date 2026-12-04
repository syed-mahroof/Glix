// client-mobile/components/MovieRow.tsx
// Dense movie row for the Movies Hub (movies.tsx).
// Layout: Poster | Movie Title / Runtime • Genres | Giant Animated Checkmark
//
// Confirm the checkmark, then fade before moving between library buckets.
// Animate transforms only so FlashList does not remeasure every frame.

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useAppTheme } from '../lib/theme';
import { isReduceMotionEnabled } from '../lib/motion';
import { useCardHighlight } from '../lib/useCardHighlight';
import { useQuickPeek } from './QuickPeek';
import { useDeferredCommit } from '../lib/useDeferredCommit';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';


export interface MovieRowProps {
  movieId: number;
  title: string;
  posterPath: string | null;
  runtimeMinutes: number;
  genresString: string;
  isWatched: boolean;
  /** Whether this movie has released. An unreleased movie can't be marked
   *  watched — the checkmark is disabled + dimmed when false. Defaults true
   *  so callers that don't pass it keep the old behaviour. Mirrors
   *  ShowRow's isAired prop. */
  isReleased?: boolean;
  onCheckPress: (movieId: number) => void;
  onAnimationComplete?: (movieId: number) => void;
  highlightEnabled?: boolean;
}

function formatRuntime(minutes: number): string {
  if (minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// Not memoized before (Phase 74 perf pass) — same fix as ShowRow, same
// reasoning: the Movies Hub list re-rendered every visible row on any
// watchlist mutation anywhere, not just the row that actually changed.
function MovieRowComponent({
  movieId,
  title,
  posterPath,
  runtimeMinutes,
  genresString,
  isWatched,
  isReleased = true,
  onCheckPress,
  onAnimationComplete,
  highlightEnabled = false,
}: MovieRowProps) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { highlighted, highlightProps } = useCardHighlight('movie', movieId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'movie', tmdbId: movieId, title, posterPath, subtitle: [runtimeMinutes ? `${Math.floor(runtimeMinutes / 60)}h ${runtimeMinutes % 60}m` : '', genresString].filter(Boolean).join(' · ') || undefined,
    action: { label: isWatched ? 'Mark unwatched' : 'Mark watched', done: isWatched, disabled: !isReleased && !isWatched, run: () => onCheckPress(movieId) } }), highlightEnabled);
  const deferCommit = useDeferredCommit(movieId);
  const isAnimating = useRef(false);

  // ── Shared animation values ───────────────────────────────────────────
  const fillProgress = useSharedValue(isWatched ? 1 : 0);
  const tickScale = useSharedValue(isWatched ? 1 : 0);
  const checkBounce = useSharedValue(1);
  const rowScale = useSharedValue(1);
  const rowOpacity = useSharedValue(1);

  // Reset animation state when FlashList recycles this row for a different
  // movie / watched state. Without this, switching WATCH NEXT → WATCHED
  // reuses a row component whose fillProgress is still 0, so an already-
  // watched movie renders as an EMPTY circle (the reported bug). Mirrors
  // ShowRow's recycling-reset effect.
  React.useEffect(() => {
    isAnimating.current = false;
    rowScale.value = 1;
    rowOpacity.value = 1;
    fillProgress.value = isWatched ? 1 : 0;
    tickScale.value = isWatched ? 1 : 0;
    checkBounce.value = 1;
  }, [movieId, isWatched, rowScale, rowOpacity, fillProgress, tickScale, checkBounce]);

  const handleCheckPress = useCallback(() => {
    if (isAnimating.current) return;
    // Can't mark an unreleased movie watched. (Un-watching is impossible
    // here anyway since an unreleased movie can't already be watched.)
    if (!isReleased && !isWatched) return;

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onCheckPress(movieId);
    if (isReduceMotionEnabled()) {
      if (!isWatched) onAnimationComplete?.(movieId);
      return;
    }

    if (!isWatched) {
      isAnimating.current = true;

      // Outer ring spring bounce
      checkBounce.value = withSequence(
        withSpring(0.78, { damping: 10, stiffness: 380 }),
        withSpring(1.18, { damping: 7, stiffness: 300 }),
        withSpring(1.0, { damping: 16, stiffness: 260 })
      );

      // Fill floods in
      fillProgress.value = withSpring(1, { damping: 14, stiffness: 200 });

      // Tick pops in with snap-overshoot
      tickScale.value = withDelay(
        80,
        withSpring(1, { damping: 9, stiffness: 320 })
      );

      // Fade and shrink after the checkmark confirmation.
      const COLLAPSE_DELAY = 420;
      const COLLAPSE_DURATION = 340;

      rowOpacity.value = withDelay(
        COLLAPSE_DELAY,
        withTiming(0, { duration: COLLAPSE_DURATION, easing: Easing.out(Easing.ease) })
      );
      rowScale.value = withDelay(
        COLLAPSE_DELAY,
        withTiming(0.96, { duration: COLLAPSE_DURATION, easing: Easing.out(Easing.cubic) })
      );
      // Cleanup also commits the captured movie if this cell leaves early.
      deferCommit(() => {
        onAnimationComplete?.(movieId);
      }, COLLAPSE_DELAY + COLLAPSE_DURATION);
    } else {
      // Un-watching: reverse fill
      fillProgress.value = withSpring(0, { damping: 16, stiffness: 200 });
      tickScale.value = withTiming(0, { duration: 160 });
      checkBounce.value = withSequence(
        withSpring(0.88, { damping: 12, stiffness: 300 }),
        withSpring(1.0, { damping: 14, stiffness: 240 })
      );
    }
  }, [
    movieId,
    isWatched,
    isReleased,
    fillProgress,
    tickScale,
    checkBounce,
    rowScale,
    rowOpacity,
    deferCommit,
    onCheckPress,
    onAnimationComplete,
  ]);

  // ── Animated styles ───────────────────────────────────────────────────

  const rowWrapperStyle = useAnimatedStyle(() => ({
    opacity: rowOpacity.value,
    marginBottom: 8,
    transform: [{ scale: rowScale.value }],
  }));

  const checkBounceStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkBounce.value }],
  }));

  const circleStyle = useAnimatedStyle(() => {
    const bg = interpolateColor(
      fillProgress.value,
      [0, 1],
      ['rgba(0,0,0,0)', c.accentFill]
    );
    const borderColor = interpolateColor(
      fillProgress.value,
      [0, 0.3, 1],
      [highlighted ? c.onAccent : c.hairline, c.accentDim, highlighted ? c.onAccent : c.accentFill]
    );
    return { backgroundColor: bg, borderColor };
  });

  const tickStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: tickScale.value },
      { rotate: `${interpolate(tickScale.value, [0, 0.5, 1], [-20, 8, 0])}deg` },
    ],
    opacity: tickScale.value,
  }));

  const runtime = formatRuntime(runtimeMinutes);
  const meta = [runtime, genresString].filter(Boolean).join(' · ');

  return (
    <Animated.View style={rowWrapperStyle}>
      <Pressable
        {...highlightProps}
        {...peekProps}
        style={[styles.row, { backgroundColor: highlighted ? c.accentFill : c.glassFill, borderColor: highlighted ? c.accentFill : c.hairline }]}
        onPress={() => router.push(`/movie/${movieId}`)}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        {/* Poster */}
        <Image
          source={posterPath ? { uri: `${POSTER_BASE_URL}${posterPath}` } : undefined}
          style={[styles.poster, { backgroundColor: c.bgElevated }]}
          contentFit="cover"
          transition={150}
          recyclingKey={String(movieId)}
          cachePolicy="memory-disk"
        />

        {/* Text column */}
        <View style={styles.textCol}>
          <Text style={[styles.title, { color: highlighted ? c.onAccent : c.textPrimary }]} numberOfLines={2}>
            {title}
          </Text>
          {meta ? (
            <Text style={[styles.meta, { color: highlighted ? c.onAccent : c.textSecondary }]} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>

        {/* Animated Checkmark */}
        <Animated.View style={[checkBounceStyle, !isReleased && !isWatched && styles.checkDisabled]}>
          <Pressable
            onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
            onLongPress={highlightProps.onLongPress}
            disabled={!isReleased && !isWatched}
            hitSlop={12}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isWatched, disabled: !isReleased && !isWatched }}
            accessibilityLabel={
              !isReleased && !isWatched
                ? "Hasn't released yet"
                : isWatched
                ? 'Mark as unwatched'
                : 'Mark as watched'
            }
          >
            <Animated.View style={[styles.checkCircle, circleStyle]}>
              <Animated.Text style={[styles.checkMark, { color: c.onAccent }, tickStyle]}>✓</Animated.Text>
            </Animated.View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

export default memo(MovieRowComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 10,
  },
  poster: {
    width: 54,
    height: 80,
    borderRadius: 10,
  },
  textCol: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    lineHeight: 20,
  },
  meta: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  checkCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 24,
  },
  checkDisabled: {
    opacity: 0.3,
  },
});
