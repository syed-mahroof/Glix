// client-mobile/components/Highlight.tsx
// A lime marker that sweeps in behind its children left → right, like a
// highlighter pen (used for light-theme verdicts and End Credits hero text,
// where lime as a text colour reads olive on paper). scaleX on the UI thread;
// re-sweeps when `trigger` changes; static under Reduce Motion.

import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { usePrefersReducedMotion } from '../lib/motion';

export default function Highlight({ color, radius = 8, delay = 0, trigger, style, children }: {
  color: string; radius?: number; delay?: number; trigger?: unknown; style?: StyleProp<ViewStyle>; children: React.ReactNode;
}) {
  const still = usePrefersReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) { p.value = 1; return; }
    p.value = 0;
    p.value = withDelay(delay, withTiming(1, { duration: 650, easing: Easing.bezier(0.6, 0, 0.2, 1) }));
  }, [trigger, still, delay, p]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: p.value }] }));
  return (
    <View style={style}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, borderRadius: radius, transformOrigin: 'left' }, fill]} />
      {children}
    </View>
  );
}
