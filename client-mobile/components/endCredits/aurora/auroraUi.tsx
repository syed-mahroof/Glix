// Aurora primitives: look palettes, drifting light curtains, frosted glass and the rise-in entrance.
// Lights drift over 15-20 s (UI thread), only while the screen is active and never under Reduce Motion.
// They are decorative: no touches, hidden from screen readers. Words and cards replay when a card becomes active.
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useScreenActive } from '../../../lib/useScreenActive';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { useEndCreditsEnv } from '../shells/useCardChange';

export type Look = 0 | 1 | 2;
export interface Pal {
  bg: string; ink: string;
  /** Strokes, bars and decoration. */
  accent: string;
  /** Accent for text on the glass (4.5:1 against it). */
  accentText: string;
  accent2: string;
  glass: string; edge: string; blur: 'dark' | 'light';
  /** Light curtains 2-4; curtain 1 is always the personal tint. */
  lights: [string, string, string];
}
// Northern (lime / teal / violet / blue on near-black), Dusk (sunset on plum), Prism (pastel light on pearl): the mockup's .au, .au.v2, .au.v3.
export const PALS: Record<Look, Pal> = {
  0: { bg: '#04050a', ink: '#ffffff', accent: '#E4FA1A', accentText: '#E4FA1A', accent2: '#16d3b0', glass: 'rgba(14,8,36,0.42)', edge: 'rgba(255,255,255,0.18)', blur: 'dark', lights: ['#16d3b0', '#7B5CFF', '#2E6BFF'] },
  1: { bg: '#120814', ink: '#ffffff', accent: '#FFC857', accentText: '#FFC857', accent2: '#FF3E7F', glass: 'rgba(14,8,36,0.66)', edge: 'rgba(255,255,255,0.18)', blur: 'dark', lights: ['#FF3E7F', '#5B2A86', '#FFC857'] },
  2: { bg: '#EEF0F6', ink: '#15151f', accent: '#7B5CFF', accentText: '#5535D6', accent2: '#ff6bb5', glass: 'rgba(255,255,255,0.5)', edge: 'rgba(255,255,255,0.95)', blur: 'light', lights: ['#FFB3E6', '#C9B8FF', '#A8F0FF'] },
};

export interface Au { active: boolean; reduce: boolean; look: Look; tint: string; pal: Pal }
export const AuCtx = createContext<Au>(null as unknown as Au);
export const useAu = () => useContext(AuCtx);

export const Deco = ({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, style]}>{children}</View>
);

/** A soft light: a radial fade (an ellipse when `w` x `h` differ), so no blur filter is needed. */
export function Light({ color, size = 300, w = size, h = size, style }: { color: string; size?: number; w?: number; h?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ position: 'absolute', width: w, height: h }, style]}>
      <Svg width={w} height={h}>
        <Defs><RadialGradient id={`g${color.slice(1)}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={color} stopOpacity={0.75} /><Stop offset="1" stopColor={color} stopOpacity={0} /></RadialGradient></Defs>
        <Rect width={w} height={h} fill={`url(#g${color.slice(1)})`} />
      </Svg>
    </View>
  );
}

// [x, y, scale, seconds] of each light's drift (the mockup's d1 / d2 / d3 keyframes).
const DRIFT = [[120, 160, 1.2, 15], [-140, -90, 0.85, 18], [150, -170, 1.15, 16], [120, 160, 1.2, 20]] as const;
function Drifter({ i, v, children }: { i: number; v: { value: number }; children: React.ReactNode }) {
  const [x, y, s] = DRIFT[i];
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: v.value * x }, { translateY: v.value * y }, { scale: 1 + v.value * (s - 1) }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, st]}>{children}</Animated.View>;
}
function useDrift(secs: number, on: boolean) {
  const v = useSharedValue(0);
  useEffect(() => {
    if (!on) return;
    v.value = withRepeat(withTiming(1, { duration: secs * 1000, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => { cancelAnimation(v); };
  }, [on, secs, v]);
  return v;
}

/** The four lights (one is the personal tint) behind everything. Drift only while the screen is active. */
export function Sky({ look, tint, still }: { look: Look; tint: string; still?: boolean }) {
  const pal = PALS[look];
  const { reduceMotion } = useEndCreditsEnv();
  const on = useScreenActive() && !reduceMotion && !still;
  const vs = [useDrift(DRIFT[0][3], on), useDrift(DRIFT[1][3], on), useDrift(DRIFT[2][3], on), useDrift(DRIFT[3][3], on)];
  const colors = [tint, ...pal.lights];
  // Tall, tilted ellipses (height about 1.6x width) that overlap into curtains: [w, h, rotation].
  const shape = [[260, 420, '-14deg'], [240, 390, '10deg'], [280, 450, '8deg'], [220, 350, '-9deg']] as const;
  const at: ViewStyle[] = [{ left: -70, top: -70 }, { right: -90, top: 120 }, { left: -40, bottom: -110 }, { right: -50, bottom: -130 }];
  return (
    <Deco style={{ backgroundColor: pal.bg, overflow: 'hidden', opacity: look === 2 ? 0.7 : 1 }}>
      {look === 1 ? (
        <>
          <LinearGradient colors={['#FFE3A3', '#FF9A4D', '#FF5E5B']} locations={[0, 0.55, 1]} style={styles.sun} />
          <LinearGradient colors={['rgba(18,8,20,0.2)', '#120814']} locations={[0, 0.7]} style={styles.horizon} />
        </>
      ) : null}
      {colors.map((c, i) => (
        <View key={i} testID={`au-light-${i}`} style={[{ position: 'absolute', width: shape[i][0], height: shape[i][1], transform: [{ rotate: shape[i][2] }] }, at[i]]}>
          <Drifter i={i} v={vs[i]}><Light color={c} w={shape[i][0]} h={shape[i][1]} style={{ left: 0, top: 0 }} /></Drifter>
        </View>
      ))}
    </Deco>
  );
}

/** Rise on a soft spring each time the card becomes active; instant under Reduce Motion. */
export function Rise({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { active, reduce } = useAu();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { v.value = 1; return; }
    v.value = 0;
    v.value = withDelay(delay, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 40 }, { scale: 0.92 + v.value * 0.08 }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** Frosted glass: BlurView under a tinted fill. Mounted only for the shell's active card +-1. Android shows the plain fill. */
export function Glass({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { pal } = useAu();
  return (
    <View testID="au-glass" style={[styles.glass, { borderColor: pal.edge }, style]}>
      <BlurView testID="au-blur" intensity={24} tint={pal.blur} style={StyleSheet.absoluteFill} />
      <View testID="au-glass-fill" style={[StyleSheet.absoluteFill, { backgroundColor: pal.glass }]} />
      {children}
    </View>
  );
}

/** One page: content centred between the close button and the bottom gutter (never fixed offsets). */
export function Page({ children, end }: { children: React.ReactNode; end?: boolean }) {
  const { top, bottom } = useSafeAreaInsets();
  return <View style={[styles.page, { paddingTop: top + 96, paddingBottom: bottom + X_DOTS_BOTTOM + 16, justifyContent: end ? 'flex-end' : 'center' }]}>{children}</View>;
}

const styles = StyleSheet.create({
  glass: { borderRadius: 28, borderWidth: 1, overflow: 'hidden', padding: 22 },
  page: { flex: 1, paddingHorizontal: 20 },
  sun: { position: 'absolute', alignSelf: 'center', top: '22%', width: 190, height: 190, borderRadius: 95, shadowColor: '#FF8C50', shadowOpacity: 0.45, shadowRadius: 40 },
  horizon: { position: 'absolute', left: 0, right: 0, top: '62%', bottom: 0 },
});
