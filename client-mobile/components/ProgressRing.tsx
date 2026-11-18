// client-mobile/components/ProgressRing.tsx
import * as Haptics from 'expo-haptics';
import React, { memo, useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useAppTheme } from '../lib/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface ProgressRingProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  showLabel?: boolean;
  labelFontSize?: number;
  /** Season rings: crossing into 100% while on screen plays one lime pulse
   *  and a success haptic. Off by default so stats rings stay quiet. */
  celebrate?: boolean;
}

function ProgressRingComponent({
  percentage,
  size = 44,
  strokeWidth = 4,
  color,
  trackColor,
  showLabel = true,
  labelFontSize = 9,
  celebrate = false,
}: ProgressRingProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const strokeColor = color ?? c.accentInk;
  const ringTrackColor = trackColor ?? c.trackRing;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));

  // Mounts at its value (no animation on first paint); on season rings,
  // later changes spring from wherever the arc is, so a tick reads as the
  // ring filling.
  const progress = useSharedValue(clamped);
  const pulse = useSharedValue(0);
  const prev = useRef(clamped);
  useEffect(() => {
    // Only season rings animate: other rings sit in recycled list cells,
    // where a spring would replay the previous item's value while scrolling.
    progress.value = celebrate
      ? withSpring(clamped, { duration: 600, dampingRatio: 0.85, reduceMotion: ReduceMotion.System })
      : clamped;
    if (celebrate && prev.current < 100 && clamped >= 100) {
      pulse.value = withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 700, reduceMotion: ReduceMotion.System }));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    prev.current = clamped;
  }, [clamped, celebrate, progress, pulse]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference - (circumference * progress.value) / 100,
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value > 0 && pulse.value < 1 ? 0.9 * (1 - pulse.value) : 0,
    transform: [{ scale: 1 + pulse.value * 0.7 }],
  }));

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {celebrate && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pulse, { borderRadius: size / 2, borderColor: c.accentFill }, pulseStyle]}
        />
      )}
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringTrackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          animatedProps={arcProps}
          strokeLinecap="round"
          rotation="-90"
          originX={size / 2}
          originY={size / 2}
        />
      </Svg>
      {showLabel && (
        <Text style={[styles.label, { fontSize: labelFontSize, color: strokeColor }]}>
          {Math.round(clamped)}%
        </Text>
      )}
    </View>
  );
}

export const ProgressRing = memo(ProgressRingComponent);

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    position: 'absolute',
    fontWeight: '700',
  },
  pulse: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
  },
});
