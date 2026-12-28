// client-mobile/components/MovieRow.tsx
// Dense movie row for the Movies Hub (movies.tsx).
// A cinema ticket: poster and title on the body; year, running time and check
// on a tear-off stub. A watched movie is a used ticket: the stub is gone and
// the gap holds the tick and the date.
//
// Tear the stub, then fade before moving between library buckets.
// Animate transforms only so FlashList does not remeasure every frame.

import { SwipeWatched } from './SwipeWatched';
import { useLibraryPoster } from '../store/libraryPosters';
import { flyPoster } from '../lib/posterFlight';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { watchedLabel } from '../lib/dateFormat';
import { useAppTheme } from '../lib/theme';
import { isReduceMotionEnabled } from '../lib/motion';
import { STUB_WIDTH, ticketBody, ticketStub } from '../lib/ticketPath';
import { useCardHighlight } from '../lib/useCardHighlight';
import { useDeferredCommit } from '../lib/useDeferredCommit';
import { useQuickPeek } from './QuickPeek';
import WatchTick, { EASE_OUT, useWatchTick } from './WatchTick';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';
const INSET = 8;
const HEIGHT = 92;

// Tear: the tick draws, the seam opens from the top, the stub drops, then the
// row fades and the movie moves to Watched. Undo: the stub slides back in.
const TEAR_MS = 520;
const TEAR_LEAVE_MS = 470;
const BACK_MS = 260;
const FADE_MS = 190;

export interface MovieRowProps {
  movieId: number;
  title: string;
  posterPath: string | null;
  runtimeMinutes: number;
  genresString: string;
  isWatched: boolean;
  releaseYear?: string;
  /** ISO time it was marked watched, for the used ticket. */
  watchedAt?: string | null;
  /** Whether this movie has released. An unreleased movie can't be marked
   *  watched — the checkmark is disabled + dimmed when false. Defaults true
   *  so callers that don't pass it keep the old behaviour. Mirrors
   *  ShowRow's isAired prop. */
  isReleased?: boolean;
  onSwipeWatched?: (id: number) => void;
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

/** SVG gradients ignore the alpha inside an rgba() colour, so split it out. */
function gradientStop(color: string) {
  const [, rgb, alpha] = /^rgba\((.+),\s*([\d.]+)\)$/.exec(color) ?? [];
  return rgb ? { stopColor: `rgb(${rgb})`, stopOpacity: Number(alpha) } : { stopColor: color };
}

/** The ticket surface: glass gradient, hairline outline, lit top edge. */
function Paper({ d, w, h, from, highlighted }: { d: string; w: number; h: number; from: number; highlighted: boolean }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="ticket" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" {...gradientStop(c.glassGradTop)} />
          <Stop offset="1" {...gradientStop(c.glassGradBot)} />
        </LinearGradient>
      </Defs>
      <Path d={d} fill={highlighted ? c.accentFill : 'url(#ticket)'} stroke={highlighted ? c.onAccentTrack : c.hairline} strokeWidth={1} />
      {!highlighted && <Path d={`M${from} 0.5H${w - (from === 16 ? 8 : 16)}`} stroke={c.edgeLight} strokeOpacity={0.6} strokeWidth={1} />}
    </Svg>
  );
}

// Not memoized before (Phase 74 perf pass) — same fix as ShowRow, same
// reasoning: the Movies Hub list re-rendered every visible row on any
// watchlist mutation anywhere, not just the row that actually changed.
function MovieRowComponent({
  movieId,
  title,
  posterPath: originalPoster,
  runtimeMinutes,
  genresString,
  isWatched,
  releaseYear,
  watchedAt,
  isReleased = true,
  onCheckPress,
  onSwipeWatched,
  onAnimationComplete,
  highlightEnabled = false,
}: MovieRowProps) {
  const router = useRouter();
  const posterPath = useLibraryPoster('movie', movieId, originalPoster);
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { highlighted, highlightProps } = useCardHighlight('movie', movieId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'movie', tmdbId: movieId, title, posterPath, subtitle: [runtimeMinutes ? `${Math.floor(runtimeMinutes / 60)}h ${runtimeMinutes % 60}m` : '', genresString].filter(Boolean).join(' · ') || undefined,
    action: { label: isWatched ? 'Mark unwatched' : 'Mark watched', done: isWatched, disabled: !isReleased && !isWatched, run: () => onCheckPress(movieId) } }), highlightEnabled, { width: styles.poster.width, inset: INSET });
  const deferCommit = useDeferredCommit(movieId);
  const isAnimating = useRef(false);

  const { width: windowWidth } = useWindowDimensions();
  // The list's own padding is 14 a side; onLayout corrects any other host and
  // rows made taller by large system text.
  const [size, setSize] = useState({ w: windowWidth - 28, h: HEIGHT });
  const [phase, setPhase] = useState<'idle' | 'tearing' | 'returning'>('idle');

  // ── Shared animation values ───────────────────────────────────────────
  const tick = useWatchTick(false);
  const seen = useWatchTick(true);
  const stubIn = useSharedValue(isWatched ? 0 : 1);
  const tear = useSharedValue(0);
  const exit = useSharedValue(0);
  const press = useSharedValue(0);

  const rest = useCallback(() => {
    isAnimating.current = false;
    setPhase('idle');
    tick.settle(false);
    stubIn.value = isWatched ? 0 : 1;
    tear.value = 0;
    exit.value = 0;
    press.value = 0;
  }, [isWatched, tick, stubIn, tear, exit, press]);

  // Reset animation state when FlashList recycles this row for a different
  // movie / watched state. Without this, switching WATCH NEXT → WATCHED
  // reuses a row component that is still mid-tear or faded out. Mirrors
  // ShowRow's recycling-reset effect.
  useEffect(rest, [movieId, rest]);

  // A tick can be refused (one request per movie at a time) or fail, and then
  // this same row stays in the list. Bring it back instead of leaving a gap.
  useEffect(() => {
    if (phase === 'idle') return;
    const timer = setTimeout(rest, TEAR_LEAVE_MS + FADE_MS + 700);
    return () => clearTimeout(timer);
  }, [phase, rest]);

  const handleCheckPress = useCallback((swipe = false) => {
    if (isAnimating.current) return;
    // Can't mark an unreleased movie watched. (Un-watching is impossible
    // here anyway since an unreleased movie can't already be watched.)
    if (!isReleased && !isWatched) return;

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const still = isReduceMotionEnabled();

    if (isWatched) {
      if (still) return onCheckPress(movieId);
      isAnimating.current = true;
      setPhase('returning');
      stubIn.value = withTiming(1, { duration: BACK_MS, easing: EASE_OUT });
      exit.value = withDelay(BACK_MS, withTiming(1, { duration: FADE_MS }));
      deferCommit(() => onCheckPress(movieId), BACK_MS + FADE_MS);
      return;
    }

    const complete = swipe ? onSwipeWatched : onAnimationComplete;
    if (!swipe) onCheckPress(movieId);
    if (still) {
      complete?.(movieId);
      return;
    }
    isAnimating.current = true;
    setPhase('tearing');
    tick.play(true);
    tear.value = withTiming(1, { duration: TEAR_MS, easing: Easing.linear });
    exit.value = withDelay(TEAR_LEAVE_MS, withTiming(1, { duration: FADE_MS }));
    // Cleanup also commits the captured movie if this cell leaves early.
    deferCommit(() => complete?.(movieId), TEAR_LEAVE_MS + FADE_MS);
  }, [movieId, isWatched, isReleased, tick, stubIn, tear, exit, deferCommit, onCheckPress, onAnimationComplete, onSwipeWatched]);

  // ── Animated styles ───────────────────────────────────────────────────

  const bodyStyle = useAnimatedStyle(() => ({
    opacity: 1 - exit.value,
    transform: [{ translateX: -10 * exit.value }],
  }));
  const stubStyle = useAnimatedStyle(() => {
    const t = tear.value;
    const fall = Math.max(0, (t - 0.58) / 0.42);
    const back = 1 - stubIn.value;
    // The torn stub fades as it falls; a returned one leaves with the row.
    const gone = t > 0 ? fall * fall : exit.value;
    return {
      opacity: (1 - back) * (1 - gone),
      transform: [
        { translateX: interpolate(t, [0, 0.36, 0.58, 1], [0, 0, 3, 16]) + 18 * back },
        { translateY: 58 * fall * fall },
        { rotate: `${interpolate(t, [0, 0.36, 0.58, 1], [0, 0, 7, 19]) + 4 * back + (t > 0 ? 0 : 1.5 * press.value)}deg` },
      ],
    };
  });
  const gapStyle = useAnimatedStyle(() => ({ opacity: 1 - stubIn.value }));

  const runtime = formatRuntime(runtimeMinutes);
  const genres = genresString.split(/\s*,\s*/).filter(Boolean).join(' · ');
  const used = isWatched ? [releaseYear, runtime].filter(Boolean).join(' · ') : '';
  const quiet = highlighted ? c.onAccent : c.textSecondary;
  const bodyWidth = Math.max(0, size.w - STUB_WIDTH);
  const stubPath = ticketStub(size.h);

  return (
    <View style={{ marginBottom: 8 }}>
      <SwipeWatched id={movieId} clip={phase !== 'tearing'} enabled={!!onSwipeWatched && !isWatched && isReleased} onWatch={() => handleCheckPress(true)}>
      <Pressable
        {...highlightProps}
        {...peekProps}
        style={styles.row}
        onLayout={({ nativeEvent: { layout: { width: w, height: h } } }) => {
          setSize((now) => (Math.abs(now.w - w) < 0.5 && Math.abs(now.h - h) < 0.5 ? now : { w, h }));
        }}
        onPress={(event) => { flyPoster(event, posterPath, true, { width: styles.poster.width, inset: INSET }); router.push(`/movie/${movieId}`); }}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <Animated.View style={[styles.body, bodyStyle]}>
          <Paper d={ticketBody(bodyWidth, size.h)} w={bodyWidth} h={size.h} from={16} highlighted={highlighted} />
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
            {!!genres && <Text style={[styles.meta, { color: quiet }]} numberOfLines={1}>{genres}</Text>}
            {!!used && <Text style={[styles.meta, { color: quiet }]} numberOfLines={1}>{used}</Text>}
          </View>
        </Animated.View>

        <View style={styles.stubSlot}>
          {isWatched && (
            <Animated.View style={[StyleSheet.absoluteFill, gapStyle]}>
              <Pressable
                style={styles.stub}
                onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
                onLongPress={highlightProps.onLongPress}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: true }}
                accessibilityLabel="Mark as unwatched"
              >
                <Svg width={STUB_WIDTH} height={size.h} style={StyleSheet.absoluteFill} pointerEvents="none">
                  <Path d={stubPath} fill="none" stroke={c.textTertiary} strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="4 4" />
                </Svg>
                <WatchTick tick={seen} size={28} highlighted={false} />
                <Text style={[styles.stubSmall, styles.seenDate, { color: c.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {watchedLabel(watchedAt)}
                </Text>
              </Pressable>
            </Animated.View>
          )}
          {(!isWatched || phase === 'returning') && (
            <Animated.View pointerEvents={isWatched ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, styles.hinge, stubStyle]}>
              <Pressable
                style={styles.stub}
                onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
                onLongPress={highlightProps.onLongPress}
                onPressIn={() => { press.value = withTiming(1, { duration: 120, easing: EASE_OUT }); }}
                onPressOut={() => { press.value = withTiming(0, { duration: 140, easing: EASE_OUT }); }}
                disabled={!isReleased || isWatched}
                accessible={!isWatched}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: false, disabled: !isReleased }}
                accessibilityLabel={isReleased ? 'Mark as watched' : "Hasn't released yet"}
              >
                <Paper d={stubPath} w={STUB_WIDTH} h={size.h} from={8} highlighted={highlighted} />
                {!!releaseYear && <Text style={[styles.stubSmall, { color: quiet }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{releaseYear}</Text>}
                {!!runtime && (
                  <Text style={[styles.runtime, runtime.length > 6 && styles.longRuntime, { color: highlighted ? c.onAccent : c.accentInk }]} numberOfLines={1} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit>
                    {runtime}
                  </Text>
                )}
                <View style={!isReleased && styles.checkDisabled}>
                  <WatchTick tick={tick} size={30} highlighted={highlighted} />
                </View>
              </Pressable>
            </Animated.View>
          )}
        </View>
      </Pressable>
      </SwipeWatched>
    </View>
  );
}

export default memo(MovieRowComponent);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', minHeight: HEIGHT },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: INSET, paddingRight: 14 },
  poster: { width: 51, height: 76, borderRadius: 9 },
  textCol: { flex: 1, gap: 3 },
  title: { fontSize: 15, lineHeight: 19, fontWeight: '700', letterSpacing: -0.2 },
  meta: { fontSize: 12, lineHeight: 15, fontWeight: '500', letterSpacing: 0.1 },
  stubSlot: { width: STUB_WIDTH },
  // The seam opens from the top: the stub swings on its bottom corner.
  hinge: { transformOrigin: 'left bottom' },
  stub: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  stubSmall: { fontSize: 11, lineHeight: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  seenDate: { marginTop: 6 },
  runtime: { fontSize: 15, lineHeight: 18, fontWeight: '800', letterSpacing: -0.5, marginTop: 1, marginBottom: 6, fontVariant: ['tabular-nums'] },
  longRuntime: { fontSize: 12.5 },
  checkDisabled: { opacity: 0.3 },
});
