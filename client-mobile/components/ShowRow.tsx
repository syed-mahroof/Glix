import { SwipeWatched } from './SwipeWatched';
import { useLibraryPoster } from '../store/libraryPosters';
import { flyPoster } from '../lib/posterFlight';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { airLabel } from '../lib/dateFormat';
import { isReduceMotionEnabled } from '../lib/motion';
import { useCardHighlight } from '../lib/useCardHighlight';
import { useAppTheme } from '../lib/theme';
import EpisodeReel from './EpisodeReel';
import { useQuickPeek } from './QuickPeek';
import WatchTick, { EASE_OUT, TICK_MS, useWatchTick } from './WatchTick';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

const INSET = 8;

// Watch-tick flash. The row advances to the next episode the instant you tap
// (commit at tap time), so the tick can't sit on the row the way the movie
// ticket's does. Instead it flashes over the advancing row while the reel
// slides one episode along. It never blocks the next tap, so marking a run of
// episodes stays as fast as you can tap.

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
  /** The season around this episode, from lib/episodeReel.ts. Two plain values,
   *  not an array, so memo() holds. */
  reel?: string;
  reelIndex?: number;
  /** Whether this episode has aired. A future episode can't be marked
   *  watched — the checkmark is disabled + dimmed when false. Defaults true
   *  so callers that don't pass it keep the old behaviour. */
  isAired?: boolean;
  onSwipeWatched?: (id: number) => void;
  onCheckPress: (episodeId: number) => void;
  highlightEnabled?: boolean;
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
  posterPath: originalPoster,
  seasonNumber,
  episodeNumber,
  episodeTitle,
  episodeId,
  airDate,
  isWatched,
  reel = `${episodeNumber}a`,
  reelIndex = 0,
  isAired = true,
  onCheckPress,
  onSwipeWatched,
  highlightEnabled = false,
}: ShowRowProps) {
  const router = useRouter();
  const posterPath = useLibraryPoster('show', showId, originalPoster);
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { highlighted, highlightProps } = useCardHighlight('show', showId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'show', tmdbId: showId, title: showTitle, posterPath, subtitle: episodeTitle || undefined,
    badge: `S${String(seasonNumber).padStart(2, '0')} · E${String(episodeNumber).padStart(2, '0')}`,
    action: { label: isWatched ? 'Episode watched' : 'Mark episode watched', done: isWatched, disabled: isWatched || !isAired, run: () => onCheckPress(episodeId) } }), highlightEnabled, { width: styles.poster.width, inset: INSET });
  const tick = useWatchTick(isWatched);
  const checkScale = useSharedValue(1);
  const metaIn = useSharedValue(1);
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
      if (isWatched) tick.settle(true);
      return;
    }
    tick.settle(isWatched);
    metaIn.value = 1;
  }, [showId, episodeId, isWatched, tick, metaIn]);

  const handleCheckPress = useCallback((swipe = false) => {
    if (!isAired && !isWatched) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!isWatched && !isReduceMotionEnabled()) {
      flashUntil.current = Date.now() + TICK_MS;
      flashShowId.current = showId;
      tick.play(false);
      // The next episode's title rises in as the reel slides.
      metaIn.value = withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 260, easing: EASE_OUT }));
    }
    // Commit at tap time. Keep the show's cell and height while its episode
    // advances; delayed collapse made the next action move off-screen.
    if (swipe) onSwipeWatched?.(episodeId);
    else onCheckPress(episodeId);
  }, [onSwipeWatched, showId, episodeId, isAired, isWatched, onCheckPress, tick, metaIn]);

  const checkStyle = useAnimatedStyle(() => ({ transform: [{ scale: checkScale.value }] }));
  const metaStyle = useAnimatedStyle(() => ({
    opacity: metaIn.value,
    transform: [{ translateY: 6 * (1 - metaIn.value) }],
  }));

  const date = airLabel(airDate, isAired);
  const quiet = highlighted ? c.onAccent : c.textSecondary;

  return (
    <View style={{ marginBottom: 8 }}>
      <SwipeWatched id={episodeId} enabled={!!onSwipeWatched && !isWatched && isAired} onWatch={() => handleCheckPress(true)}>
      <Pressable
        {...highlightProps}
        {...peekProps}
        style={[styles.row, { backgroundColor: highlighted ? c.accentFill : undefined, borderColor: highlighted ? c.accentFill : c.hairline }]}
        onPress={(event) => { flyPoster(event, posterPath, false, { width: styles.poster.width, inset: INSET }); router.push(`/show/${showId}`); }}
        accessibilityRole="button"
        accessibilityLabel={`${showTitle} — Season ${seasonNumber} Episode ${episodeNumber}`}
      >
        {!highlighted && (
          <>
            <LinearGradient colors={[c.glassGradTop, c.glassGradBot]} style={StyleSheet.absoluteFill} />
            <View style={[styles.edgeLight, { backgroundColor: c.edgeLight }]} />
          </>
        )}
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
          <Text style={[styles.showTitle, { color: highlighted ? c.onAccent : c.textPrimary }]} numberOfLines={2}>
            {showTitle}
          </Text>
          <Animated.View style={[styles.meta, metaStyle]}>
            {!!episodeTitle && <Text style={[styles.metaText, styles.episodeTitle, { color: quiet }]} numberOfLines={1}>{episodeTitle}</Text>}
            {!!episodeTitle && date && <Text style={[styles.metaText, { color: quiet }]}> · </Text>}
            {date && (
              <Text style={[styles.metaText, { color: quiet }, date.soon && { color: highlighted ? c.onAccent : c.accentInk, fontWeight: '700' }]} numberOfLines={1}>
                {date.text}
              </Text>
            )}
          </Animated.View>
          <EpisodeReel showId={showId} season={seasonNumber} reel={reel} index={reelIndex} highlighted={highlighted} />
        </View>

        {/* ── Check ── */}
        <Animated.View style={[checkStyle, !isAired && !isWatched && styles.checkDisabled]}>
          <Pressable
            onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
            onLongPress={highlightProps.onLongPress}
            onPressIn={() => { checkScale.value = withTiming(0.94, { duration: 100 }); }}
            onPressOut={() => { checkScale.value = withTiming(1, { duration: 140, easing: EASE_OUT }); }}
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
            <WatchTick tick={tick} size={44} highlighted={highlighted} />
          </Pressable>
        </Animated.View>
      </Pressable>
      </SwipeWatched>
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
    padding: INSET,
    paddingRight: 12,
    overflow: 'hidden',
  },
  edgeLight: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth, opacity: 0.6 },
  poster: { width: 56, height: 84, borderRadius: 10 },
  textCol: { flex: 1 },
  showTitle: { fontSize: 15, lineHeight: 18, fontWeight: '700', letterSpacing: -0.2 },
  meta: { flexDirection: 'row', marginTop: 1 },
  metaText: { fontSize: 12, lineHeight: 15, fontWeight: '500' },
  episodeTitle: { flexShrink: 1 },
  checkDisabled: { opacity: 0.3 },
});
