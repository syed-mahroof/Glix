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

import { isReduceMotionEnabled } from '../lib/motion';
import { useCardHighlight } from '../lib/useCardHighlight';
import { useQuickPeek } from './QuickPeek';
import { useAppTheme } from '../lib/theme';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

// Watch-tick flash. The row advances to the next episode the instant you tap
// (commit at tap time), so the tick can't sit on the row the way the movie
// row's does (~0.4 s confirm + collapse). Instead it flashes over the advancing
// row: fill floods in, tick snaps in with a small overshoot, both clear.
// ~0.33 s end to end and never blocks the next tap, so marking a run of
// episodes stays as fast as you can tap.
const TICK_IN_MS = 80;
const TICK_HOLD_MS = 120;
const TICK_OUT_MS = 130;
const TICK_TOTAL_MS = TICK_IN_MS + TICK_HOLD_MS + TICK_OUT_MS;

export interface ShowRowProps {
  showId: number;
  showTitle: string;
  posterPath: string | null;
  seasonNumber: number;
  episodeNumber: number;
  episodeTitle: string;
  episodeId: number;
  airDate: string | null;
  isWatched: boolean;
  /** Whether this episode has aired. A future episode can't be marked
   *  watched — the checkmark is disabled + dimmed when false. Defaults true
   *  so callers that don't pass it keep the old behaviour. */
  isAired?: boolean;
  onCheckPress: (episodeId: number) => void;
  highlightEnabled?: boolean;
}

// ─── Air date badge helper ────────────────────────────────────────────────────

function airDateBadge(
  airDate: string | null
): { label: string; style: 'normal' | 'imminent' | 'future' } | null {
  if (!airDate) return null;
  const todayMs = new Date().setHours(0, 0, 0, 0);
  const airMs = new Date(`${airDate}T00:00:00`).getTime();
  const diffDays = Math.round((airMs - todayMs) / 86400000);

  if (diffDays === 0) return { label: 'TODAY', style: 'imminent' };
  if (diffDays === 1) return { label: 'TOMORROW', style: 'imminent' };
  if (diffDays > 1) return { label: `+${diffDays} DAYS`, style: 'future' };
  if (diffDays === -1) return { label: 'YESTERDAY', style: 'normal' };
  return { label: `${Math.abs(diffDays)} DAYS AGO`, style: 'normal' };
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

// ─── Component ────────────────────────────────────────────────────────────────

// Not memoized before (Phase 74 perf pass) — the Shows Hub list re-rendered
// every visible row on any watchlist mutation anywhere, not just the row
// whose own props actually changed, which is exactly what a tap on one
// row's checkmark feeling like it's dragging the whole list with it looks
// like. Same memo(...) pattern EpisodeRow/CommentCard already use.
function ShowRowComponent({
  showId,
  showTitle,
  posterPath,
  seasonNumber,
  episodeNumber,
  episodeTitle,
  episodeId,
  airDate,
  isWatched,
  isAired = true,
  onCheckPress,
  highlightEnabled = false,
}: ShowRowProps) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { highlighted, highlightProps } = useCardHighlight('show', showId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'show', tmdbId: showId, title: showTitle, posterPath, subtitle: episodeTitle || undefined,
    badge: `S${String(seasonNumber).padStart(2, '0')} · E${String(episodeNumber).padStart(2, '0')}`,
    action: { label: isWatched ? 'Episode watched' : 'Mark episode watched', done: isWatched, disabled: isWatched || !isAired, run: () => onCheckPress(episodeId) } }), highlightEnabled);
  const fillProgress = useSharedValue(isWatched ? 1 : 0);
  const tickScale = useSharedValue(isWatched ? 1 : 0);
  const checkBounce = useSharedValue(1);
  // While a tick flash is running, the props change underneath it (next
  // episode arrives); the reset below must not cut the flash short.
  const flashUntil = useRef(0);
  const flashShowId = useRef<number | null>(null);

  React.useEffect(() => {
    // Only for the show the flash started on: if FlashList recycles this cell
    // for a different show mid-flash, reset normally instead of ghosting.
    if (Date.now() < flashUntil.current && flashShowId.current === showId) {
      // Same row stayed on the now-watched episode (e.g. a filtered view):
      // settle filled instead of letting the flash clear it.
      if (isWatched) {
        fillProgress.value = withTiming(1, { duration: TICK_IN_MS });
        tickScale.value = withTiming(1, { duration: TICK_IN_MS });
      }
      return;
    }
    fillProgress.value = isWatched ? 1 : 0;
    tickScale.value = isWatched ? 1 : 0;
    checkBounce.value = 1;
  }, [showId, episodeId, isWatched, fillProgress, tickScale, checkBounce]);

  const handleCheckPress = useCallback(() => {
    if (!isAired && !isWatched) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!isReduceMotionEnabled()) {
      checkBounce.value = withSequence(
        withTiming(0.94, { duration: 80 }),
        withSpring(1, { damping: 20, stiffness: 350 })
      );
      if (!isWatched) {
        flashUntil.current = Date.now() + TICK_TOTAL_MS;
        flashShowId.current = showId;
        fillProgress.value = withSequence(
          withTiming(1, { duration: TICK_IN_MS, easing: Easing.out(Easing.quad) }),
          withDelay(TICK_HOLD_MS, withTiming(0, { duration: TICK_OUT_MS, easing: Easing.in(Easing.quad) }))
        );
        tickScale.value = withSequence(
          withTiming(1, { duration: TICK_IN_MS + 40, easing: Easing.out(Easing.back(2.2)) }),
          withDelay(TICK_HOLD_MS - 40, withTiming(0, { duration: TICK_OUT_MS, easing: Easing.in(Easing.quad) }))
        );
      }
    }
    // Commit at tap time. Keep the show's cell and height while its episode
    // advances; delayed collapse made the next action move off-screen.
    onCheckPress(episodeId);
  }, [showId, episodeId, isAired, isWatched, onCheckPress, checkBounce, fillProgress, tickScale]);

  // Outer bounce wrapper for the checkmark button
  const checkBounceStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkBounce.value }],
  }));

  // The circle: border color + background fill interpolated 0→1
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
    return {
      backgroundColor: bg,
      borderColor,
    };
  });

  // The ✓ tick: scale + slight rotation for a satisfying pop
  const tickStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: tickScale.value },
      {
        rotate: `${interpolate(tickScale.value, [0, 0.5, 1], [-20, 8, 0])}deg`,
      },
    ],
    opacity: tickScale.value,
  }));

  const badge = airDateBadge(airDate);

  return (
    <View style={{ marginBottom: 8 }}>
      <Pressable
        {...highlightProps}
        {...peekProps}
        style={[styles.row, { backgroundColor: highlighted ? c.accentFill : c.glassFill, borderColor: highlighted ? c.accentFill : c.hairline }]}
        onPress={() => router.push(`/show/${showId}`)}
        accessibilityRole="button"
        accessibilityLabel={`${showTitle} — Season ${seasonNumber} Episode ${episodeNumber}`}
      >
        {/* Poster */}
        <Image
          source={posterPath ? { uri: `${POSTER_BASE_URL}${posterPath}` } : undefined}
          style={[styles.poster, { backgroundColor: c.bgElevated }]}
          contentFit="cover"
          transition={150}
          recyclingKey={String(showId)}
          cachePolicy="memory-disk"
        />

        {/* Text column */}
        <View style={styles.textCol}>
          <Text style={[styles.showTitle, { color: highlighted ? c.onAccent : c.textPrimary }]} numberOfLines={1}>
            {showTitle}
          </Text>
          <Text style={[styles.episodeLabel, { color: highlighted ? c.onAccent : c.accentInk }]} numberOfLines={1}>
            S{pad(seasonNumber)} · E{pad(episodeNumber)}
          </Text>
          <Text style={[styles.episodeTitle, { color: highlighted ? c.onAccent : c.textSecondary }]} numberOfLines={1}>
            {episodeTitle}
          </Text>
          {badge && (
            <View
              style={[
                styles.badge,
                { backgroundColor: c.glassFill, borderColor: c.hairline },
                badge.style === 'imminent' && { backgroundColor: c.accentDim, borderColor: c.accentInk },
                highlighted && { backgroundColor: 'transparent', borderColor: c.onAccent },

              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: c.textSecondary },
                  badge.style === 'imminent' && { color: c.accentInk },
                  highlighted && { color: c.onAccent },
                ]}
              >
                {badge.label}
              </Text>
            </View>
          )}
        </View>

        {/* ── Giant Animated Checkmark ── */}
        <Animated.View style={[checkBounceStyle, !isAired && !isWatched && styles.checkDisabled]}>
          <Pressable
            onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
            onLongPress={highlightProps.onLongPress}
            disabled={!isAired && !isWatched}
            hitSlop={12}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isWatched, disabled: !isAired && !isWatched }}
            accessibilityLabel={
              !isAired && !isWatched
                ? "Hasn't aired yet"
                : isWatched
                ? 'Mark as unwatched'
                : 'Mark as watched'
            }
          >
            {/* The animated circle */}
            <Animated.View style={[styles.checkCircle, circleStyle]}>
              {/* The animated tick */}
              <Animated.Text style={[styles.checkMark, { color: c.onAccent }, tickStyle]}>✓</Animated.Text>
            </Animated.View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </View>
  );
}

export default memo(ShowRowComponent);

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
    gap: 3,
  },
  showTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  episodeLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  episodeTitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  checkDisabled: {
    opacity: 0.3,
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
});
