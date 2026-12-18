// Mixtape primitives: look palettes, card-change reveal, rising lines, pops, and the kinetic decor.
// Every entrance replays when its card becomes active and settles to its finished state when it
// leaves, so the outgoing card never goes blank under the next one. Loops run only while active.
import React, { createContext, useContext, useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CreditCard } from '../../../lib/endCredits';

export type Look = 0 | 1 | 2;
export interface Block { bg: string; ink: string; hot: string }
const A = (bg: string, ink: string, hot: string): Block => ({ bg, ink, hot });
// Slot per look: 0 base, 1 and 2 accents, 3 second base. Original/B-Side/Remix from the mockup (.mx, .mx.v2, .mx.v3).
const BLOCKS: Record<Look, Block[]> = {
  0: [A('#1C0B3B', '#fff', '#E4FA1A'), A('#FF3EA5', '#111', '#111'), A('#E4FA1A', '#111', '#111'), A('#2340FF', '#fff', '#E4FA1A')],
  1: [A('#F3EBDD', '#151515', '#FF5A1F'), A('#151515', '#F3EBDD', '#FF5A1F'), A('#151515', '#F3EBDD', '#FF5A1F'), A('#F3EBDD', '#151515', '#FF5A1F')],
  2: [A('#050505', '#fff', '#E4FA1A'), A('#00E5FF', '#050505', '#050505'), A('#FF2BD6', '#050505', '#050505'), A('#050505', '#fff', '#00E5FF')],
};
const SLOT: Record<CreditCard, number> = { intro: 0, time: 1, topShow: 0, topShows: 2, movies: 3, bigScreen: 1, taste: 2, rhythm: 3, type: 0, finale: 0 };
export const blockFor = (look: Look, kind: CreditCard) => BLOCKS[look][SLOT[kind]];
export const TILES: Record<Look, { bg: string; ink: string }[]> = {
  0: [{ bg: '#FF3EA5', ink: '#111' }, { bg: '#E4FA1A', ink: '#111' }, { bg: '#2340FF', ink: '#fff' }, { bg: '#1C0B3B', ink: '#fff' }],
  1: [{ bg: '#FF5A1F', ink: '#151515' }, { bg: '#F3EBDD', ink: '#151515' }, { bg: '#FF5A1F', ink: '#151515' }, { bg: '#F3EBDD', ink: '#151515' }],
  2: [{ bg: '#00E5FF', ink: '#050505' }, { bg: '#E4FA1A', ink: '#050505' }, { bg: '#FF2BD6', ink: '#050505' }, { bg: '#1C0B3B', ink: '#fff' }],
};

/** The held finger's point, read and watched outside React state so a move does not re-render the edition. */
export interface HoldSource { get(): { x: number; y: number } | null; subscribe(fn: () => void): () => void }
export interface Mx { active: boolean; reduce: boolean; look: Look; font?: string; block: Block; hold?: HoldSource; playing?: boolean }
export const MxCtx = createContext<Mx>(null as unknown as Mx);
export const useMx = () => useContext(MxCtx);
export const display = (font: string | undefined, size: number, extra?: TextStyle): TextStyle =>
  ({ fontSize: size, lineHeight: size, letterSpacing: -size * 0.04, ...(font ? { fontFamily: font, fontWeight: 'normal' } : { fontWeight: '900' }), ...extra });

/** 0 -> 1 spring each time the card becomes active (instant under Reduce Motion); finished when it leaves. */
function useEnter(delay: number) {
  const { active, reduce } = useMx();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { v.value = 1; return; }
    v.value = 0;
    v.value = withDelay(delay, withSpring(1, { damping: 12, stiffness: 140 }));
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, delay, v]);
  return v;
}

/** Looping 0 -> 1 (ping-pong with `reverse`); stopped while inactive or under Reduce Motion. */
function useLoop(ms: number, reverse = false) {
  const { active, reduce } = useMx();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!active || reduce) return;
    v.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, reverse);
    return () => cancelAnimation(v);
  }, [active, reduce, ms, reverse, v]);
  return v;
}

/** A line that rises out of a mask. The mask hangs below the line box so g, y and p are not cut. */
export function Ln({ text, size, color, delay = 0, fit = false, lines = 1 }: { text: string; size: number; color?: string; delay?: number; fit?: boolean; lines?: number }) {
  const { font, block } = useMx();
  const v = useEnter(delay);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - v.value) * size * 1.2 * lines }] }));
  return (
    <View style={{ overflow: 'hidden', marginBottom: -size * 0.16 }}>
      <Animated.Text numberOfLines={lines} adjustsFontSizeToFit={fit} minimumFontScale={0.4}
        style={[display(font, size, { color: color ?? block.ink, paddingBottom: size * 0.16 }), st]}>{text}</Animated.Text>
    </View>
  );
}

export function Fade({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const v = useEnter(delay);
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value), transform: [{ translateY: (1 - v.value) * 10 }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

export function Pop({ delay = 0, rotate = 0, style, children }: { delay?: number; rotate?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const v = useEnter(delay);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: v.value }, { rotate: `${rotate - (1 - v.value) * 40}deg` }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

export function SlideIn({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { width: W } = useWindowDimensions();
  const v = useEnter(delay);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - v.value) * W }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** The poster drops in on a spring. */
export function Drop({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { height: H } = useWindowDimensions();
  const v = useEnter(delay);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - v.value) * -H * 0.6 }, { rotate: `${-6 - (1 - v.value) * 24}deg` }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** The look's card change: circle wipe (Original), tape-slide cut (B-Side), shutter (Remix). Plain under Reduce Motion. */
export function Reveal({ children }: { children: React.ReactNode }) {
  const { active, reduce, look } = useMx();
  const { width: W, height: H } = useWindowDimensions();
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { p.value = 1; return; }
    p.value = 0;
    p.value = withTiming(1, { duration: 300, easing: Easing.bezier(0.75, 0, 0.2, 1) }); // ponytail: 300 ms = the shell's outgoing-card hold; the mockup's 750 ms would show a blank gap
    return () => { cancelAnimation(p); p.value = 1; };
  }, [active, reduce, p]);
  const Px = W * 0.12, Py = H, R = Math.hypot(W - Px, H);
  const outer = useAnimatedStyle(() => {
    const s = Math.max(0.02, p.value);
    if (look === 0) return { left: Px - R, top: Py - R, width: 2 * R, height: 2 * R, borderRadius: R, transform: [{ scale: s }] };
    if (look === 1) return { left: W * (1 - p.value), top: 0, width: W * p.value, height: H };
    return { left: 0, top: (H / 2) * (1 - p.value), width: W, height: H * p.value };
  });
  const inner = useAnimatedStyle(() => {
    const s = Math.max(0.02, p.value);
    if (look === 0) return { left: R - Px, top: R - Py, transform: [{ scale: 1 / s }] };
    if (look === 1) return { left: -W * (1 - p.value), top: 0 };
    return { left: 0, top: (-H / 2) * (1 - p.value) };
  });
  return (
    // box-none: on the finale a tap outside its buttons must reach the shell's tap zones behind the card.
    <Animated.View pointerEvents="box-none" style={[styles.clip, outer]}>
      <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', width: W, height: H, transformOrigin: [Px, Py] }, inner]}>{children}</Animated.View>
    </Animated.View>
  );
}

/** Decorative layers: no touches, hidden from screen readers. */
export const Deco = ({ children, ...p }: React.ComponentProps<typeof View>) => (
  <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" {...p} style={[StyleSheet.absoluteFill, p.style]}>{children}</View>
);

const spinStyle = (v: { value: number }) => ({ transform: [{ rotate: `${v.value * 360}deg` }] });

/** The free band between the headline and the bottom stack: its middle, and how far the 342 pt decor must shrink to stay inside it. */
export function decorBand(H: number, top: number, bottom: number) {
  const from = top + 156, free = Math.max(120, H - bottom - 306 - from);
  return { cy: from + free / 2, k: Math.min(1, free / 342) };
}
const useBand = () => { const { height } = useWindowDimensions(), { top, bottom } = useSafeAreaInsets(); return decorBand(height, top, bottom); };

/** Sunburst: 20 rays on a ring, turning slowly. */
export function Burst({ color }: { color: string }) {
  const { width: W } = useWindowDimensions();
  const { cy, k } = useBand();
  const v = useLoop(24000);
  const st = useAnimatedStyle(() => spinStyle(v));
  return (
    <View style={[styles.burst, { left: W / 2 - 260, top: cy - 260, transform: [{ scale: k }] }]}><Animated.View style={[StyleSheet.absoluteFill, st]}>
      {Array.from({ length: 20 }, (_, i) => <View key={i} style={[styles.ray, { backgroundColor: color, transform: [{ rotate: `${i * 18}deg` }, { translateX: 113 }] }]} />)}
    </Animated.View></View>
  );
}

function Blob({ size, x, y, color, ms, outline }: { size: number; x: number; y: number; color: string; ms: number; outline: boolean }) {
  const v = useLoop(ms, true);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value * 170}deg` }, { scaleX: 1 + v.value * 0.14 }, { scaleY: 1.1 - v.value * 0.1 }] }));
  return <Animated.View style={[{ position: 'absolute', left: x - size / 2, top: y - size * 0.43, width: size, height: size * 0.86, borderRadius: size / 2 }, outline ? { borderWidth: 3, borderColor: '#00E5FF' } : { backgroundColor: color }, st]} />;
}
/** Three morphing shapes (outlined in Remix, none in B-Side), kept clear of the close button, headline and stack. */
export function Blobs() {
  const { look } = useMx();
  const { width: W } = useWindowDimensions();
  const { cy, k } = useBand();
  if (look === 1) return null;
  const o = look === 2;
  return (
    <Deco>
      <Blob size={300 * k} x={W - 90 * k} y={cy} color="#E4FA1A" ms={9000} outline={o} />
      <Blob size={150 * k} x={35 * k} y={cy + 80 * k} color="#FF3EA5" ms={7000} outline={o} />
      <Blob size={70 * k} x={W * 0.36} y={cy - 110 * k} color="#2340FF" ms={5000} outline={o} />
    </Deco>
  );
}

function Row({ text, fill, i }: { text: string; fill: boolean; i: number }) {
  const { font } = useMx();
  const { width: W } = useWindowDimensions();
  const v = useLoop(9000, true); // ponytail: ping-pong, not the mockup's endless slide (no seam to measure)
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: (i % 2 ? v.value - 1 : -v.value) * W * 0.5 }] }));
  return (
    <Animated.View style={[{ width: W * 3, marginLeft: -W }, st]}>
      <Text numberOfLines={1} style={display(font, 66, { color: fill ? '#E4FA1A' : 'rgba(255,255,255,0.28)' })}>{text}</Text>
    </Animated.View>
  );
}
/** Kinetic type rows behind the #1 title. */
export function Rows({ words }: { words: { text: string; fill?: boolean }[] }) {
  return (
    <Deco testID="mx-rows" style={styles.rows}>
      {words.map((w, i) => <Row key={i} i={i} text={w.text} fill={!!w.fill} />)}
    </Deco>
  );
}

/** B-Side intro: a cassette with two turning reels. */
export function Tape({ top }: { top: number }) {
  const { font } = useMx();
  const v = useLoop(2400);
  const st = useAnimatedStyle(() => spinStyle(v));
  const reel = (side: object) => (
    <Animated.View style={[styles.reel, side, st]}><View style={styles.spoke} /><View style={[styles.spoke, { transform: [{ rotate: '90deg' }] }]} /></Animated.View>
  );
  return (
    <Deco style={{ position: 'absolute', left: 40, right: 40, top, bottom: undefined, height: 150, borderRadius: 14, backgroundColor: '#151515' }}>
      <View style={styles.tapeLabel} />
      <Text style={[display(font, 19, { color: '#151515', position: 'absolute', left: 26, top: 25 })]}>B-SIDE</Text>
      {reel({ left: 34 })}{reel({ right: 34 })}
    </Deco>
  );
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', overflow: 'hidden' },
  burst: { position: 'absolute', width: 520, height: 520 },
  ray: { position: 'absolute', left: 217, top: 253, width: 86, height: 14 },
  rows: { transform: [{ rotate: '-12deg' }], justifyContent: 'center', gap: 2, top: '-10%', bottom: '-10%' },
  tapeLabel: { position: 'absolute', left: 14, right: 14, top: 14, height: 44, borderRadius: 6, backgroundColor: '#FF5A1F' },
  reel: { position: 'absolute', top: 70, width: 58, height: 58, borderRadius: 29, borderWidth: 6, borderColor: '#F3EBDD', alignItems: 'center', justifyContent: 'center' },
  spoke: { position: 'absolute', width: 34, height: 8, backgroundColor: '#F3EBDD' },
});
