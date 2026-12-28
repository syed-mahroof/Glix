import React, { useEffect, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import PressableScale from './PressableScale';
import { SNAP_SPRING } from '../lib/motion';
import { useAppTheme } from '../lib/theme';

interface SegmentedControlProps<T extends string> {
  segments: { value: T; label: string }[];
  selectedValue: T;
  onValueChange: (value: T) => void;
  /** The main tabs of a hub: 50 high with bold words. */
  large?: boolean;
}

const PAD = 2;

export function SegmentedControl<T extends string>({
  segments,
  selectedValue,
  onValueChange,
  large = false,
}: SegmentedControlProps<T>) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [segmentWidth, setSegmentWidth] = useState(0);
  const index = Math.max(0, segments.findIndex((s) => s.value === selectedValue));

  // The lime pill slides between segments on a spring instead of the active
  // segment's background swapping instantly. First layout places it without
  // animating; later changes spring from wherever it is.
  const x = useSharedValue(0);
  const placed = segmentWidth > 0;
  useEffect(() => {
    if (!placed) return;
    x.value = withSpring(index * segmentWidth, SNAP_SPRING);
  }, [index, segmentWidth, placed, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      testID="segmented-control"
      onLayout={(e) => {
        const w = (e.nativeEvent.layout.width - PAD * 2) / Math.max(1, segments.length);
        if (!placed) x.value = index * w;
        setSegmentWidth(w);
      }}
      style={[styles.segmentedControl, large && styles.largeControl, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
    >
      {placed && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pill, large && styles.largePill, { width: segmentWidth, backgroundColor: c.accentFill }, pill]}
        />
      )}
      {segments.map((segment) => {
        const isActive = selectedValue === segment.value;
        return (
          <PressableScale
            accessibilityRole="tab"
            accessibilityLabel={segment.label}
            accessibilityState={{ selected: isActive }}
            key={segment.value}
            style={[styles.segment, large && styles.largeSegment, !placed && isActive && { backgroundColor: c.accentFill }]}
            onPress={() => {
              if (isActive) return;
              void Haptics.selectionAsync().catch(() => {});
              onValueChange(segment.value);
            }}
          >
            <Text maxFontSizeMultiplier={large ? 1.4 : undefined} style={[styles.segmentText, large && styles.largeText, { color: isActive ? c.onAccent : c.textSecondary }]}>
              {segment.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: PAD,
  },
  pill: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 9,
  },
  segment: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
  },
  largeControl: { borderRadius: 14, minHeight: 50 },
  largePill: { borderRadius: 11 },
  largeSegment: { minHeight: 50 - PAD * 2 - StyleSheet.hairlineWidth * 2, paddingVertical: 0, borderRadius: 11 },
  largeText: { fontSize: 16.5, fontWeight: '700', letterSpacing: -0.3 },
});
