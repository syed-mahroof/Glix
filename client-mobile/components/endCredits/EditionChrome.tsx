// Shared edition chrome: vol label, close button, page dots / bars, and the
// one-accessible-element wrapper around the active card.
import { X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export const X_DOTS_BOTTOM = 40;
export const Y_DOTS_RIGHT = 4;

export function CloseButton({ onClose, color = '#fff' }: { onClose(): void; color?: string }) {
  return (
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close End Credits" style={styles.close}>
      <X color={color} size={22} />
    </Pressable>
  );
}

export const VolLabel = ({ vol, year, color = '#fff' }: { vol: number; year: number; color?: string }) => (
  <Text style={[styles.vol, { color }]}>{`VOL. ${vol} · ${year}`}</Text>
);

/** Pill dots (8 -> 20 wide, like HeroCarousel). x: 40 pt above the bottom; y: 4 pt from the right edge. */
export function PageDots({ count, index, axis, onSelect, color = '#fff' }: {
  count: number; index: number; axis: 'x' | 'y'; onSelect?(i: number): void; color?: string;
}) {
  const x = axis === 'x';
  return (
    <View pointerEvents="box-none" style={x ? styles.dotsX : styles.dotsY}>
      {Array.from({ length: count }, (_, i) => (
        <Pressable key={i} hitSlop={x ? { top: 14, bottom: 14, left: 4, right: 4 } : { left: 14, right: 14, top: 4, bottom: 4 }}
          accessibilityRole="button" accessibilityLabel={`Card ${i + 1} of ${count}`} accessibilityState={{ selected: i === index }}
          onPress={() => onSelect?.(i)}
          style={[{ backgroundColor: color, opacity: i === index ? 1 : 0.4, borderRadius: 4 },
            x ? { height: 8, width: i === index ? 20 : 8 } : { width: 8, height: i === index ? 20 : 8 }]} />
      ))}
    </View>
  );
}

/** Story-style segment bars (filled up to the active card). */
export function Bars({ count, index, color = '#fff', style }: { count: number; index: number; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[styles.bars, style]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.bar, { backgroundColor: color, opacity: i <= index ? 1 : 0.3 }]} />
      ))}
    </View>
  );
}

/** Wraps a card slot. The focused card is ONE accessible element carrying
 *  next/previous actions; other cards are hidden from assistive tech. The
 *  element type never changes so a card keeps its state when it activates. */
export function CardA11y({ focused, label, onStep, style, pointerEvents, children }: {
  focused: boolean; label: string; onStep(delta: number): void; style?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none' | 'box-none'; children: React.ReactNode;
}) {
  return (
    <View style={style} pointerEvents={pointerEvents} accessible={focused} accessibilityLabel={focused ? label : undefined}
      accessibilityElementsHidden={!focused} importantForAccessibility={focused ? 'yes' : 'no-hide-descendants'}
      accessibilityActions={focused ? [{ name: 'increment', label: 'Next card' }, { name: 'decrement', label: 'Previous card' }] : undefined}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : e.nativeEvent.actionName === 'decrement' ? -1 : 0)}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  vol: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  dotsX: { position: 'absolute', left: 0, right: 0, bottom: X_DOTS_BOTTOM, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dotsY: { position: 'absolute', right: Y_DOTS_RIGHT, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', gap: 6 },
  bars: { flexDirection: 'row', gap: 4, paddingHorizontal: 12 },
  bar: { flex: 1, height: 3, borderRadius: 2 },
});
