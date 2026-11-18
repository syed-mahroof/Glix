// client-mobile/components/CountUp.tsx
// A headline number that counts up from 0 when it first appears (and when
// the value changes), easing out over ~1.1s. Instant under Reduce Motion.
// One <Text>, driven by requestAnimationFrame for ~65 frames: cheap enough
// for a handful of hero numbers, not meant for list rows.

import React, { useEffect, useState } from 'react';
import { Text, type TextProps } from 'react-native';

import { usePrefersReducedMotion } from '../lib/motion';

const DURATION = 1100;

export default function CountUp({ value, suffix = '', ...textProps }: { value: number; suffix?: string } & TextProps) {
  const decimals = Number.isInteger(value) ? 0 : 1;
  const reduceMotion = usePrefersReducedMotion();
  const [shown, setShown] = useState(reduceMotion ? value : 0);

  useEffect(() => {
    if (reduceMotion) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / DURATION);
      setShown(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  return (
    <Text {...textProps} accessibilityLabel={`${value}${suffix}`}>
      {shown.toFixed(decimals)}
      {suffix}
    </Text>
  );
}
