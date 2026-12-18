// Small shared pieces for the Terrain cards: palette, pins, key, tiles, entrance.
import React, { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePrefersReducedMotion } from '../../../lib/motion';
import { yScale } from '../../../lib/terrain/fields';
import { X_DOTS_BOTTOM } from '../EditionChrome';

export type Pal = { ink: string; sub: string; accent: string; glass: string; border: string; onAccent: string; /** Soft backing behind big titles. */ halo: string };
const CONTOUR: Pal = { ink: '#fff', sub: 'rgba(255,255,255,0.78)', accent: '#E4FA1A', glass: 'rgba(8,8,16,0.7)', border: 'rgba(255,255,255,0.18)', onAccent: '#111', halo: 'rgba(0,0,0,0.35)' };
const HEAT: Pal = { ...CONTOUR, accent: '#ffc83d', glass: 'rgba(12,6,12,0.7)' };
// Atlas look: the mockup's .tr.v3 paper colours.
const PAPER: Pal = { ink: '#2a1d12', sub: 'rgba(42,29,18,0.78)', accent: '#832f15', glass: 'rgba(255,250,240,0.88)', border: 'rgba(42,29,18,0.2)', onAccent: '#fff', halo: 'rgba(243,234,216,0.9)' };
export const palFor = (look: 0 | 1 | 2): Pal => [CONTOUR, HEAT, PAPER][look];

/** Entrance: a short rise, or nothing under Reduce Motion. */
export function Rise({ reduce, delay = 0, style, pointerEvents, children }: {
  reduce: boolean; delay?: number; style?: StyleProp<ViewStyle>; pointerEvents?: 'none' | 'box-none'; children: React.ReactNode;
}) {
  return <Animated.View entering={reduce ? undefined : FadeInDown.delay(delay).duration(500)} pointerEvents={pointerEvents} style={style}>{children}</Animated.View>;
}

/** Keys, legends and tiles anchor to the bottom: safe-area inset + the dots' gutter (dots sit X_DOTS_BOTTOM up). `lift` stacks above another bottom item. */
export function BottomRise({ reduce, delay = 0, lift = 0, style, children }: { reduce: boolean; delay?: number; lift?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return <Rise reduce={reduce} delay={delay} style={[s.bottom, { bottom: bottom + X_DOTS_BOTTOM + 16 + lift }, style]}>{children}</Rise>;
}

export const Eyebrow = ({ pal, text }: { pal: Pal; text: string }) => (
  <Text numberOfLines={1} style={[s.eyebrow, { color: pal.accent }]}>{text}</Text>
);

/** One-line key in a glass pill, e.g. "Taller = more hours that month". */
export const Legend = ({ pal, text, style }: { pal: Pal; text: string; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.legend, { backgroundColor: pal.glass, borderColor: pal.border }, style]}>
    <View style={[s.ring, { borderColor: pal.accent }]} />
    <Text numberOfLines={1} style={[s.legendText, { color: pal.ink }]}>{text}</Text>
  </View>
);

export const Tile = ({ pal, big, small }: { pal: Pal; big: string; small: string }) => (
  <View style={[s.tile, { backgroundColor: pal.glass, borderColor: pal.border }]}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[s.tileBig, { color: pal.ink }]}>{big}</Text>
    <Text numberOfLines={2} style={[s.tileSmall, { color: pal.sub }]}>{small}</Text>
  </View>
);

export const Tiles = ({ children }: { children: React.ReactNode }) => <View style={s.tiles}>{children}</View>;

/** A label pinned to a landmark at land coords (x, y). It grows towards the side with more room (or left with `rev`), and `value` is never cut. */
export function Pin({ pal, x, y, rank, text, value, rev = x > 0.5, opacity = 1 }: { pal: Pal; x: number; y: number; rank?: string; text: string; value?: string; rev?: boolean; opacity?: number }) {
  const { width: W, height: H } = useWindowDimensions();
  const reduce = usePrefersReducedMotion(), o = useSharedValue(opacity);
  useEffect(() => { o.value = reduce ? opacity : withTiming(opacity, { duration: 120 }); }, [opacity, reduce, o]);
  const fade = useAnimatedStyle(() => ({ opacity: o.value }));
  const px = x * W;
  const maxWidth = Math.max(120, rev ? px + 11 - 8 : W - px - 8);
  return (
    <Animated.View pointerEvents="none" style={[s.pin, { backgroundColor: pal.glass, borderColor: pal.border, top: y * yScale(W, H) * W - 15, maxWidth },
      rev ? { right: W - px - 11, flexDirection: 'row-reverse', paddingLeft: 11, paddingRight: 5 } : { left: px - 11 }, fade]}>
      <View style={[s.pinDot, { backgroundColor: pal.accent }]}>
        <Text style={[s.pinDotText, { color: pal.onAccent }]}>{rank ?? '•'}</Text>
      </View>
      <Text numberOfLines={1} style={[s.pinText, { color: pal.ink }]}>{text}</Text>
      {value ? <Text numberOfLines={1} style={[s.pinText, { color: pal.accent, flexShrink: 0 }]}>{value}</Text> : null}
    </Animated.View>
  );
}

/** While a spot is held the others dim and the held one gives way to its marker. */
export const pinOpacity = (picked: number, i: number) => (picked < 0 ? 1 : picked === i ? 0 : 0.28);

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const s = StyleSheet.create({
  bottom: { position: 'absolute', left: 22, right: 22 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 3, marginBottom: 8 },
  legend: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingLeft: 7, paddingRight: 11, borderRadius: 999, borderWidth: 1, maxWidth: '100%' },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  legendText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -1, textShadowRadius: 12 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, padding: 10, borderRadius: 14, borderWidth: 1 },
  tileBig: { fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  tileSmall: { fontSize: 11, fontWeight: '500' },
  pin: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingLeft: 5, paddingRight: 11, borderRadius: 999, borderWidth: 1 },
  pinDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pinDotText: { fontSize: 11, fontWeight: '800' },
  pinText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
});
