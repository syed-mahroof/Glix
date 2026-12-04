// client-mobile/components/MoviePosterCard.tsx
// Large poster-centric grid card for Movies Hub / Profile > My Movies Grid
// View — the movie counterpart to `ShowPosterCard.tsx`. Same photo-caption
// overlay rules: badges painted on the poster stay a fixed dark-wash/white
// treatment (or accentFill/onAccent for the watched checkmark, which is
// legible over any ground by design), while text below the poster reads
// from theme tokens like every other themed surface.

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { isReduceMotionEnabled } from '../lib/motion';
import { highlightStyles, useCardHighlight } from '../lib/useCardHighlight';
import { useQuickPeek } from './QuickPeek';
import { useDeferredCommit } from '../lib/useDeferredCommit';
import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w342';

const EXIT_DELAY = 420;
const EXIT_DURATION = 240;

export interface MoviePosterCardProps {
  highlightEnabled?: boolean;
  movieId: number;
  title: string;
  posterPath: string | null;
  /** e.g. "1h 42m · Action" */
  subtitle?: string;
  /** e.g. "★ 7.4" — rendered as a photo-caption overlay in the top-left. */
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
  posterPath,
  subtitle,
  ratingBadge,
  checkmark,
  highlightEnabled = false,
}: MoviePosterCardProps) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  const { highlighted, highlightProps } = useCardHighlight('movie', movieId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'movie', tmdbId: movieId, title, posterPath, subtitle, badge: ratingBadge,
    action: checkmark ? { label: checkmark.isWatched ? 'Mark unwatched' : 'Mark watched', done: checkmark.isWatched, disabled: checkmark.disabled, run: checkmark.onPress } : undefined }), highlightEnabled);
  const deferCommit = useDeferredCommit(movieId);
  const isAnimating = useRef(false);
  const fillProgress = useSharedValue(checkmark?.isWatched ? 1 : 0);
  const tickScale = useSharedValue(checkmark?.isWatched ? 1 : 0);
  const checkBounce = useSharedValue(1);
  const cardOpacity = useSharedValue(1);
  const cardScale = useSharedValue(1);

  useEffect(() => {
    isAnimating.current = false;
    fillProgress.value = checkmark?.isWatched ? 1 : 0;
    tickScale.value = checkmark?.isWatched ? 1 : 0;
    checkBounce.value = 1;
    cardOpacity.value = 1;
    cardScale.value = 1;
  }, [movieId, checkmark?.isWatched, fillProgress, tickScale, checkBounce, cardOpacity, cardScale]);

  const handleCheckPress = useCallback(() => {
    if (!checkmark || checkmark.disabled || isAnimating.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (isReduceMotionEnabled() || checkmark.isWatched) { checkmark.onPress(); return; }
    isAnimating.current = true;
    checkBounce.value = withSequence(
      withSpring(0.78, { damping: 10, stiffness: 380 }),
      withSpring(1.18, { damping: 7, stiffness: 300 }),
      withSpring(1, { damping: 16, stiffness: 260 })
    );
    fillProgress.value = withSpring(1, { damping: 14, stiffness: 200 });
    tickScale.value = withSpring(1, { damping: 9, stiffness: 320 });
    cardScale.value = withDelay(EXIT_DELAY,
      withTiming(0.9, { duration: EXIT_DURATION, easing: Easing.out(Easing.cubic) }));
    cardOpacity.value = withDelay(EXIT_DELAY,
      withTiming(0, { duration: EXIT_DURATION, easing: Easing.out(Easing.ease) }));
    deferCommit(checkmark.onPress, EXIT_DELAY + EXIT_DURATION);
  }, [checkmark, deferCommit, fillProgress, tickScale, checkBounce, cardOpacity, cardScale]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));

  const checkCircleStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(fillProgress.value, [0, 1], ['rgba(0,0,0,0.45)', c.accentFill]),
    borderColor: interpolateColor(fillProgress.value, [0, 1], ['rgba(255,255,255,0.7)', c.accentFill]),
    transform: [{ scale: checkBounce.value }],
  }));

  const tickStyle = useAnimatedStyle(() => ({
    transform: [{ scale: tickScale.value }],
    opacity: tickScale.value,
  }));

  return (
    <Animated.View style={[styles.wrap, cardStyle]}>
      <PressableScale
        {...highlightProps}
        {...peekProps}
        style={[highlightStyles.gridSurface, highlighted && { backgroundColor: c.accentFill }]}
        onPress={() => router.push(`/movie/${movieId}`)}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <View style={[styles.posterFrame, { backgroundColor: c.bgElevated }]}>
          <Image
            source={posterPath ? { uri: `${POSTER_BASE_URL}${posterPath}` } : undefined}
            style={styles.poster}
            contentFit="cover"
            transition={150}
            recyclingKey={String(movieId)}
            cachePolicy="memory-disk"
          />

          {highlighted && <View pointerEvents="none" style={[highlightStyles.posterOutline, { borderColor: c.accentFill }]} />}

          {ratingBadge && (
            <View style={styles.overlayBadge}>
              <Text style={styles.overlayBadgeText} numberOfLines={1}>
                {ratingBadge}
              </Text>
            </View>
          )}

          {checkmark && (
            // Plain Pressable, not PressableScale — checkBounce already
            // animates this same circle; see ShowPosterCard's identical note.
            <Pressable
              onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
              onLongPress={highlightProps.onLongPress}
              disabled={checkmark.disabled}
              hitSlop={8}
              style={[styles.checkBtn, checkmark.disabled && styles.checkBtnDisabled]}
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
              <Animated.View style={[styles.checkCircle, checkCircleStyle]}>
                <Animated.Text style={[styles.checkMark, { color: c.onAccent }, tickStyle]}>✓</Animated.Text>
              </Animated.View>
            </Pressable>
          )}
        </View>

        <Text style={[styles.title, { color: highlighted ? c.onAccent : c.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: highlighted ? c.onAccent : c.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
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
    prev.subtitle === next.subtitle &&
    prev.ratingBadge === next.ratingBadge &&
    prev.checkmark?.isWatched === next.checkmark?.isWatched &&
    prev.checkmark?.disabled === next.checkmark?.disabled
  );
}

export default memo(MoviePosterCardComponent, arePropsEqual);

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    padding: 6,
  },
  posterFrame: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 16,
    overflow: 'hidden',
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  overlayBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  overlayBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: '#FFFFFF',
  },
  checkBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
  },
  checkBtnDisabled: {
    opacity: 0.4,
  },
  checkCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 15,
    fontWeight: '900',
  },
  title: {
    marginTop: 8,
    marginHorizontal: 4,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
    lineHeight: 17,
  },
  subtitle: {
    marginTop: 2,
    marginHorizontal: 4,
    fontSize: 11,
    fontWeight: '600',
  },
});
