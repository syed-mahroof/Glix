// client-mobile/components/HaloGlow.tsx
// Premium header glow for the hub tabs (Shows / Movies). The light source sits
// ABOVE the screen edge, so no header text ever lands on the brightest part.
// Three overlapping soft blooms (lime centre, a green lean on the left, a warm
// gold lean on the right) read as light rather than a flat paint wash. These
// two side tints are hue-shifted cousins of the brand accent used only inside
// this glow, never as UI colors.
//
// "Living light" motion: the core breathes (6s) and sways (17s) while the side
// tints drift in opposite directions (9s / 11s). The loops are out of phase, so the combined
// pattern never visibly repeats. Only transform + opacity of each static SVG
// are animated, on the UI thread via Reanimated — those are compositor
// properties, so the SVG never re-renders per frame and no extra offscreen
// texture is needed (renderToHardwareTexture / shouldRasterize would only
// duplicate the bitmap in memory). Each bloom is drawn at 1/4 resolution and
// magnified (invisible on a soft glow, ~16x less bitmap). Loops pause while the
// screen is unfocused or the app is backgrounded, and are skipped entirely
// under the OS "reduce motion" setting. The layer is overscanned past the
// screen edges so drifting never exposes a hard edge.
//
// Visibility guardrails:
//   • a dark band behind the status bar keeps clock/battery icons legible
//     (dark theme only — light theme uses dark status-bar icons already);
//   • every bloom reaches 0 opacity well before the list content starts,
//     including at the extremes of its drift.
//
// Two strengths keep the hierarchy honest across the app:
//   • 'hero'   — the large-title tab roots (Shows, Movies, Profile);
//   • 'subtle' — pushed screens with a back-arrow header (Settings, Lists,
//                Statistics, …): same light, smaller, quieter, less motion.
// Screens whose top is poster/backdrop art (Discover, show/movie/episode
// detail) and focused flows (auth, onboarding, search) intentionally skip it.
//
// Render it as the FIRST child of the screen's SafeAreaView so it sits behind
// everything; absolute positioning ignores the safe-area padding, so top: 0
// is the physical top of the screen.

import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { useScreenActive } from '../lib/useScreenActive';

const VARIANTS = {
  hero: { height: 380, ry: 300, strength: 1 },
  subtle: { height: 260, ry: 210, strength: 0.6 },
} as const;

export type HaloVariant = keyof typeof VARIANTS;

const GREEN = '#96FF6E';
const GOLD = '#FFD63C';
// Overscan on top/left/right so drift never reveals the layer's edge.
const PAD = 40;
const EASE = Easing.inOut(Easing.sin);
// Render resolution divisor for the blooms (see Bloom).
const RES = 4;

// 0 → 1 → 0 … forever while `run`; frozen in place otherwise.
function useLoop(duration: number, run: boolean) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!run) {
      cancelAnimation(t);
      return;
    }
    // Ease back to 0 first so a resumed loop keeps its full range.
    t.value = withSequence(
      withTiming(0, { duration: t.value * duration, easing: EASE }),
      withRepeat(withTiming(1, { duration, easing: EASE }), -1, true),
    );
    return () => cancelAnimation(t);
  }, [run, duration, t]);
  return t;
}

type Stops = readonly (readonly [offset: number, opacity: number])[];

function Bloom({
  id,
  w,
  h,
  cx,
  cy,
  rx,
  ry,
  color,
  stops,
  style,
}: {
  id: string;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  color: string;
  stops: Stops;
  style: ReturnType<typeof useAnimatedStyle>;
}) {
  // Drawn at 1/RES size and magnified back up: a soft radial glow has no
  // detail to lose, and the SVG's backing bitmap shrinks by RES² (~16x).
  const s = 1 / RES;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.origin, style]}>
      <View style={[styles.lowRes, { width: w * s, height: h * s }]}>
        <Svg width={w * s} height={h * s}>
          <Defs>
            <RadialGradient
              id={id}
              cx={cx * s}
              cy={cy * s}
              rx={rx * s}
              ry={ry * s}
              gradientUnits="userSpaceOnUse"
            >
              {stops.map(([o, a]) => (
                <Stop key={o} offset={o} stopColor={color} stopOpacity={a} />
              ))}
            </RadialGradient>
          </Defs>
          <Rect width={w * s} height={h * s} fill={`url(#${id})`} />
        </Svg>
      </View>
    </Animated.View>
  );
}

function HaloGlow({ variant = 'hero', refreshing = false }: { variant?: HaloVariant; refreshing?: boolean }) {
  const { theme } = useAppTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = usePrefersReducedMotion();
  const active = useScreenActive();
  const isDark = theme.name === 'dark';
  const lime = theme.colors.accentFill;
  const v = VARIANTS[variant];
  const HALO_HEIGHT = v.height;
  // On the light "paper" ground a full-strength lime bloom reads as a stain;
  // scale every stop down so it stays a soft wash.
  const k = (isDark ? 1 : 0.55) * v.strength;
  const sideScale = v.ry / VARIANTS.hero.ry;
  const amp = v.strength; // subtle variant moves less, too

  // Padded canvas: screen coords shift by +PAD on both axes.
  const W = width + PAD * 2;
  const H = HALO_HEIGHT + PAD;

  const run = active && !reduceMotion;
  const core = useLoop(6000, run);
  const sway = useLoop(17000, run);
  const left = useLoop(9000, run);
  const right = useLoop(11000, run);

  // Core breathes: swells down from the top edge and BRIGHTENS as it grows
  // (light gathering, not fading), while a slow sway wanders it side to side.
  // v2 (2026-11-18): v1's 8% swell / 20% dim / ±20px drift read as static on
  // a phone; these ranges are visible at a glance yet still slow enough to
  // feel like ambient light rather than an animation.
  // Pull-to-refresh: while the list reloads, the light gathers (core swells
  // ~25% and goes full brightness), then relaxes back when loading ends.
  const boost = useSharedValue(0);
  const boostScale = reduceMotion ? 0 : 0.25; // brightness only under Reduce Motion
  useEffect(() => {
    boost.value = withTiming(refreshing ? 1 : 0, { duration: refreshing ? 450 : 700, easing: EASE });
  }, [refreshing, boost]);

  const coreStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, interpolate(core.value, [0, 1], [1 - 0.28 * amp, 1]) + 0.3 * boost.value),
    transform: [
      { translateX: interpolate(sway.value, [0, 1], [-16 * amp, 16 * amp]) },
      { scale: interpolate(core.value, [0, 1], [1, 1 + 0.16 * amp]) + boostScale * boost.value },
    ],
  }));
  // Side tints drift in opposite directions, so the light seems to slowly turn.
  const leftStyle = useAnimatedStyle(() => ({
    opacity: interpolate(left.value, [0, 1], [1 - 0.5 * amp, 1]),
    transform: [
      { translateX: interpolate(left.value, [0, 1], [-30 * amp, 38 * amp]) },
      { translateY: interpolate(left.value, [0, 1], [-4 * amp, 22 * amp]) },
    ],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: interpolate(right.value, [0, 1], [1, 1 - 0.5 * amp]),
    transform: [
      { translateX: interpolate(right.value, [0, 1], [30 * amp, -36 * amp]) },
      { translateY: interpolate(right.value, [0, 1], [18 * amp, -6 * amp]) },
    ],
  }));

  return (
    <View pointerEvents="none" style={[styles.root, { height: H }]}>
      <Bloom
        id={`haloCore-${variant}`}
        w={W}
        h={H}
        cx={W / 2}
        cy={-50 + PAD}
        rx={width * 0.85}
        ry={v.ry}
        color={lime}
        stops={[
          [0, 0.6 * k],
          [0.2, 0.42 * k],
          [0.45, 0.18 * k],
          [0.7, 0.05 * k],
          [1, 0],
        ]}
        style={coreStyle}
      />
      <Bloom
        id={`haloLeft-${variant}`}
        w={W}
        h={H}
        cx={width * 0.15 + PAD}
        cy={-20 + PAD}
        rx={width * 0.55}
        ry={190 * sideScale}
        color={GREEN}
        stops={[
          [0, 0.3 * k],
          [0.5, 0.1 * k],
          [1, 0],
        ]}
        style={leftStyle}
      />
      <Bloom
        id={`haloRight-${variant}`}
        w={W}
        h={H}
        cx={width * 0.88 + PAD}
        cy={-10 + PAD}
        rx={width * 0.5}
        ry={170 * sideScale}
        color={GOLD}
        stops={[
          [0, 0.24 * k],
          [0.5, 0.08 * k],
          [1, 0],
        ]}
        style={rightStyle}
      />
      {isDark && (
        <LinearGradient
          colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0)']}
          style={[styles.scrim, { height: insets.top + 28 }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: -PAD,
    left: -PAD,
    right: -PAD,
  },
  // Scale from the top-centre (where the light source is), not mid-layer.
  origin: { transformOrigin: 'center top' },
  lowRes: { transformOrigin: 'left top', transform: [{ scale: RES }] },
  scrim: {
    position: 'absolute',
    top: PAD,
    left: PAD,
    right: PAD,
  },
});

// Skip re-rendering on every parent render (the Shows hub re-renders on each
// list change). Theme/size/focus changes still update it through its own hooks;
// the motion itself runs on the UI thread and never re-renders React.
export default memo(HaloGlow);
