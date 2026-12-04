// client-mobile/components/SparkBurst.tsx
// A tiny ring of lime sparks that bursts outward once each time `trigger`
// increments — the "you did it" beat on an episode tick. Eight 2×7 rays on
// the UI thread (transform + opacity only). Nothing under Reduce Motion, and
// nothing on mount (trigger 0), so recycled list rows never fire it.

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { isReduceMotionEnabled } from '../lib/motion';

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

function Ray({ angle, p, color, reach }: { angle: number; p: SharedValue<number>; color: string; reach: number }) {
  const style = useAnimatedStyle(() => ({
    opacity: p.value >= 1 ? 0 : 1 - p.value,
    transform: [{ rotate: `${angle}deg` }, { translateY: -(reach * 0.55 + p.value * reach * 0.6) }, { scaleY: 1 - p.value * 0.5 }],
  }));
  return <Animated.View style={[styles.ray, { backgroundColor: color }, style]} />;
}

export default function SparkBurst({ trigger, color, size = 28 }: { trigger: number; color: string; size?: number }) {
  const p = useSharedValue(1);
  useEffect(() => {
    if (!trigger || isReduceMotionEnabled()) return;
    p.value = 0;
    p.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
  }, [trigger, p]);
  return (
    <View pointerEvents="none" style={[styles.wrap, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }]}>
      {RAYS.map((a) => <Ray key={a} angle={a} p={p} color={color} reach={size} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: '50%', top: '50%', alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 2, height: 7, borderRadius: 1 },
});
