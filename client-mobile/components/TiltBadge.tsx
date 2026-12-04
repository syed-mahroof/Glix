// client-mobile/components/TiltBadge.tsx
// The achievement medallion as a physical object: drag it and it tilts in
// 3D toward your finger with a light glare sweeping across its face; let go
// and it springs back and keeps a slow idle sway. One view's transform plus
// one gradient's translate, all on the UI thread, so it costs the same on a
// budget phone as a flagship. Flat and still under Reduce Motion.

import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { usePrefersReducedMotion } from '../lib/motion';

const MAX = 18; // degrees
const SWAY = 7;
const BACK = { damping: 12, stiffness: 140 };

const clamp = (v: number) => {
  'worklet';
  return Math.max(-MAX, Math.min(MAX, v));
};

const sway = () => {
  'worklet';
  return withRepeat(withSequence(
    withTiming(SWAY, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
    withTiming(-SWAY, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
  ), -1, true);
};

export default function TiltBadge({ size, style, children }: { size: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const still = usePrefersReducedMotion();
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);

  useEffect(() => {
    if (still) return;
    ry.value = sway();
    return () => { cancelAnimation(ry); cancelAnimation(rx); };
  }, [still, rx, ry]);

  const pan = Gesture.Pan()
    .enabled(!still)
    .onBegin(() => { cancelAnimation(ry); cancelAnimation(rx); })
    .onUpdate((e) => { ry.value = clamp(e.translationX / 4); rx.value = clamp(-e.translationY / 4); })
    .onFinalize(() => { rx.value = withSpring(0, BACK); ry.value = withSequence(withSpring(0, BACK), sway()); });

  const tilt = useAnimatedStyle(() => ({
    transform: [{ perspective: 600 }, { rotateX: `${rx.value}deg` }, { rotateY: `${ry.value}deg` }],
  }));
  // Glare slides opposite the tilt, as a fixed light would across a turning face.
  const glare = useAnimatedStyle(() => ({
    opacity: still ? 0 : 0.35 + (Math.abs(rx.value) + Math.abs(ry.value)) / (MAX * 4),
    transform: [{ translateX: (-ry.value / MAX) * size * 0.7 }, { translateY: (rx.value / MAX) * size * 0.5 }, { rotate: '22deg' }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[style, tilt]} accessibilityRole="image">
        {children}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, overflow: 'hidden' }]}>
          <Animated.View style={[{ position: 'absolute', top: -size * 0.4, left: size * 0.3, width: size * 0.4, height: size * 1.8 }, glare]}>
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
      </Animated.View>
    </GestureDetector>
  );
}
