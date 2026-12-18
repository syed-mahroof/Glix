// Late Night building blocks: look context, CRT scene overlays, static burst, RGB-split number.
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type TextStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HoldPoster, useHoldPick } from '../shells/hold';
import { BURST_MS, JITTER_PERIOD_MS, PALS, ROLL_MS, TRACK_MS, type Pal } from './channelLook';

export interface Ch { look: 0 | 1 | 2; pal: Pal; font?: string; active: boolean; reduce: boolean; year: number }
export const ChCtx = createContext<Ch>(null as unknown as Ch);
export const useCh = () => useContext(ChCtx);
export const palFor = (look: 0 | 1 | 2) => PALS[look];

export const vt = (font: string | undefined, size: number, extra?: TextStyle): TextStyle =>
  ({ fontSize: size, ...(font ? { fontFamily: font, fontWeight: 'normal' } : { fontFamily: 'monospace', fontWeight: '700' }), ...extra });

const NOISE = Array.from({ length: 22 }, (_, i) => ({ w: 20 + ((i * 37) % 80), g: 90 + ((i * 53) % 150), t: (i * 100) / 22 }));

// No burst within BURST_LOCKOUT_MS of the previous one (any card), so rapid dot taps stay under 3 flashes per second.
const BURST_LOCKOUT_MS = 350;
let lastBurstAt = -Infinity;
export function claimBurst(now = Date.now()): boolean {
  if (now - lastBurstAt < BURST_LOCKOUT_MS) return false;
  lastBurstAt = now;
  return true;
}

/** Static burst: one grey-noise fade-out over BURST_MS when the card becomes active. Decorative; absent under Reduce Motion. */
function Burst() {
  const { active } = useCh();
  const o = useSharedValue(0);
  const prev = useRef(active);
  useEffect(() => {
    if (active && !prev.current && claimBurst()) { o.value = 0.6; o.value = withTiming(0, { duration: BURST_MS, easing: Easing.out(Easing.quad) }); }
    prev.current = active;
  }, [active, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View testID="ch-burst" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.burst, style]}>
      {NOISE.map((n, i) => <View key={i} style={{ position: 'absolute', left: 0, width: `${n.w}%`, top: `${n.t}%`, height: '5%', backgroundColor: `rgb(${n.g},${n.g},${n.g})` }} />)}
      {NOISE.map((n, i) => <View key={`r${i}`} style={{ position: 'absolute', right: 0, width: `${100 - n.w}%`, top: `${n.t}%`, height: '5%', backgroundColor: `rgb(${255 - n.g},${255 - n.g},${255 - n.g})` }} />)}
    </Animated.View>
  );
}

/** Slow translating bar (rolling hold bar / VHS tracking). One smooth linear loop, only while active. */
function Roller({ testID, from, to, ms, reverse, style }: { testID: string; from: number; to: number; ms: number; reverse: boolean; style: object }) {
  const { active, reduce } = useCh();
  const y = useSharedValue(reduce ? (from + to) / 2 : from);
  useEffect(() => {
    if (!active || reduce) { cancelAnimation(y); return; }
    y.value = from;
    y.value = withRepeat(withTiming(to, { duration: ms, easing: Easing.linear }), -1, reverse);
    return () => cancelAnimation(y);
  }, [active, reduce, from, to, ms, reverse, y]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View testID={testID} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[style, a]} />;
}

/** Card background and CRT overlays for the look. `ch` is the on-screen channel number. */
export function Scene({ ch, children }: { ch: number; children?: React.ReactNode }) {
  const { look, pal, font, reduce, year } = useCh();
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg }]} />
      {children}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.7)', 'transparent', 'transparent', 'rgba(0,0,0,0.7)']} locations={[0, 0.18, 0.82, 1]} style={StyleSheet.absoluteFill} />
      {look === 2 ? (
        <>
          <Text testID="ch-ttx" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" numberOfLines={1} style={[vt(font, 20, { color: '#ffff00', backgroundColor: '#000', position: 'absolute', left: 14, right: 14, top: top + 60 })]}>P100 GLIX 100 DEC31</Text>
          <View pointerEvents="none" style={[styles.strip, { bottom: 0 }]}>{['#f00', '#0f0', '#ff0', '#00f', '#f0f', '#0ff', '#fff'].map((c) => <View key={c} style={{ flex: 1, backgroundColor: c }} />)}</View>
        </>
      ) : (
        <>
          <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[vt(font, look === 1 ? 30 : 36, { color: pal.osd, position: 'absolute', top: top + 58, right: 20 }), look === 1 ? styles.vhsText : styles.glow]}>
            {`${look === 1 ? 'PLAY ▶ ' : ''}CH ${ch}`}
          </Text>
          {reduce ? null : <Roller testID="ch-roll" from={-90} to={height} ms={ROLL_MS} reverse={false} style={[styles.roll, { backgroundColor: 'rgba(255,255,255,0.06)' }]} />}
        </>
      )}
      {look === 1 ? (
        <>
          <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[vt(font, 18, { color: '#fff', lineHeight: 18, position: 'absolute', left: 18, top: top + 58 }), styles.stampShadow]}>{`DEC 31 ${year}\n11:59 PM`}</Text>
          {reduce ? null : <Roller testID="ch-vhs" from={height * 0.86} to={height * 0.93} ms={TRACK_MS} reverse style={styles.vhs} />}
        </>
      ) : null}
      {reduce ? null : <Burst />}
    </>
  );
}

/** Big number with an RGB split that slides smoothly (period JITTER_PERIOD_MS), not a hard step. */
export function Jitter({ text, size, color }: { text: string; size: number; color: string }) {
  const { active, reduce, font } = useCh();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!active || reduce) { cancelAnimation(p); return; }
    p.value = withRepeat(withTiming(1, { duration: JITTER_PERIOD_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(p);
  }, [active, reduce, p]);
  const red = useAnimatedStyle(() => ({ transform: [{ translateX: 3 - p.value * 5 }, { translateY: p.value }] }));
  const cyan = useAnimatedStyle(() => ({ transform: [{ translateX: -3 + p.value * 5 }, { translateY: -p.value }] }));
  const base = vt(font, size, { lineHeight: size * 0.9, textAlign: 'center' });
  return (
    <View>
      <Animated.Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" numberOfLines={1} adjustsFontSizeToFit style={[base, styles.layer, { color: 'rgba(255,0,90,0.75)' }, red]}>{text}</Animated.Text>
      <Animated.Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" numberOfLines={1} adjustsFontSizeToFit style={[base, styles.layer, { color: 'rgba(0,170,255,0.75)' }, cyan]}>{text}</Animated.Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[base, { color }]}>{text}</Text>
    </View>
  );
}

/** What a held row says: a title and up to two lines, with a poster for shows and films. */
export interface Info { title: string; lines: string[]; poster?: string | null }
const BANNER_H = (n: number) => 28 + Math.max(52, 12 + n * 22); // estimate, to decide up or down

/** Hold picking for a list of rows (`null` = nothing to say). `refs[i]` goes on row i; `picked` is -1 for a row without info.
 *  `up`: the held row would sit under the banner, so the banner moves to the top. */
export function useInfo(infos: (Info | null)[]) {
  const { refs, picked: p } = useHoldPick(infos.length, 'y');
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const info = infos[p] ?? null, picked = info ? p : -1, n = info?.lines.length ?? 0;
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (picked >= 0) refs[picked].current?.measureInWindow((_x, y, _w, h) => setUp(y + h > height - bottom - 20 - BANNER_H(n)));
  }, [picked, refs, height, bottom, n]);
  return { refs, picked, info, up };
}

/** A row's highlight: fades in over 120 ms (instant under Reduce Motion). Decorative. */
export function Fade({ on, style }: { on: boolean; style: object }) {
  const { reduce } = useCh();
  const o = useSharedValue(0);
  useEffect(() => { o.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 120 }); }, [on, reduce, o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[style, a]} />;
}

/** OSD info box for the held row. Draw it after `Scene` so the CRT shading does not darken it. Never shown before the first hold. */
export function InfoBanner({ info, up }: { info: Info | null; up: boolean }) {
  const { pal, font, reduce } = useCh();
  const { top, bottom } = useSafeAreaInsets();
  const last = useRef<{ info: Info; up: boolean } | null>(null);
  if (info) last.current = { info, up };
  const shown = last.current, dir = shown?.up ? -24 : 24, on = !!info;
  const p = useSharedValue(0);
  useEffect(() => { p.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: on ? 180 : 120 }); }, [on, reduce, p]);
  const a = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: (1 - p.value) * dir }] }));
  if (!shown || (reduce && !on)) return null;
  const k = vt(font, 20, { color: '#000' });
  return (
    <Animated.View testID="ch-info" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.info, { borderColor: pal.osd }, shown.up ? { top: top + 58 } : { bottom: bottom + 20 }, a]}>
      <View style={[styles.infoBar, { backgroundColor: pal.osd }]}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[k, { flex: 1, minWidth: 0 }]}>{shown.info.title.toUpperCase()}</Text>
        <Text style={k}>INFO</Text>
      </View>
      <View style={styles.infoBody}>
        <HoldPoster path={shown.info.poster} w={46} style={{ marginRight: 10 }} />
        <View style={{ flex: 1, minWidth: 0 }}>{shown.info.lines.map((l, i) => <Text key={i} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={vt(font, 20, { color: '#fff' })}>{l}</Text>)}</View>
      </View>
    </Animated.View>
  );
}

/** Content column that clears the chrome (top) and the finale buttons / stamp (bottom). */
export function Body({ children, bottomPad = 72 }: { children: React.ReactNode; bottomPad?: number }) {
  const { top, bottom } = useSafeAreaInsets();
  return <View style={[styles.body, { paddingTop: top + 96, paddingBottom: bottom + bottomPad }]}>{children}</View>;
}

const styles = StyleSheet.create({
  burst: { backgroundColor: '#000' },
  roll: { position: 'absolute', left: 0, right: 0, top: 0, height: 80 },
  vhs: { position: 'absolute', left: 0, right: 0, top: 0, height: 14, backgroundColor: 'rgba(255,255,255,0.3)' },
  strip: { position: 'absolute', left: 0, right: 0, height: 10, flexDirection: 'row' },
  glow: { textShadowColor: '#5bff5b', textShadowRadius: 8, textShadowOffset: { width: 0, height: 0 } },
  vhsText: { textShadowColor: '#ff2bd6', textShadowRadius: 0, textShadowOffset: { width: 2, height: 0 } },
  stampShadow: { textShadowColor: '#000', textShadowRadius: 0, textShadowOffset: { width: 2, height: 2 } },
  layer: { position: 'absolute', left: 0, right: 0 },
  info: { position: 'absolute', left: 14, right: 14, borderWidth: 2 },
  infoBar: { flexDirection: 'row', gap: 10, paddingHorizontal: 8, paddingVertical: 2 },
  infoBody: { flexDirection: 'row', alignItems: 'center', minHeight: 52, padding: 6, backgroundColor: '#05060c' },
  body: { ...StyleSheet.absoluteFillObject, paddingHorizontal: 16, justifyContent: 'center' },
});
