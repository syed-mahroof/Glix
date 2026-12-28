// client-mobile/components/RowSkeleton.tsx
// First-load placeholder for row lists (Shows hub, Movies): card-shaped
// blocks with a soft light sweep, instead of a bare spinner. Each block runs
// one transform-only loop on the UI thread; under Reduce Motion they stay
// static.

import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';

function ShimmerBlock({ width, height, radius = 8 }: { width: DimensionValue; height: number; radius?: number }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const reduceMotion = usePrefersReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    t.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }), -1, false);
    return () => cancelAnimation(t);
  }, [reduceMotion, t]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: -160 + t.value * 480 }] }));
  const shine = theme.name === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.65)';

  return (
    <View style={[styles.block, { width, height, borderRadius: radius, backgroundColor: c.glassFill }]}>
      {!reduceMotion && (
        <Animated.View style={[styles.band, sweep]}>
          <LinearGradient
            colors={['transparent', shine, 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
    </View>
  );
}

/** Poster and inset of the row each list loads into, so nothing jumps. */
const CARDS = {
  row: { width: 54, height: 80, radius: 10, padding: 10 },
  reel: { width: 56, height: 84, radius: 10, padding: 8 },
  ticket: { width: 51, height: 76, radius: 9, padding: 8 },
};

export default function RowSkeleton({ rows = 6, card = 'row' }: { rows?: number; card?: keyof typeof CARDS }) {
  const { padding, ...poster } = CARDS[card];
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <View style={styles.list} accessibilityRole="progressbar" accessibilityLabel="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, { borderColor: c.hairline, padding }]}>
          <ShimmerBlock {...poster} />
          <View style={styles.text}>
            <ShimmerBlock width="70%" height={14} />
            <ShimmerBlock width="45%" height={11} />
            <ShimmerBlock width="55%" height={15} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 14, paddingTop: 4 },
  row: {
    flexDirection: 'row',
    gap: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    marginBottom: 10,
  },
  text: { flex: 1, gap: 9 },
  block: { overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, width: 160 },
});
