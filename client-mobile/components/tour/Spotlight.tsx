// client-mobile/components/tour/Spotlight.tsx
// Darkens the practice screen except for one button, and keeps the caption
// beside it. The light glides and reshapes from one button to the next, all on
// the UI thread. Touches outside the light never reach the screen below.

import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePrefersReducedMotion } from '../../lib/motion';
import { useAppTheme } from '../../lib/theme';
import { useScreenActive } from '../../lib/useScreenActive';

export interface Box { x: number; y: number; w: number; h: number }

const AROUND = 6; // Light around the button.
const GAP = 18; // Between the light and the caption.
const GLIDE = { duration: 460, dampingRatio: 0.82 };
// Android's gesture handler looks through views without a background, and would
// hand a touch on the dark part to the tab bar below it.
const BLOCK = 'rgba(0,0,0,0.01)';

export default function Spotlight({ box, open, nudge, onOutside, children }: {
  /** The lit button, in the coordinates of the parent. Null: not found, all dark. */
  box: Box | null;
  /** True while the lit button itself can be used. */
  open: boolean;
  /** Goes up on every wrong touch; the light shakes. */
  nudge: number;
  onOutside: () => void;
  children: React.ReactNode;
}) {
  const { theme: { colors: c }, name } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = usePrefersReducedMotion();
  const active = useScreenActive();
  const [captionHeight, setCaptionHeight] = useState(170);
  const placed = useRef(false);

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const w = useSharedValue(0);
  const h = useSharedValue(0);
  const r = useSharedValue(16);
  const captionY = useSharedValue(height - 200);
  const shake = useSharedValue(0);
  const pulse = useSharedValue(1);

  const light = box && { x: box.x - AROUND, y: box.y - AROUND, w: box.w + AROUND * 2, h: box.h + AROUND * 2 };
  // Small and nearly square is a round button.
  const radius = light && light.h < 80 && Math.abs(light.w - light.h) < 12 ? light.h / 2 : 18;
  const lowest = height - Math.max(16, insets.bottom) - captionHeight;
  const highest = insets.top + 12;
  let top = lowest;
  if (light) {
    const below = light.y + light.h + GAP;
    const above = light.y - GAP - captionHeight;
    top = below <= lowest ? below : above >= highest ? above : light.y > height / 2 ? highest : lowest;
  }

  const [lx, ly, lw, lh] = light ? [light.x, light.y, light.w, light.h] : [0, 0, 0, 0];
  useEffect(() => {
    const glide = placed.current && !still;
    const to = (value: number) => (glide ? withSpring(value, GLIDE) : value);
    captionY.value = to(top);
    if (!lw) return;
    placed.current = true;
    x.value = to(lx);
    y.value = to(ly);
    w.value = to(lw);
    h.value = to(lh);
    r.value = to(radius);
  }, [lx, ly, lw, lh, radius, top, still, x, y, w, h, r, captionY]);

  useEffect(() => {
    if (!nudge || still) return;
    shake.value = withSequence(...[-6, 6, -4, 3, 0].map((to) => withTiming(to, { duration: 60 })));
  }, [nudge, still, shake]);

  useEffect(() => {
    pulse.value = 1;
    if (!open || still || !active) return;
    pulse.value = 0;
    pulse.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.cubic) }), -1);
    return () => cancelAnimation(pulse);
  }, [open, still, active, pulse]);

  // The dark is one very thick border around the light, so the hole can move
  // and change shape without redrawing a full-screen mask every frame.
  const reach = Math.hypot(width, height);
  const dark = useAnimatedStyle(() => ({
    width: w.value + reach * 2,
    height: h.value + reach * 2,
    borderRadius: r.value + reach,
    transform: [{ translateX: x.value - reach + shake.value }, { translateY: y.value - reach }],
  }), [reach]);
  const ring = useAnimatedStyle(() => ({
    width: w.value,
    height: h.value,
    borderRadius: r.value,
    transform: [{ translateX: x.value + shake.value }, { translateY: y.value }],
  }));
  const wave = useAnimatedStyle(() => ({
    width: w.value,
    height: h.value,
    borderRadius: r.value,
    opacity: 0.8 * (1 - pulse.value),
    transform: [
      { translateX: x.value }, { translateY: y.value },
      { scaleX: 1 + pulse.value * 20 / Math.max(40, w.value) }, { scaleY: 1 + pulse.value * 20 / Math.max(40, h.value) },
    ],
  }));
  const caption = useAnimatedStyle(() => ({ transform: [{ translateY: captionY.value }] }));

  const shade = name === 'light' ? 'rgba(17,19,8,0.64)' : 'rgba(0,0,0,0.68)';
  const blocks = open && light
    ? [
      { left: 0, right: 0, top: 0, height: Math.max(0, light.y) },
      { left: 0, right: 0, top: light.y + light.h, bottom: 0 },
      { left: 0, width: Math.max(0, light.x), top: light.y, height: light.h },
      { left: light.x + light.w, right: 0, top: light.y, height: light.h },
    ]
    : [{ left: 0, right: 0, top: 0, bottom: 0 }];

  return (
    <Animated.View entering={still ? undefined : FadeIn.duration(240)} pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.clip]}>
      {light ? (
        <>
          <Animated.View pointerEvents="none" style={[styles.at, { borderWidth: reach, borderColor: shade }, dark]} />
          <Animated.View pointerEvents="none" style={[styles.at, styles.ring, { borderColor: c.accentFill }, wave]} />
          <Animated.View pointerEvents="none" style={[styles.at, styles.ring, { borderColor: c.accentFill }, ring]} />
        </>
      ) : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: shade }]} />}
      {blocks.map((style, i) => (
        <Pressable key={i} accessible={false} importantForAccessibility="no" onPress={onOutside} style={[styles.block, style]} />
      ))}
      <Animated.View
        onLayout={(e) => setCaptionHeight(Math.ceil(e.nativeEvent.layout.height))}
        style={[styles.caption, { backgroundColor: c.bgElevated, borderColor: c.edgeLight }, caption]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  at: { position: 'absolute', left: 0, top: 0 },
  ring: { borderWidth: 2 },
  block: { position: 'absolute', backgroundColor: BLOCK },
  caption: { position: 'absolute', left: 16, right: 16, top: 0, padding: 18, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
});
