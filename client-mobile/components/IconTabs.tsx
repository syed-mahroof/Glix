// client-mobile/components/IconTabs.tsx
// Sub-menu of icons that open: one row of icons, where the selected one
// stretches into a soft box and its name slides out. Sits one level below
// SegmentedControl, so it has no lime fill, only a lime icon.
// Boxes are drawn 36 high inside 48 high touch areas.

import React, { useEffect, useState } from 'react';
import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { prefersStill } from '../lib/motion';
import { useAppTheme, withAlpha } from '../lib/theme';
import PressableScale from './PressableScale';

export interface IconTab<T extends string> { value: T; label: string; Icon: LucideIcon }

const OPEN = { duration: 280, easing: Easing.bezier(0.23, 1, 0.32, 1) };

function Item({ label, Icon, open, onPress }: { label: string; Icon: LucideIcon; open: boolean; onPress: () => void }) {
  const { theme: { colors: c } } = useAppTheme();
  const [labelWidth, setLabelWidth] = useState(0);
  const p = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    const to = open ? 1 : 0;
    p.value = prefersStill() ? to : withTiming(to, OPEN);
  }, [open, p]);
  const box = useAnimatedStyle(() => ({ opacity: p.value }));
  // Width, not transform: the icons beside it have to move over. The row is
  // four small views, and slow phones skip the slide.
  const name = useAnimatedStyle(() => ({ width: p.value * labelWidth, opacity: p.value }), [labelWidth]);

  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: open }}
      onPress={() => {
        if (open) return;
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[styles.touch, { flexShrink: open ? 1 : 20 }]}
    >
      <View style={styles.item}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(c.textPrimary, 0.1) }, box]} />
        <Icon color={open ? c.accentInk : c.textSecondary} size={17} strokeWidth={2} style={styles.icon} />
        <Animated.View style={[styles.name, name]}>
          {/* Wider than any name, so the text is measured at its natural width while closed. */}
          <View style={styles.measure}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              onLayout={(e) => setLabelWidth(Math.ceil(e.nativeEvent.layout.width))}
              style={[styles.label, { color: c.textPrimary }]}
            >
              {label}
            </Text>
          </View>
        </Animated.View>
      </View>
    </PressableScale>
  );
}

export default function IconTabs<T extends string>({ items, value, onChange, end, wrap }: {
  items: IconTab<T>[];
  value: T;
  onChange: (value: T) => void;
  /** A button kept at the far end of the row. */
  end?: React.ReactNode;
  /** Puts something around each tab. The button guide marks them this way. */
  wrap?: (value: T, tab: React.ReactElement) => React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View accessibilityRole="tablist" style={styles.items}>
        {items.map((item) => {
          const tab = <Item key={item.value} label={item.label} Icon={item.Icon} open={item.value === value} onPress={() => onChange(item.value)} />;
          return wrap ? <React.Fragment key={item.value}>{wrap(item.value, tab)}</React.Fragment> : tab;
        })}
      </View>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  // The 48 high touch area already holds 6 of space above and below the 36 high box.
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginTop: -6, marginBottom: 4 },
  items: { flex: 1, flexDirection: 'row', gap: 2 },
  // 44 wide, but on a narrow phone the closed icons go down to 36 so the open
  // name keeps its room.
  touch: { height: 48, minWidth: 36, alignItems: 'center', justifyContent: 'center' },
  item: { height: 36, minWidth: 44, paddingHorizontal: 13, borderRadius: 11, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  icon: { flexShrink: 0 },
  name: { height: 36, overflow: 'hidden' },
  measure: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 240, flexDirection: 'row', alignItems: 'center' },
  label: { paddingLeft: 7, fontSize: 12.5, fontWeight: '600' },
});
