// Story shell: tap left third = back, right = next, hold = pause, auto-advance.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bars, CardA11y } from '../EditionChrome';
import type { ShellProps } from './types';
import { useCardChange, useShellState, windowOf } from './useCardChange';

export default function TapStoryShell({ cards, renderCard, labelFor, cardMs = 6500, onIndexChange }: ShellProps) {
  const s = useShellState(cards.length, onIndexChange);
  const insets = useSafeAreaInsets();
  const [paused, setPaused] = useState(false);
  const held = useRef(false);
  const { go, index } = s;
  useCardChange(index, labelFor(cards[index]));

  const running = s.active && !s.screenReader && !paused && index < cards.length - 1;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => go(1), cardMs);
    return () => clearTimeout(t);
  }, [running, index, cardMs, go]);

  const zone = (delta: number, label: string, flex: number) => (
    <Pressable style={{ flex }} accessibilityRole="button" accessibilityLabel={label} delayLongPress={220}
      onLongPress={() => { held.current = true; setPaused(true); }}
      onPressOut={() => { if (held.current) { held.current = false; setPaused(false); } }}
      onPress={() => go(delta)} />
  );
  return (
    <View style={styles.root}>
      <View style={styles.zones} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {zone(-1, 'Previous card', 1)}{zone(1, 'Next card', 2)}
      </View>
      {windowOf(index, cards.length).map((i) => {
        const here = i === index;
        return (
          <CardA11y key={i} focused={here} label={labelFor(cards[i])} onStep={go}
            style={[StyleSheet.absoluteFill, { zIndex: here ? 1 : 0 }]}
            pointerEvents={here && cards[i] === 'finale' ? 'box-none' : 'none'}>
            {renderCard(cards[i], i, here && s.active)}
          </CardA11y>
        );
      })}
      <Bars count={cards.length} index={index} style={[styles.bars, { top: insets.top + 8 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  zones: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
  bars: { position: 'absolute', left: 0, right: 0, zIndex: 2 },
});
