// client-mobile/components/RollingText.tsx
// Countdown text whose changed characters roll in (new digit drops in from
// above, old one drops out), like a departures board, instead of snapping.
// Only characters that actually changed re-mount, so a once-a-second tick
// animates one or two glyphs, not the whole string.
//
// `itemKey` identifies what the text belongs to: when a FlashList cell is
// recycled for a different item, every character changes at once, and that
// must NOT animate (digits would flicker while scrolling).

import React, { useRef } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

const IN = FadeInDown.duration(240);
const OUT = FadeOutDown.duration(200);

export default function RollingText({
  text,
  itemKey,
  style,
}: {
  text: string;
  itemKey: string;
  style: StyleProp<TextStyle>;
}) {
  const lastKey = useRef(itemKey);
  const animate = lastKey.current === itemKey;
  lastKey.current = itemKey;
  const mounted = useRef(false);
  const roll = animate && mounted.current;
  mounted.current = true;

  return (
    <View style={styles.row} accessible accessibilityLabel={text}>
      {Array.from(text).map((ch, i) => (
        <Animated.View key={`${i}-${ch}`} entering={roll ? IN : undefined} exiting={roll ? OUT : undefined}>
          <Text style={[style, styles.glyph]}>{ch === ' ' ? ' ' : ch}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', overflow: 'hidden', alignSelf: 'flex-start' },
  glyph: { fontVariant: ['tabular-nums'] },
});
