// Box Office building blocks: look context, curtain scene, split-flap text, bulb-chase sign, letterboard.
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bulbPositions } from './bulbs';
import { PALS, type Pal } from './marqueeLook';

export interface Mq { look: 0 | 1 | 2; pal: Pal; font?: string; active: boolean; reduce: boolean }
export const MqCtx = createContext<Mq>(null as unknown as Mq);
export const useMq = () => useContext(MqCtx);
export const palFor = (look: 0 | 1 | 2) => PALS[look];

export const bebas = (font: string | undefined, size: number, extra?: TextStyle): TextStyle =>
  ({ fontSize: size, ...(font ? { fontFamily: font, fontWeight: 'normal' } : { fontWeight: '800' }), ...extra });

const CYCLE = 900, PHASES = 3; // each bulb lights for a third of a 0.9 s cycle: ~1.1 Hz, under the 3 flashes/s limit
const BULB = 9, SIGN_LINE = 2; // bulbs sit inside the sign's border, so they are laid out from the inner box

/** Card background: look gradient, plus curtain folds in the Lobby look. */
export function Scene({ children }: { children?: React.ReactNode }) {
  const { pal, look } = useMq();
  return (
    <>
      <LinearGradient colors={pal.bg} style={StyleSheet.absoluteFill} />
      {look === 0 ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.curtain]}>
          {Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? 'rgba(0,0,0,0.28)' : 'transparent' }} />)}
        </View>
      ) : null}
      {children}
    </>
  );
}

/** Centred content column that clears the chrome (top) and the dots (bottom). */
export function Body({ children, onLayout }: { children: React.ReactNode; onLayout?: (e: LayoutChangeEvent) => void }) {
  const { top } = useSafeAreaInsets();
  return <View testID="mq-body" onLayout={onLayout} style={[styles.body, { paddingTop: top + 64 }]}>{children}</View>;
}

/** One line of small copy pinned above the bottom edge (`hidden`: kept in place, not drawn). */
export function Note({ text, hidden }: { text: string; hidden?: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const { pal, reduce } = useMq();
  return (
    <Animated.View testID="mq-note" entering={reduce ? undefined : FadeInDown.delay(900).duration(500)} style={[styles.note, { bottom: bottom + 24 }, hidden && { opacity: 0 }]}>
      <Text style={[styles.noteText, { color: pal.sub }]}>{text}</Text>
    </Animated.View>
  );
}

export function Rise({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { reduce } = useMq();
  return <Animated.View entering={reduce ? undefined : FadeInDown.delay(delay).duration(400)} style={style}>{children}</Animated.View>;
}

/** Split-flap: the shown string is `alt` while `on`, else `text`. A change folds (110 ms), swaps, opens (140 ms); `v` is the fold (1 = open).
 *  A retarget mid-flip folds again and swaps to the latest target; Reduce Motion swaps at once. */
export function useFlip(text: string, alt: string | null | undefined, on: boolean | undefined) {
  const { reduce } = useMq();
  const target = on && alt ? alt : text;
  const [shown, setShown] = useState(target);
  const v = useSharedValue(1);
  const cur = useRef(target), want = useRef(target), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  want.current = target;
  useEffect(() => {
    if (reduce) { if (timer.current) clearTimeout(timer.current); timer.current = null; v.value = 1; cur.current = target; setShown(target); return; }
    if (target === cur.current && !timer.current) return;
    if (timer.current) clearTimeout(timer.current);
    v.value = withTiming(0, { duration: 110 });
    timer.current = setTimeout(() => { timer.current = null; cur.current = want.current; setShown(want.current); v.value = withTiming(1, { duration: 140 }); }, 110);
  }, [target, reduce, v]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return { shown, v };
}

function Tile({ c, i, v, size, color }: { c: string; i: number; v: SharedValue<number>; size: number; color?: string }) {
  const { pal, font } = useMq();
  const o = Math.min(i, 10) * 0.02; // later tiles trail the first a little
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.min(1, Math.max(0, (v.value - o) / (1 - o))) }] }));
  return (
    <Animated.View style={[styles.tile, { width: size * 0.66, height: size * 1.12, backgroundColor: pal.flapBg }, style]}>
      <Text style={[bebas(font, size, { lineHeight: size * 1.12, color: color ?? pal.flapInk }), styles.tileText]}>{c}</Text>
    </Animated.View>
  );
}

/** Split-flap word: one dark tile per character. `size` may be a function of the shown length (tiles refit when the text changes). */
export function Flap({ text, size, color, alt, on }: { text: string; size: number | ((len: number) => number); color?: string; alt?: string | null; on?: boolean }) {
  const { shown, v } = useFlip(text, alt, on);
  const s = typeof size === 'function' ? size(shown.length) : size;
  return (
    <View testID="mq-flap" accessibilityLabel={text} style={styles.flap}>
      {shown.split('').map((c, i) => <Tile key={i} c={c} i={i} v={v} size={s} color={color} />)}
    </View>
  );
}

/** A highlight that fades in (120 ms) and out (80 ms); instant under Reduce Motion. */
export function Hl({ on, style }: { on: boolean; style: StyleProp<ViewStyle> }) {
  const { reduce } = useMq();
  const o = useSharedValue(0);
  useEffect(() => { o.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: on ? 120 : 80 }); }, [on, reduce, o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[style, st]} />;
}

function Phase({ k, t, steady, w, h, pts }: { k: number; t: SharedValue<number>; steady: SharedValue<number>; w: number; h: number; pts: { x: number; y: number }[] }) {
  const { pal } = useMq();
  const style = useAnimatedStyle(() => ({ opacity: steady.value || (((t.value - k / PHASES + 1) % 1) < 0.33 ? 1 : 0) }));
  return (
    <Animated.View testID="mq-bulb-on" pointerEvents="none" style={[{ position: 'absolute', width: w, height: h }, style]}>
      {pts.map((p, i) => (i % PHASES === k ? <View key={i} style={[styles.bulb, styles.glow, { left: p.x - BULB / 2, top: p.y - BULB / 2, backgroundColor: pal.bulbOn, shadowColor: pal.bulbOn }]} /> : null))}
    </Animated.View>
  );
}

/** The chasing bulbs. ONE shared clock drives three phase groups (0.3 s apart); paused when inactive, steadily lit under Reduce Motion. */
function Bulbs({ w, h }: { w: number; h: number }) {
  const { pal, active, reduce } = useMq();
  const t = useSharedValue(0), steady = useSharedValue(reduce ? 1 : 0);
  const pts = useMemo(() => bulbPositions(w, h), [w, h]);
  useEffect(() => { steady.value = reduce ? 1 : 0; }, [reduce, steady]);
  useEffect(() => {
    if (!active || reduce) { cancelAnimation(t); return; }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: CYCLE, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [active, reduce, t]);
  return (
    <View testID="mq-bulbs" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {pts.map((p, i) => <View key={i} testID="mq-bulb" style={[styles.bulb, { left: p.x - BULB / 2, top: p.y - BULB / 2, backgroundColor: pal.bulbOff }]} />)}
      {[0, 1, 2].map((k) => <Phase key={k} k={k} t={t} steady={steady} w={w} h={h} pts={pts} />)}
    </View>
  );
}

/** The marquee sign: framed box with bulbs laid out from its own onLayout. */
export function Sign({ children }: { children: React.ReactNode }) {
  const { pal } = useMq();
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View testID="mq-sign" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width - 2 * SIGN_LINE, h: e.nativeEvent.layout.height - 2 * SIGN_LINE })}
      style={[styles.sign, { backgroundColor: pal.signBg, borderColor: pal.signLine }]}>
      {children}
      {size.w > 0 ? <Bulbs w={size.w} h={size.h} /> : null}
    </View>
  );
}

export type LRow = string | { text: string; alt?: string | null; poster?: string | null };

function LineRow({ text, alt, on, color }: { text: string; alt?: string | null; on: boolean; color: string }) {
  const { font } = useMq();
  const { shown, v } = useFlip(text, alt, on);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: v.value }] }));
  return (
    <Animated.View style={style}>
      <Text testID="mq-lrow" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[bebas(font, 27, { letterSpacing: shown === alt && shown.length > 24 ? 1 : 3, lineHeight: 36, color })]}>{shown}</Text>
    </Animated.View>
  );
}

/** Felt letterboard: one line per row, the first row (the header, never an item) in the look's bar colour.
 *  `refs`/`picked` come from useHoldPick over rows 1..n; a held row shows its `alt` as one folded line. */
export function Letterboard({ rows, refs, picked = -1, onLayout }: { rows: LRow[]; refs?: React.RefObject<View | null>[]; picked?: number; onLayout?: (e: LayoutChangeEvent) => void }) {
  const { pal } = useMq();
  return (
    <View testID="mq-board" onLayout={onLayout} style={[styles.lboard, { borderColor: pal.board }]}>
      {rows.map((t, i) => {
        const { text, alt } = typeof t === 'string' ? { text: t, alt: null } : t;
        const on = i > 0 && picked === i - 1 && !!alt;
        return (
          <Rise key={i} delay={200 + i * 150}>
            <View ref={i > 0 ? refs?.[i - 1] : undefined} collapsable={false} testID={i > 0 ? `mq-item-${i - 1}` : undefined} style={styles.lline}>
              <Hl on={on} style={styles.lhl} />
              <LineRow text={text} alt={alt} on={on} color={i === 0 || on ? pal.flapInk : '#f4f4f4'} />
            </View>
          </Rise>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  curtain: { flexDirection: 'row' },
  body: { ...StyleSheet.absoluteFillObject, paddingHorizontal: 18, paddingBottom: 72, justifyContent: 'center' },
  note: { position: 'absolute', left: 24, right: 24 },
  noteText: { fontSize: 13, fontWeight: '600', lineHeight: 19, textAlign: 'center' },
  flap: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'nowrap' },
  tile: { marginHorizontal: 1.5, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  tileText: { textAlign: 'center' },
  bulb: { position: 'absolute', width: BULB, height: BULB, borderRadius: BULB / 2 },
  glow: { shadowOpacity: 0.9, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  sign: { borderRadius: 16, borderWidth: SIGN_LINE, paddingTop: 40, paddingBottom: 34, paddingHorizontal: 20, alignItems: 'center' },
  lboard: { borderWidth: 12, borderRadius: 6, backgroundColor: '#161616', paddingVertical: 16, paddingHorizontal: 14 },
  lline: { height: 40, justifyContent: 'center', paddingHorizontal: 4 },
  lhl: { ...StyleSheet.absoluteFillObject, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.07)' },
});
