// client-mobile/components/CountUp.tsx
// A headline number whose digits roll into place like an odometer when it
// first appears (from 0) and whenever the value changes — each digit is its
// own 0-9 column sliding on the UI thread, staggered left to right. Instant
// under Reduce Motion.
//
// Digit columns can't shrink-to-fit like a single <Text>, so values of 100+
// show as whole numbers ("1234h", not "1234.5h"), which keeps the widest
// realistic value (4 digits) inside the hero layouts that use this.

import React, { useEffect } from 'react';
import { StyleSheet, Text, View, type TextProps, type TextStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { usePrefersReducedMotion } from '../lib/motion';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** How the number is written: whole from 100 up, else one decimal if needed. */
export function formatCount(value: number): string {
  if (value >= 100 || Number.isInteger(value)) return String(Math.round(value));
  return value.toFixed(1);
}

function Digit({ digit, index, h, style, still }: { digit: number; index: number; h: number; style: TextStyle; still: boolean }) {
  const y = useSharedValue(still ? digit : 0);
  useEffect(() => {
    y.value = still ? digit : withDelay(index * 70, withTiming(digit, { duration: 1000, easing: Easing.out(Easing.cubic) }));
  }, [digit, index, still, y]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: -y.value * h }] }));
  return (
    <View style={{ height: h, overflow: 'hidden' }}>
      <Animated.View style={roll}>
        {DIGITS.map((d) => <Text key={d} style={[style, styles.digit, { height: h, lineHeight: h }]}>{d}</Text>)}
      </Animated.View>
    </View>
  );
}

export default function CountUp({ value, suffix = '', style, adjustsFontSizeToFit: _fit, numberOfLines: _lines, ...textProps }: { value: number; suffix?: string } & TextProps) {
  const still = usePrefersReducedMotion();
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const h = flat.lineHeight ?? Math.round((flat.fontSize ?? 14) * 1.2);
  const text = formatCount(value);
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={`${text}${suffix}`}>
      {Array.from(text).map((ch, i) => (/\d/.test(ch)
        ? <Digit key={i} digit={Number(ch)} index={i} h={h} style={flat} still={still} />
        : <Text key={i} {...textProps} style={[flat, { height: h, lineHeight: h }]}>{ch}</Text>))}
      {suffix ? <Text {...textProps} style={[flat, { height: h, lineHeight: h }]}>{suffix}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  digit: { fontVariant: ['tabular-nums'] },
});
