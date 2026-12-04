// client-mobile/components/AutoHeight.tsx
// Springs to its content's height instead of jumping when content appears,
// grows or goes away (expanding a group, swapping an editor for a quote).
// The wrapper's height is driven on the UI thread and clips; the content
// lays out at its natural height inside and reports it. Siblings below
// follow the animated height, so nothing overlaps. Instant under Reduce
// Motion, and the first measurement never animates.

import React from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { isReduceMotionEnabled } from '../lib/motion';

const SPRING = { damping: 22, stiffness: 240, mass: 0.9 };

export default function AutoHeight({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const h = useSharedValue(-1);
  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.height;
    h.value = h.value < 0 || isReduceMotionEnabled() ? next : withSpring(next, SPRING);
  };
  const animated = useAnimatedStyle(() => (h.value < 0 ? {} : { height: h.value }));
  return (
    <Animated.View style={[{ overflow: 'hidden' }, style, animated]}>
      <View onLayout={onLayout}>{children}</View>
    </Animated.View>
  );
}
