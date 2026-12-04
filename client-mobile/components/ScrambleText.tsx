// client-mobile/components/ScrambleText.tsx
// Text that "decrypts" into place: random glyphs resolve into the real text
// left → right over ~0.7s (spoiler reveals). Plain text under Reduce Motion
// and for screen readers (the accessibility label is always the real text).

import React, { useEffect, useState } from 'react';
import { Text, type TextProps } from 'react-native';

import { isReduceMotionEnabled } from '../lib/motion';
import { scrambleFrame } from '../lib/scramble';

const TICK_MS = 40;
const FRAMES = 18;

export default function ScrambleText({ text, ...props }: { text: string } & TextProps) {
  const [shown, setShown] = useState(() => (isReduceMotionEnabled() ? text : scrambleFrame(text, 0)));
  useEffect(() => {
    if (isReduceMotionEnabled()) { setShown(text); return; }
    let frame = 0;
    const step = Math.max(1, Math.ceil(text.length / FRAMES));
    const id = setInterval(() => {
      frame += 1;
      const revealed = frame * step;
      setShown(revealed >= text.length ? text : scrambleFrame(text, revealed));
      if (revealed >= text.length) clearInterval(id);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [text]);
  return <Text {...props} accessibilityLabel={text}>{shown}</Text>;
}
