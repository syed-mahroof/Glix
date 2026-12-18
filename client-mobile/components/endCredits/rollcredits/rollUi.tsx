// Roll Credits primitives: look palettes, serif type, slow fade-ins and the film-dressing layers
// (letterbox, noir rain + blinds, technicolor curtains). Entrances replay when a card becomes active
// and settle when it leaves; loops run only while active and never under Reduce Motion.
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HoldPoster } from '../shells/hold';

export type Look = 0 | 1 | 2;
/** What a held line says: the subtitle text and, for a show or film, its poster path. */
export interface Fact { text: string; poster?: string | null }
/** A fact on screen: `bottom` is the held line's bottom edge in window points. */
export interface Said extends Fact { bottom: number }
export interface Pal { bg: string; ink: string; lead: string }
// Premiere (sepia film), Noir (black and white), Technicolor (gold type on a deep red): the mockup's .rc, .rc.v2, .rc.v3.
export const PALS: Record<Look, Pal> = {
  0: { bg: '#0a0908', ink: '#efe7d6', lead: '#efe7d6' },
  1: { bg: '#0a0a0a', ink: '#f2f2f2', lead: '#f2f2f2' },
  2: { bg: '#14070a', ink: '#efe7d6', lead: '#ffd36b' },
};

export interface Rc { active: boolean; reduce: boolean; look: Look; font?: string; italic?: string; tint: string; pal: Pal; say(s: Said | null): void }
export const RcCtx = createContext<Rc>(null as unknown as Rc);
export const useRc = () => useContext(RcCtx);

/** Cormorant when loaded, the app serif until then. */
export const serif = (rc: Pick<Rc, 'font' | 'italic'>, size: number, em = false, extra?: TextStyle): TextStyle =>
  ({ fontSize: size, lineHeight: size * 1.15, ...((em ? rc.italic : rc.font) ? { fontFamily: em ? rc.italic : rc.font, fontWeight: 'normal' } : { fontWeight: '600', fontStyle: em ? 'italic' : 'normal' }), ...extra });

/** Fade + short rise each time the card becomes active; instant under Reduce Motion. */
export function Slow({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { active, reduce } = useRc();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { v.value = 1; return; }
    v.value = 0;
    v.value = withDelay(delay, withTiming(1, { duration: 700 }));
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 10 }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

function useLoop(ms: number) {
  const { active, reduce } = useRc();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!active || reduce) return;
    v.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
    return () => { cancelAnimation(v); v.value = 0; };
  }, [active, reduce, ms, v]);
  return v;
}

/** Decorative layers: no touches, hidden from screen readers. */
const Deco = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, style]}>{children}</View>
);

function Streak({ i, v, h }: { i: number; v: { value: number }; h: number }) {
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: ((v.value + i * 0.37) % 1) * (h + 140) - 70 }] }));
  return <Animated.View style={[styles.streak, { left: `${(i * 53) % 100}%` }, st]} />;
}
/** Noir rain: slanted streaks falling on the UI thread. */
function Rain() {
  const { height: h } = useWindowDimensions();
  const v = useLoop(1400);
  return <Deco style={styles.rain}>{Array.from({ length: 18 }, (_, i) => <Streak key={i} i={i} v={v} h={h} />)}</Deco>;
}
/** Noir blind shadows: slanted light bars. */
function Blinds() {
  const { height: h } = useWindowDimensions();
  return <Deco style={styles.clip}><View style={styles.blinds}>{Array.from({ length: Math.ceil((h * 1.6) / 38) }, (_, i) => <View key={i} style={styles.blind} />)}</View></Deco>;
}

const BANDS = Array.from({ length: 5 }, () => ['#6d0a12', '#9e1b23', '#7a0d16']).flat();
const CURTAIN = BANDS.flatMap((c) => [c, c]) as [string, string, ...string[]];
const LOCS = BANDS.flatMap((_, k) => [k / BANDS.length, (k + 1) / BANDS.length]) as [number, number, ...number[]]; // hard stops: each colour holds its band
/** Technicolor curtains part once when the title card arrives. */
function Curtains() {
  const { width: W } = useWindowDimensions();
  const { active, reduce } = useRc();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { v.value = 1; return; }
    v.value = 0;
    v.value = withDelay(300, withTiming(1, { duration: 1800, easing: Easing.bezier(0.6, 0, 0.2, 1) }));
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, v]);
  const l = useAnimatedStyle(() => ({ transform: [{ translateX: -v.value * W * 0.52 }] }));
  const r = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * W * 0.52 }] }));
  const side = (s: object, pos: object) => (
    <Animated.View style={[styles.curtain, pos, s]}>
      <LinearGradient colors={CURTAIN} locations={LOCS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
  return <Deco>{side(l, { left: 0 })}{side(r, { right: 0 })}</Deco>;
}

/** Film dressing for one page: look layers, then the letterbox bars. `intro` adds the curtains. */
export function Backdrop({ intro }: { intro?: boolean }) {
  const { look, pal } = useRc();
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg }]} />
      {look === 1 ? <><Blinds /><Rain /></> : null}
      {look === 2 && intro ? <Curtains /> : null}
      <Deco>
        <LinearGradient colors={['#000', '#000', 'rgba(0,0,0,0)']} locations={[0, 0.7, 1]} style={[styles.bar, { top: 0 }]} />
        <LinearGradient colors={['rgba(0,0,0,0)', '#000']} locations={[0, 0.3]} style={[styles.bar, { bottom: 0 }]} />
      </Deco>
    </>
  );
}

export const Cap = ({ text, style }: { text: string; style?: StyleProp<TextStyle> }) => {
  const { pal } = useRc();
  return <Text numberOfLines={1} style={[styles.cap, { color: pal.ink }, style]}>{text}</Text>;
};

/** The line being said, kept outside the cards' state: a finger move re-renders only the Subtitle. */
export function useSaid() {
  return useMemo(() => {
    let v: Said | null = null;
    const subs = new Set<() => void>();
    return { get: () => v, say: (s: Said | null) => { v = s; subs.forEach((f) => f()); }, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
  }, []);
}

/** Film subtitle fixed to the screen, above the shell: black backing, italic line, and a film frame for a poster. */
export function Subtitle({ store, reduce, italic }: { store: ReturnType<typeof useSaid>; reduce: boolean; italic?: string }) {
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [now, setNow] = useState(store.get());
  const [shown, setShown] = useState(now); // stays while it fades out
  const v = useSharedValue(0);
  useEffect(() => store.subscribe(() => setNow(store.get())), [store]);
  useEffect(() => {
    if (now) { setShown(now); v.value = reduce ? 1 : withTiming(1, { duration: 190 }); return; }
    v.value = reduce ? 0 : withTiming(0, { duration: 100 });
    const t = setTimeout(() => setShown(null), reduce ? 0 : 110);
    return () => clearTimeout(t);
  }, [now, reduce, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  if (!shown) return null;
  const low = shown.bottom > height - bottom - 212; // the frame would cover the held line: it goes under the chrome
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, st]}>
      <LinearGradient colors={['rgba(0,0,0,0)', '#000']} style={[styles.sub, { height: bottom + 130 }]} />
      {shown.poster ? (
        <View style={[styles.frameRow, low ? { top: top + 62 } : { bottom: bottom + 80 }]}>
          <View style={styles.frame}>
            {(['left', 'right'] as const).map((side) => (
              <View key={side} style={[styles.holes, side === 'left' ? { left: 0 } : { right: 0 }]}>{Array.from({ length: 6 }, (_, i) => <View key={i} style={styles.hole} />)}</View>
            ))}
            <HoldPoster path={shown.poster} w={72} />
          </View>
        </View>
      ) : null}
      {shown.text ? <Text numberOfLines={2} style={[serif({ italic }, 19, true, { color: '#fff', textAlign: 'center' }), styles.subText, { bottom: bottom + 22 }]}>{shown.text}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sub: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  subText: { position: 'absolute', left: 24, right: 24 },
  frameRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  frame: { width: 98, height: 116, backgroundColor: '#15120e', alignItems: 'center', justifyContent: 'center' },
  holes: { position: 'absolute', top: 0, bottom: 0, width: 13, alignItems: 'center', justifyContent: 'space-evenly' },
  hole: { width: 5, height: 7, borderRadius: 1.5, backgroundColor: '#d8cfba' },
  clip: { overflow: 'hidden' },
  rain: { overflow: 'hidden', opacity: 0.6, transform: [{ rotate: '14deg' }, { scale: 1.4 }] },
  streak: { position: 'absolute', top: 0, width: 1, height: 70, backgroundColor: 'rgba(255,255,255,0.25)' },
  blinds: { position: 'absolute', left: '-30%', right: '-30%', top: '-30%', bottom: '-30%', transform: [{ rotate: '-18deg' }], gap: 22 },
  blind: { height: 16, backgroundColor: 'rgba(255,240,220,0.1)' },
  curtain: { position: 'absolute', top: 0, bottom: 0, width: '52%' },
  bar: { position: 'absolute', left: 0, right: 0, height: '13%' },
  cap: { textAlign: 'center', fontSize: 11, fontWeight: '600', letterSpacing: 4, opacity: 0.85 },
});
