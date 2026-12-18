// Terrain's hold marker: a crosshair and ring on the held landmark, with a flag that says what it is.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { HoldCtx, HoldPoster, nearest, type Axis } from '../shells/hold';
import type { Pal } from './terrainUi';

/** One landmark that can be held, in screen points. Lines without text are left out; with none, the flag is not drawn. */
export interface Spot { x: number; y: number; title: string; lines: string[]; poster?: string | null }

/** Index of the spot nearest the held finger, or -1 when not holding. */
export function useSpot(spots: { x: number; y: number }[], axis: 'x' | 'xy'): number {
  const hold = useContext(HoldCtx), latest = useRef(spots), [i, setI] = useState(-1);
  latest.current = spots;
  useEffect(() => {
    const sync = () => { const p = hold.get(); setI(p ? nearest(latest.current.map((s) => ({ x: s.x, y: s.y, w: 0, h: 0 })), p, axis as Axis) : -1); };
    sync();
    return hold.subscribe(sync);
  }, [hold, axis]);
  return i;
}

const GAP = 24, EDGE = 10;

export function Marker({ pal, reduce, spot, headBottom, centre }: { pal: Pal; reduce: boolean; spot?: Spot; headBottom: number; centre?: { x: number; y: number } }) {
  const { width: W, height: H } = useWindowDimensions();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => { if (!spot) setSize(null); }, [spot]);
  if (!spot) return null;
  const lines = spot.lines.filter(Boolean);
  if (!lines.length) return null;
  const { x, y } = spot, w = size?.w ?? 0, h = size?.h ?? 0;
  let left = Math.max(EDGE, Math.min(W - EDGE - w, x - w / 2)), top = y - GAP - h;
  if (top < headBottom) top = y + GAP;
  if (centre) { left = centre.x - w / 2; top = centre.y - h / 2; }
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}
      entering={reduce ? undefined : FadeIn.duration(180)} exiting={reduce ? undefined : FadeOut.duration(120)}>
      <View style={[styles.v, { left: x, height: H, backgroundColor: pal.accent }]} />
      <View style={[styles.hz, { top: y, width: W, backgroundColor: pal.accent }]} />
      <View style={[styles.ring, { left: x - 13, top: y - 13, borderColor: pal.accent }]}><View style={[styles.dot, { backgroundColor: pal.accent }]} /></View>
      <View testID="terrain-flag" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={[styles.flag, { backgroundColor: pal.accent, maxWidth: W - 2 * EDGE, left, top, opacity: size ? 1 : 0 }]}>
        <HoldPoster path={spot.poster} w={50} style={{ marginRight: 10, borderRadius: 4 }} />
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={[styles.title, { color: pal.onAccent }]}>{spot.title}</Text>
          {lines.map((l) => <Text key={l} style={[styles.line, { color: pal.onAccent }]}>{l}</Text>)}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  v: { position: 'absolute', top: 0, width: 1, opacity: 0.55 },
  hz: { position: 'absolute', left: 0, height: 1, opacity: 0.55 },
  ring: { position: 'absolute', width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  flag: { position: 'absolute', flexDirection: 'row', alignItems: 'center', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  title: { fontSize: 17, fontWeight: '800' },
  line: { fontSize: 12, fontWeight: '600' },
});
