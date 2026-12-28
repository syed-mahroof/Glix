// client-mobile/components/BarRow.tsx
// Bars that always share the width of their card, so a whole year (or a month
// of days) is on screen at once. The chosen bar is lit, the others step back.
// Used by Analytics and by the months in Year in Review.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme, withAlpha } from '../lib/theme';

export interface Bar {
  key: string;
  /** One or two letters below the bar; empty leaves it unnamed. */
  label: string;
  /** What a screen reader says for the bar. */
  said: string;
  value: number;
  /** A second amount, stacked on top in grey. */
  extra?: number;
}

const HEIGHT = 120;

export default function BarRow({ bars, selected, onSelect }: { bars: Bar[]; selected: string; onSelect: (key: string) => void }) {
  const { theme: { colors: c } } = useAppTheme();
  const peak = Math.max(1, ...bars.map((bar) => bar.value + (bar.extra ?? 0)));
  const close = bars.length > 14;
  return (
    <View style={styles.row}>
      {bars.map((bar) => {
        const on = bar.key === selected;
        return (
          <Pressable key={bar.key} onPress={() => onSelect(bar.key)} style={[styles.column, { paddingHorizontal: close ? 1 : 3 }]}
            accessibilityRole="button" accessibilityLabel={bar.said} accessibilityState={{ selected: on }}>
            {!!bar.extra && <View style={[styles.extra, { height: Math.max(3, HEIGHT * bar.extra / peak), backgroundColor: withAlpha(c.textPrimary, on ? 0.7 : 0.35) }]} />}
            <View style={[styles.bar, { height: Math.max(3, HEIGHT * bar.value / peak), backgroundColor: on ? c.accentInk : withAlpha(c.accentInk, 0.45) }]} />
            {/* A day's number is wider than its bar, so the label may spill over its neighbours, which have none. */}
            <View style={styles.labelBox}>
              {!!(bar.label || (on && !close)) && (
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1}
                  style={[styles.label, { color: c.textSecondary }, on && !close && { color: c.onAccent, backgroundColor: c.accentFill }]}>{bar.label}</Text>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', height: HEIGHT + 32 },
  column: { flex: 1, height: '100%', justifyContent: 'flex-end', gap: 2 },
  bar: { borderRadius: 4 },
  extra: { borderRadius: 3 },
  labelBox: { height: 20, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  label: { minWidth: 20, borderRadius: 7, overflow: 'hidden', paddingVertical: 2, fontSize: 11, fontWeight: '700', textAlign: 'center' },
});
