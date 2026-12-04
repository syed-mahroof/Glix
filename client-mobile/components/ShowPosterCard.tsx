// client-mobile/components/ShowPosterCard.tsx
// Large poster-centric grid card for Shows Hub / Profile > My Shows Grid
// View. Distinct from the dense `ShowRow.tsx` — this is the "completely
// different card type" the 2-column grid layout calls for, not a squeezed
// row. Badges (episode label, countdown, status) are painted directly on
// top of the poster photo, so per AI_RULES.md's documented photo-caption
// exception they stay a fixed dark-wash + white treatment in both themes —
// legibility over an arbitrary TMDB image can't depend on the app's
// light/dark preference. The "imminent" highlight and the watched
// checkmark use `accentFill`/`onAccent` instead, since that pair is by
// design legible over any ground (always bright fill + dark text).

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  runOnJS,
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

const ADVANCE_DELAY = 420;
const CLEAR_TICK_MS = 130;
const CLEAR_FILL_MS = 200;

export interface ShowPosterCardProps {
  highlightEnabled?: boolean;
  showId: number;
  title: string;
  posterPath: string | null;
  /** e.g. "S01 · E04" or a status label — rendered as a photo-caption
   *  overlay badge in the poster's top-left corner. */
  overlayBadge?: string;
  /** Highlights the overlay badge with the bright accent fill instead of
   *  the default dark scrim — used for "airing today/tomorrow" urgency. */
  overlayBadgeHighlighted?: boolean;
  /** Secondary line under the title (episode title, genres, etc.). */
  subtitle?: string;
  /** 0–100. Renders a slim progress bar under the title when provided. */
  progressPercentage?: number;
  /** Renders a bottom-right watched-state checkmark overlaid on the poster
   *  when provided. Omit for read-only contexts (e.g. Upcoming). */
  checkmark?: {
    isWatched: boolean;
    disabled?: boolean;
    onPress: () => void;
    /** Stable identity for the checked item (e.g. the episode's tmdb_id).
     *  Drives the reset-on-recycle effect below so a FlashList cell reused
     *  for a different episode snaps to that episode's real state instead
     *  of inheriting an in-flight tap animation from whatever used to be
     *  in this slot. */
    itemId?: number | string;
  };
}

// Not memoized before (Phase 74 perf pass) — same reasoning as ShowRow:
// the grid-view list re-rendered every visible card on any watchlist
// mutation anywhere, not just the card that actually changed.
function ShowPosterCardComponent({
  showId,
  title,
  posterPath,
  overlayBadge,
  overlayBadgeHighlighted,
  subtitle,
  progressPercentage,
  checkmark,
  highlightEnabled = false,
}: ShowPosterCardProps) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  const { highlighted, highlightProps } = useCardHighlight('show', showId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'show', tmdbId: showId, title, posterPath, subtitle, badge: overlayBadge, progress: progressPercentage,
    action: checkmark ? { label: checkmark.isWatched ? 'Watched' : overlayBadge ? `Mark ${overlayBadge} watched` : 'Mark next episode watched', done: checkmark.isWatched, disabled: checkmark.isWatched || checkmark.disabled, run: checkmark.onPress } : undefined }), highlightEnabled);
  const deferCommit = useDeferredCommit(showId + ':' + (checkmark?.itemId ?? ''));
  const isAnimating = useRef(false);
  const fillProgress = useSharedValue(checkmark?.isWatched ? 1 : 0);
  const tickScale = useSharedValue(checkmark?.isWatched ? 1 : 0);
  const checkBounce = useSharedValue(1);

  useEffect(() => {
    isAnimating.current = false;
    fillProgress.value = checkmark?.isWatched ? 1 : 0;
    tickScale.value = checkmark?.isWatched ? 1 : 0;
    checkBounce.value = 1;
  }, [showId, checkmark?.itemId, checkmark?.isWatched, fillProgress, tickScale, checkBounce]);

  const endAdvance = useCallback(() => { isAnimating.current = false; }, []);
  const handleCheckPress = useCallback(() => {
    if (!checkmark || checkmark.disabled || isAnimating.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (isReduceMotionEnabled()) { checkmark.onPress(); return; }
    if (checkmark.isWatched) {
      checkmark.onPress();
      return;
    }
    isAnimating.current = true;
    checkBounce.value = withSequence(
      withSpring(0.78, { damping: 10, stiffness: 380 }),
      withSpring(1.18, { damping: 7, stiffness: 300 }),
      withSpring(1, { damping: 16, stiffness: 260 })
    );
    fillProgress.value = withSpring(1, { damping: 14, stiffness: 200 });
    tickScale.value = withDelay(80, withSpring(1, { damping: 9, stiffness: 320 }));
    deferCommit(checkmark.onPress, ADVANCE_DELAY, () => {
      tickScale.value = withTiming(0, { duration: CLEAR_TICK_MS, easing: Easing.in(Easing.quad) });
      fillProgress.value = withTiming(0,
        { duration: CLEAR_FILL_MS, easing: Easing.out(Easing.quad) },
        () => { runOnJS(endAdvance)(); }
      );
    });
  }, [checkmark, deferCommit, fillProgress, tickScale, checkBounce, endAdvance]);

  const checkCircleStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      fillProgress.value,
      [0, 1],
      ['rgba(0,0,0,0.45)', c.accentFill]
    ),
    borderColor: interpolateColor(
      fillProgress.value,
      [0, 1],
      ['rgba(255,255,255,0.7)', c.accentFill]
    ),
    transform: [{ scale: checkBounce.value }],
  }));

  const tickStyle = useAnimatedStyle(() => ({
    transform: [{ scale: tickScale.value }],
    opacity: tickScale.value,
  }));

  return (
    <View style={styles.wrap}>
      <PressableScale
        {...highlightProps}
        {...peekProps}
        style={[highlightStyles.gridSurface, highlighted && { backgroundColor: c.accentFill }]}
        onPress={() => router.push(`/show/${showId}`)}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <View style={[styles.posterFrame, { backgroundColor: c.bgElevated }]}>
          <Image
            source={posterPath ? { uri: `${POSTER_BASE_URL}${posterPath}` } : undefined}
            style={styles.poster}
            contentFit="cover"
            transition={150}
            recyclingKey={String(showId)}
            cachePolicy="memory-disk"
          />

          {highlighted && <View pointerEvents="none" style={[highlightStyles.posterOutline, { borderColor: c.accentFill }]} />}

          {overlayBadge && (
            <View
              style={[
                styles.overlayBadge,
                overlayBadgeHighlighted
                  ? { backgroundColor: c.accentFill }
                  : styles.overlayBadgeDefault,
              ]}
            >
              <Text
                style={[
                  styles.overlayBadgeText,
                  { color: overlayBadgeHighlighted ? c.onAccent : '#FFFFFF' },
                ]}
                numberOfLines={1}
              >
                {overlayBadge}
              </Text>
            </View>
          )}

          {checkmark && (
            // Plain Pressable, not PressableScale: the checkmark already has
            // its own checkBounce spring on the same circle — stacking
            // PressableScale's press-in scale on top just fought it for the
            // same transform with no visible effect under checkBounce's
            // 0.78→1.18→1.0 sequence. ShowRow/MovieRow's list-mode checkmark
            // buttons are plain Pressables for the same reason.
            <Pressable
              onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
              onLongPress={highlightProps.onLongPress}
              disabled={checkmark.disabled}
              hitSlop={8}
              style={[styles.checkBtn, checkmark.disabled && styles.checkBtnDisabled]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: checkmark.isWatched, disabled: checkmark.disabled }}
              accessibilityLabel={checkmark.isWatched ? 'Mark as unwatched' : 'Mark as watched'}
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
        {progressPercentage !== undefined && (
          <View style={[styles.progressTrack, { backgroundColor: c.trackRing }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: highlighted ? c.onAccent : c.accentFill, width: `${Math.min(progressPercentage, 100)}%` as any },
              ]}
            />
          </View>
        )}
      </PressableScale>
    </View>
  );
}

// Custom equality (not memo()'s default shallow-props compare) — `checkmark`
// arrives as a fresh object literal from every parent render (see index.tsx/
// movies.tsx's renderGridRow: `checkmark={{ isWatched, disabled, itemId,
// onPress: () => ... }}`), so comparing it by reference would defeat memo()
// on every single grid render regardless of whether anything user-visible
// actually changed — the exact "checkmark object defeats memoization" issue.
// Compares checkmark's own fields by value instead, and deliberately does
// NOT compare checkmark.onPress by reference: when every other field here is
// unchanged too, the still-mounted instance's existing onPress closure was
// built from the same showId/episodeId/etc. a fresh render would produce
// anyway, so calling the "stale" one is behaviorally identical.
function arePropsEqual(prev: ShowPosterCardProps, next: ShowPosterCardProps): boolean {
  return (
    prev.highlightEnabled === next.highlightEnabled &&
    prev.showId === next.showId &&
    prev.title === next.title &&
    prev.posterPath === next.posterPath &&
    prev.overlayBadge === next.overlayBadge &&
    prev.overlayBadgeHighlighted === next.overlayBadgeHighlighted &&
    prev.subtitle === next.subtitle &&
    prev.progressPercentage === next.progressPercentage &&
    prev.checkmark?.isWatched === next.checkmark?.isWatched &&
    prev.checkmark?.disabled === next.checkmark?.disabled &&
    prev.checkmark?.itemId === next.checkmark?.itemId
  );
}

export default memo(ShowPosterCardComponent, arePropsEqual);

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
    maxWidth: '80%',
  },
  overlayBadgeDefault: {
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  overlayBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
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
  progressTrack: {
    marginTop: 6,
    marginHorizontal: 4,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
});
