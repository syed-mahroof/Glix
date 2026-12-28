// client-mobile/components/TiltBadge.tsx
// The achievement card tilts when dragged, with a light glare sweeping across
// its face, then springs back into a slow idle sway.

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
import { withAlpha } from '../lib/theme';
import { useAppForeground } from '../lib/useScreenActive';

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

export default function TiltBadge({ width, radius, light, style, children }: {
  width: number; radius: number; light: string; style?: StyleProp<ViewStyle>; children: React.ReactNode;
}) {
  const foreground = useAppForeground();
  const reducedMotion = usePrefersReducedMotion();
  const still = reducedMotion || !foreground;
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);

  useEffect(() => {
    if (still) {
      rx.value = 0;
      ry.value = 0;
      return;
    }
    ry.value = sway();
    return () => { cancelAnimation(ry); cancelAnimation(rx); };
  }, [still, rx, ry]);

  const pan = Gesture.Pan()
    .enabled(!still)
    .minDistance(5)
    .onStart(() => { cancelAnimation(ry); cancelAnimation(rx); })
    .onUpdate((e) => { ry.value = clamp(e.translationX / 4); rx.value = clamp(-e.translationY / 4); })
    .onFinalize(() => {
      if (still) return;
      rx.value = withSpring(0, BACK);
      ry.value = withSequence(withSpring(0, BACK), sway());
    });

  const tilt = useAnimatedStyle(() => ({
    transform: [{ perspective: 600 }, { rotateX: `${rx.value}deg` }, { rotateY: `${ry.value}deg` }],
  }));
  // Glare slides opposite the tilt, as a fixed light would across a turning face.
  const glare = useAnimatedStyle(() => ({
    opacity: still ? 0 : 0.46 + (Math.abs(rx.value) + Math.abs(ry.value)) / (MAX * 4),
    transform: [{ translateX: (-ry.value / MAX) * width * 0.7 }, { translateY: (rx.value / MAX) * width * 0.5 }, { rotate: '22deg' }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ width, borderRadius: radius }, style, tilt]}>
        {children}
        {!still && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
          <Animated.View style={[{ position: 'absolute', top: '-28%', bottom: '-28%', left: width * 0.3, width: width * 0.4 }, glare]}>
            <LinearGradient colors={[withAlpha(light, 0), withAlpha(light, 0.42), withAlpha(light, 0)]}
              start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>}
      </Animated.View>
    </GestureDetector>
  );
}
