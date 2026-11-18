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
}

const PAD = 2;

export function SegmentedControl<T extends string>({
  segments,
  selectedValue,
  onValueChange,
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
      onLayout={(e) => {
        const w = (e.nativeEvent.layout.width - PAD * 2) / Math.max(1, segments.length);
        if (!placed) x.value = index * w;
        setSegmentWidth(w);
      }}
      style={[styles.segmentedControl, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
    >
      {placed && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pill, { width: segmentWidth, backgroundColor: c.accentFill }, pill]}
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
            style={[styles.segment, !placed && isActive && { backgroundColor: c.accentFill }]}
            onPress={() => {
              if (isActive) return;
              void Haptics.selectionAsync().catch(() => {});
              onValueChange(segment.value);
            }}
          >
            <Text style={[styles.segmentText, { color: isActive ? c.onAccent : c.textSecondary }]}>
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
});
