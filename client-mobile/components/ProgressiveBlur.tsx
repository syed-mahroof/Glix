// client-mobile/components/ProgressiveBlur.tsx
// Background for a floating header: frosted behind the bar, then a soft
// tail below it where the tint thins out to nothing, so scrolling content
// melts into the header instead of being cut off at a hard edge.
//
// What sits behind the bar depends on what the phone can afford
// (lib/blurTier.ts):
//   full   iOS / web: one live blur (UIVisualEffectView / backdrop-filter);
//   single strong Android: one real blur (dimezisBlurView), mounted only
//          while `active` (the header is showing) so it never re-renders
//          the screen off screen;
//   fade   budget Android / Reduce Transparency: no blur, the screen
//          colour itself.
// The tail is always a tint gradient, never more blur layers: stacked thin
// blur strips each sample only their own few pixels and streak, and a
// smooth blur ramp would need a mask view (not in the stack).
// Sits behind the header's content; never takes touches.

import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useBlurTier } from '../lib/blurTier';
import { withAlpha } from '../lib/theme';

export default function ProgressiveBlur({ tint, fill, bg, tail = 36, intensity = 90, active = true }: {
  tint: 'dark' | 'light';
  /** Translucent tint laid over real blur (theme glassFill). */
  fill: string;
  /** Screen background (hex): the no-blur fill and the tail's end colour. */
  bg: string;
  tail?: number;
  intensity?: number;
  /** False while the header is hidden: the Android blur is unmounted. */
  active?: boolean;
}) {
  const tier = useBlurTier();
  const blurring = tier === 'full' || (tier === 'single' && active);
  const solid = blurring ? fill : bg;
  const bar = [StyleSheet.absoluteFill, { bottom: tail }];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { bottom: -tail }]}>
      {blurring && (
        <BlurView intensity={intensity} tint={tint} style={bar}
          {...(tier === 'single' ? { experimentalBlurMethod: 'dimezisBlurView' as const } : null)} />
      )}
      <View style={[bar, { backgroundColor: solid }]} />
      <LinearGradient colors={[solid, withAlpha(bg, 0)]} style={[styles.tail, { height: tail }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tail: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
