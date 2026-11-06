// client-mobile/components/HaloGlow.tsx
// Premium header glow for the hub tabs (Shows / Movies). The light source sits
// ABOVE the screen edge, so no header text ever lands on the brightest part.
// Three overlapping soft blooms (lime centre, a green lean on the left, a warm
// gold lean on the right) read as light rather than a flat paint wash. These
// two side tints are hue-shifted cousins of the brand accent used only inside
// this glow, never as UI colors.
//
// Visibility guardrails:
//   • a dark band behind the status bar keeps clock/battery icons legible
//     (dark theme only — light theme uses dark status-bar icons already);
//   • every bloom reaches 0 opacity well before the list content starts.
//
// Two strengths keep the hierarchy honest across the app:
//   • 'hero'   — the large-title tab roots (Shows, Movies, Profile);
//   • 'subtle' — pushed screens with a back-arrow header (Settings, Lists,
//                Statistics, …): same light, smaller and quieter.
// Screens whose top is poster/backdrop art (Discover, show/movie/episode
// detail) and focused flows (auth, onboarding, search) intentionally skip it.
//
// Cost: one static SVG + one LinearGradient, non-interactive, no animation.
// Render it as the FIRST child of the screen's SafeAreaView so it sits behind
// everything; absolute positioning ignores the safe-area padding, so top: 0
// is the physical top of the screen.

import { LinearGradient } from 'expo-linear-gradient';
import React, { memo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useAppTheme } from '../lib/theme';

const VARIANTS = {
  hero: { height: 380, ry: 300, strength: 1 },
  subtle: { height: 260, ry: 210, strength: 0.6 },
} as const;

export type HaloVariant = keyof typeof VARIANTS;

const GREEN = '#96FF6E';
const GOLD = '#FFD63C';

function HaloGlow({ variant = 'hero' }: { variant?: HaloVariant }) {
  const { theme } = useAppTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isDark = theme.name === 'dark';
  const lime = theme.colors.accentFill;
  const v = VARIANTS[variant];
  const HALO_HEIGHT = v.height;
  // On the light "paper" ground a full-strength lime bloom reads as a stain;
  // scale every stop down so it stays a soft wash.
  const k = (isDark ? 1 : 0.55) * v.strength;
  const sideScale = v.ry / VARIANTS.hero.ry;

  return (
    <View pointerEvents="none" style={[styles.root, { height: HALO_HEIGHT }]}>
      <Svg width={width} height={HALO_HEIGHT}>
        <Defs>
          <RadialGradient
            id={`haloCore-${variant}`}
            cx={width / 2}
            cy={-50}
            rx={width * 0.85}
            ry={v.ry}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={lime} stopOpacity={0.6 * k} />
            <Stop offset="0.2" stopColor={lime} stopOpacity={0.42 * k} />
            <Stop offset="0.45" stopColor={lime} stopOpacity={0.18 * k} />
            <Stop offset="0.7" stopColor={lime} stopOpacity={0.05 * k} />
            <Stop offset="1" stopColor={lime} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient
            id={`haloLeft-${variant}`}
            cx={width * 0.15}
            cy={-20}
            rx={width * 0.55}
            ry={190 * sideScale}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={GREEN} stopOpacity={0.3 * k} />
            <Stop offset="0.5" stopColor={GREEN} stopOpacity={0.1 * k} />
            <Stop offset="1" stopColor={GREEN} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient
            id={`haloRight-${variant}`}
            cx={width * 0.88}
            cy={-10}
            rx={width * 0.5}
            ry={170 * sideScale}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={GOLD} stopOpacity={0.24 * k} />
            <Stop offset="0.5" stopColor={GOLD} stopOpacity={0.08 * k} />
            <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={HALO_HEIGHT} fill={`url(#haloCore-${variant})`} />
        <Rect width={width} height={HALO_HEIGHT} fill={`url(#haloLeft-${variant})`} />
        <Rect width={width} height={HALO_HEIGHT} fill={`url(#haloRight-${variant})`} />
      </Svg>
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
    top: 0,
    left: 0,
    right: 0,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});

// Static decoration: skip re-rendering the SVG on every parent render (the
// Shows hub re-renders on each list change). Theme/size changes still update
// it through its own hooks.
export default memo(HaloGlow);
