// Shared edition chrome: vol label, close button, page dots / bars, and the
// one-accessible-element wrapper around the active card.
import { Pause, Play, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { usePrefersReducedMotion } from '../../lib/motion';

export const X_DOTS_BOTTOM = 40;
export const Y_DOTS_RIGHT = 4;

export function CloseButton({ onClose, color = '#fff' }: { onClose(): void; color?: string }) {
  return (
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close End Credits" style={styles.close}>
      <X color={color} size={22} />
    </Pressable>
  );
}

/** Pause / Play for editions that move by themselves. */
export function PlayPause({ playing, onToggle, color = '#fff' }: { playing: boolean; onToggle(): void; color?: string }) {
  const Icon = playing ? Pause : Play;
  return (
    <Pressable onPress={onToggle} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} style={styles.close}>
      <Icon color={color} fill={color} size={18} />
    </Pressable>
  );
}

function Dot({ active, x, color }: { active: boolean; x: boolean; color: string }) {
  const reduce = usePrefersReducedMotion();
  const size = useSharedValue(active ? 20 : 8);
  React.useEffect(() => { size.value = reduce ? (active ? 20 : 8) : withTiming(active ? 20 : 8, { duration: 250 }); }, [active, reduce, size]);
  const style = useAnimatedStyle(() => (x ? { width: size.value } : { height: size.value }));
  return <Animated.View style={[{ backgroundColor: color, opacity: active ? 1 : 0.4, borderRadius: 4 }, x ? { height: 8 } : { width: 8 }, style]} />;
}

/** Pill dots (8 -> 20 wide over 250 ms, like HeroCarousel). x: 40 pt above the bottom; y: 4 pt from the right edge. */
export function PageDots({ count, index, axis, onSelect, color = '#fff' }: {
  count: number; index: number; axis: 'x' | 'y'; onSelect?(i: number): void; color?: string;
}) {
  const x = axis === 'x';
  return (
    <View pointerEvents="box-none" style={x ? styles.dotsX : styles.dotsY}>
      {Array.from({ length: count }, (_, i) => (
        <Pressable key={i} hitSlop={x ? { top: 14, bottom: 14, left: 4, right: 4 } : { left: 14, right: 14, top: 4, bottom: 4 }}
          accessibilityRole="button" accessibilityLabel={`Card ${i + 1} of ${count}`} accessibilityState={{ selected: i === index }}
          onPress={() => onSelect?.(i)}>
          <Dot active={i === index} x={x} color={color} />
        </Pressable>
      ))}
    </View>
  );
}

function BarFill({ progress, color }: { progress: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  return <Animated.View style={[styles.barFill, { backgroundColor: color }, style]} />;
}

/** Story segment bars: finished cards full, upcoming empty, the active one
 *  fills with `progress` (0-1, UI thread). Without `progress` it stays empty. */
export function Bars({ count, index, progress, color = '#fff', style }: {
  count: number; index: number; progress?: SharedValue<number>; color?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View pointerEvents="none" style={[styles.bars, style]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.bar}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: 0.3 }]} />
          {i < index ? <View style={[styles.barFill, { backgroundColor: color, width: '100%' }]} />
            : i === index && progress ? <BarFill progress={progress} color={color} /> : null}
        </View>
      ))}
    </View>
  );
}

/** Wraps a card slot. A plain focused card is ONE accessible element with
 *  next/previous actions. An `interactive` card (e.g. the finale's buttons)
 *  is not grouped: its label becomes a visually hidden header (carrying the
 *  actions) and the children stay reachable. Other cards are hidden from
 *  assistive tech. The element type never changes, so a card keeps its state
 *  when it activates. */
export function CardA11y({ focused, label, onStep, interactive, style, pointerEvents, children }: {
  focused: boolean; label: string; onStep(delta: number): void; interactive?: boolean; style?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none' | 'box-none'; children: React.ReactNode;
}) {
  const actions = [{ name: 'increment', label: 'Next card' }, { name: 'decrement', label: 'Previous card' }];
  const onAction = (e: { nativeEvent: { actionName: string } }) =>
    onStep(e.nativeEvent.actionName === 'increment' ? 1 : e.nativeEvent.actionName === 'decrement' ? -1 : 0);
  const group = focused && !interactive;
  return (
    <View style={style} pointerEvents={pointerEvents} accessible={group} accessibilityLabel={group ? label : undefined}
      accessibilityElementsHidden={!focused} importantForAccessibility={focused ? 'yes' : 'no-hide-descendants'}
      accessibilityActions={group ? actions : undefined} onAccessibilityAction={group ? onAction : undefined}>
      {focused && interactive ? (
        <Text accessibilityRole="header" accessibilityActions={actions} onAccessibilityAction={onAction} style={styles.hidden}>{label}</Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dotsX: { position: 'absolute', left: 0, right: 0, bottom: X_DOTS_BOTTOM, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dotsY: { position: 'absolute', right: Y_DOTS_RIGHT, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', gap: 6 },
  bars: { flexDirection: 'row', gap: 4, paddingHorizontal: 12 },
  bar: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden' },
});
