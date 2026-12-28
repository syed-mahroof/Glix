// client-mobile/components/ViewToggle.tsx
// The one list/grid button of the Shows and Movies tabs and the My Shows,
// My Movies and My Anime pages. The icon is the view you are in: four shapes
// that sit as two rows or slide into four tiles. The spoken label names what
// a press does. Each screen has its own `scope`, so its choice is saved apart
// (see preferencesStore's useLayoutFor).

import React, { useEffect } from 'react';
import * as Haptics from 'expo-haptics';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { prefersStill, SNAP_SPRING } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { LayoutScope, useLayoutFor, usePreferencesStore } from '../store/preferencesStore';
import PressableScale from './PressableScale';

// left, top, width, height of each shape in a 20 x 20 icon.
const ROWS = [[2, 3.5, 4, 4], [8.5, 3.5, 9.5, 4], [2, 12.5, 4, 4], [8.5, 12.5, 9.5, 4]];
const TILES = [[2, 2, 7, 7], [11, 2, 7, 7], [2, 11, 7, 7], [11, 11, 7, 7]];

function Shape({ i, grid, color }: { i: number; grid: SharedValue<number>; color: string }) {
  // Real sizes, not scale, so the corners stay round. Four childless views out
  // of the flow: nothing else is laid out again.
  const style = useAnimatedStyle(() => {
    const at = (k: number) => interpolate(grid.value, [0, 1], [ROWS[i][k], TILES[i][k]]);
    return { left: at(0), top: at(1), width: at(2), height: at(3) };
  });
  return <Animated.View style={[styles.shape, { backgroundColor: color }, style]} />;
}

export default function ViewToggle({ scope, box }: { scope: LayoutScope; box?: StyleProp<ViewStyle> }) {
  const { theme: { colors: c } } = useAppTheme();
  const layout = useLayoutFor(scope);
  const setLayoutForScope = usePreferencesStore((s) => s.setLayoutForScope);
  const isGrid = layout === 'grid';
  const grid = useSharedValue(isGrid ? 1 : 0);
  useEffect(() => {
    const to = isGrid ? 1 : 0;
    grid.value = prefersStill() ? to : withSpring(to, SNAP_SPRING);
  }, [isGrid, grid]);

  return (
    <PressableScale
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        setLayoutForScope(scope, isGrid ? 'list' : 'grid');
      }}
      style={styles.touch}
      accessibilityRole="button"
      accessibilityLabel={isGrid ? 'Switch to list view' : 'Switch to grid view'}
    >
      <View style={[styles.box, { backgroundColor: c.glassFill, borderColor: c.hairline }, box]}>
        <View style={styles.icon}>
          {ROWS.map((_, i) => <Shape key={i} i={i} grid={grid} color={c.accentInk} />)}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  touch: { minWidth: 44, minHeight: 48, justifyContent: 'center' },
  box: { width: 44, height: 44, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 20, height: 20 },
  shape: { position: 'absolute', borderRadius: 1.6 },
});
