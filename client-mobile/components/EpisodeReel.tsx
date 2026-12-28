// client-mobile/components/EpisodeReel.tsx
// The season as a strip of episode numbers in a Watch List row. The neon frame
// marks the next episode; ticking it slides the strip one episode along.
//
// Only the chips near the current episode are drawn (see lib/episodeReel.ts),
// each at its real place in the season, so a 500-episode season costs the same
// as a short one and the slide is a single transform.

import React, { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { pad } from '../lib/dateFormat';
import { parseReel, REEL_BEFORE } from '../lib/episodeReel';
import { isReduceMotionEnabled } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { EASE_OUT } from './WatchTick';

const GAP = 5;
const MIN_CHIP = 32;
const SEASON_WIDTH = 36;
// Everything in the row that is not chips: list padding (2 x 14), insets
// (2 x 8), poster 56, check 44, two 12 px gaps, the season label and its gap.
const NOT_CHIPS = 28 + 16 + 56 + 44 + 24 + SEASON_WIDTH + GAP;

function EpisodeReelComponent({ showId, season, reel, index, highlighted }: {
  showId: number;
  season: number;
  reel: string;
  /** Position of the current episode in its season, from 0. */
  index: number;
  highlighted: boolean;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const { width } = useWindowDimensions();
  // Whole chips only: they share the space left, so none is cut at the edge.
  const room = Math.max(MIN_CHIP * 2 + GAP, width - NOT_CHIPS);
  const pitch = (room + GAP) / Math.floor((room + GAP) / (MIN_CHIP + GAP));
  const chip = pitch - GAP;
  const chips = useMemo(() => parseReel(reel), [reel]);
  const first = Math.max(0, index - REEL_BEFORE);
  const visible = Math.ceil(room / pitch) + REEL_BEFORE + 1;

  const position = useSharedValue(index);
  const last = useRef({ showId, season, index });
  useLayoutEffect(() => {
    const from = last.current;
    last.current = { showId, season, index };
    // Slide only within one season of one show. A recycled cell, a new season
    // or a big catch-up jump lands in place.
    const step = Math.abs(index - from.index);
    if (from.showId === showId && from.season === season && step > 0 && step < REEL_BEFORE && !isReduceMotionEnabled()) {
      position.value = withDelay(60, withTiming(index, { duration: 300, easing: EASE_OUT }));
    } else if (from.showId !== showId || from.season !== season || step > 0) {
      position.value = index;
    }
  }, [showId, season, index, position]);

  // The frame rests on the second chip, so the last seen episode stays in
  // view; on the first episode there is none, and it rests on the first chip.
  const stripStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -Math.max(position.value - 1, 0) * pitch }] }));
  const frameStyle = useAnimatedStyle(() => ({ transform: [{ translateX: Math.min(position.value, 1) * pitch }] }));

  const look = {
    w: { backgroundColor: highlighted ? c.onAccentTrack : c.accentDim },
    a: { backgroundColor: highlighted ? undefined : c.trackRing },
    u: { borderWidth: 1, borderColor: highlighted ? c.onAccentTrack : c.hairline },
  };
  const ink = { w: c.accentInk, a: c.textTertiary, u: c.textTertiary };

  return (
    <View style={styles.row}>
      <Text style={[styles.season, { color: highlighted ? c.onAccent : c.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {/* Some shows number seasons by year. */}
        {season > 999 ? season : `S${pad(season)}`}
      </Text>
      <View style={[styles.window, { width: room }]}>
        <Animated.View style={[StyleSheet.absoluteFill, stripStyle]}>
          {chips.slice(0, visible).map(({ number, state }, i) => {
            const current = first + i === index;
            return (
              <View key={number} style={[styles.chip, { left: (first + i) * pitch, width: chip }, !current && look[state]]}>
                <Text
                  style={[styles.number, number > 999 && styles.longNumber, { color: highlighted ? c.onAccent : current ? c.textPrimary : ink[state] }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {pad(number)}
                </Text>
              </View>
            );
          })}
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={[styles.chip, styles.frame, { width: chip, borderColor: highlighted ? c.onAccent : c.accentInk }, frameStyle]}
        />
      </View>
    </View>
  );
}

export default memo(EpisodeReelComponent);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: GAP, marginTop: 6 },
  season: { width: SEASON_WIDTH, fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },
  window: { height: 26, overflow: 'hidden' },
  chip: { position: 'absolute', top: 0, bottom: 0, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  frame: { left: 0, borderWidth: 2 },
  number: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  longNumber: { fontSize: 10.5, letterSpacing: -0.4 },
});
