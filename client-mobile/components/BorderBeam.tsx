// client-mobile/components/BorderBeam.tsx
// A short lime light travelling round a card's edge — marks the ONE card on
// a screen that needs attention now (e.g. an episode airing today). Overlay:
// drop it as the last child of a `position: relative` card with the card's
// radius. An SVG stroke dash slid along the outline on the UI thread; a
// static faint lime outline under Reduce Motion.

import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import { usePrefersReducedMotion } from '../lib/motion';
import { withAlpha } from '../lib/theme';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const LAP_MS = 3600;

export default function BorderBeam({ radius, color, width: stroke = 1.5 }: { radius: number; color: string; width?: number }) {
  const still = usePrefersReducedMotion();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const offset = useSharedValue(0);
  const inset = stroke / 2;
  const w = (size?.w ?? 0) - stroke;
  const h = (size?.h ?? 0) - stroke;
  const r = Math.max(0, radius - inset);
  const perimeter = Math.max(0, 2 * (w + h) - (8 - 2 * Math.PI) * r);
  const beam = Math.min(140, perimeter * 0.18);

  useEffect(() => {
    if (still || !perimeter) return;
    offset.value = 0;
    offset.value = withRepeat(withTiming(-perimeter, { duration: LAP_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(offset);
  }, [still, perimeter, offset]);

  const props = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}
      onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setSize({ w: width, h: height }); }}>
      {size && (
        <Svg width={size.w} height={size.h}>
          {still ? (
            <Rect x={inset} y={inset} width={w} height={h} rx={r} fill="none" stroke={withAlpha(color, 0.6)} strokeWidth={stroke} />
          ) : (
            <>
              <AnimatedRect x={inset} y={inset} width={w} height={h} rx={r} fill="none" stroke={withAlpha(color, 0.25)} strokeWidth={stroke * 4}
                strokeDasharray={`${beam} ${perimeter}`} strokeLinecap="round" animatedProps={props} />
              <AnimatedRect x={inset} y={inset} width={w} height={h} rx={r} fill="none" stroke={color} strokeWidth={stroke}
                strokeDasharray={`${beam} ${perimeter}`} strokeLinecap="round" animatedProps={props} />
            </>
          )}
        </Svg>
      )}
    </View>
  );
}
