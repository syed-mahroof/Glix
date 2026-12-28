// client-mobile/components/ThemeReveal.tsx
// Circle reveal when the user switches theme: the new theme's background
// grows out of the finger, the app re-themes while fully covered, then the
// cover fades to show the re-themed screen.
//
// Why not the usual "snapshot the old screen and clip it" trick: capturing a
// full-screen bitmap is a heavy JS + native round trip that stutters on
// low-end Android. Here the only animated work is transform + opacity on one
// solid circle, which runs on the UI thread at the same cost on any phone,
// and the expensive part (every screen re-rendering with new colours) happens
// while nothing is visible to jank. Reduce Motion, a slow phone or "no
// visible change" = an instant switch. The last tap always wins.

import React, { useEffect, useRef, useState } from 'react';
import { Appearance, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { prefersStill } from '../lib/motion';
import { themes, useAppTheme, type ThemeName } from '../lib/theme';
import type { ThemePreference } from '../store/themeStore';

export interface RevealOrigin { x: number; y: number }

let start: ((next: ThemePreference, origin: RevealOrigin) => void) | null = null;

/** Switch the theme with the circle reveal, growing from `origin` (page
 *  coordinates of the tap). Falls back to a plain switch when no host is
 *  mounted. */
export function revealTheme(next: ThemePreference, origin: RevealOrigin, fallback: (p: ThemePreference) => void) {
  if (start) start(next, origin);
  else fallback(next);
}

/** Distance from `origin` to the farthest screen corner: the radius that
 *  covers the whole screen. */
export function coverRadius(origin: RevealOrigin, width: number, height: number): number {
  const dx = Math.max(origin.x, width - origin.x);
  const dy = Math.max(origin.y, height - origin.y);
  return Math.ceil(Math.sqrt(dx * dx + dy * dy));
}

/** The concrete theme a preference resolves to right now. */
export function resolveTheme(preference: ThemePreference): ThemeName {
  if (preference !== 'system') return preference;
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

const GROW_MS = 420;
const FADE_MS = 260;

/** Mount once inside AppThemeProvider, above the navigator. */
export default function ThemeRevealHost() {
  const { name, setPreference } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const [cover, setCover] = useState<{ color: string; origin: RevealOrigin; r: number } | null>(null);
  const scale = useSharedValue(0);
  const opacity = useSharedValue(1);
  // Each tap takes the next number; a reveal whose number has passed is dropped.
  const turn = useRef(0);

  useEffect(() => {
    start = (next, origin) => {
      const mine = ++turn.current;
      const target = resolveTheme(next);
      if (target === name || prefersStill()) {
        setCover(null);
        setPreference(next);
        return;
      }
      scale.value = 0;
      opacity.value = 1;
      setCover({ color: themes[target].colors.bg, origin, r: coverRadius(origin, width, height) });
      const done = () => setCover(null);
      const covered = () => {
        if (mine !== turn.current) return;
        setPreference(next);
        // Two frames so the re-themed tree has painted under the cover.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (mine !== turn.current) return;
          opacity.value = withTiming(0, { duration: FADE_MS }, (finished) => { if (finished) runOnJS(done)(); });
        }));
      };
      scale.value = withTiming(1, { duration: GROW_MS, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(covered)();
      });
    };
    return () => { start = null; };
  }, [name, setPreference, width, height, scale, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));

  if (!cover) return null;
  const { r, origin, color } = cover;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[{ position: 'absolute', left: origin.x - r, top: origin.y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: color }, style]} />
    </View>
  );
}
