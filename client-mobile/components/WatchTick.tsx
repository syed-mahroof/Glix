// client-mobile/components/WatchTick.tsx
// The "mark watched" tick shared by the Shows reel row and the movie ticket:
// a neon disc fills, the tick draws itself, a ring ripples out. At rest it is
// an empty ring with a dim tick, so it never reads as already watched.
//
// `useWatchTick` owns the values; the row decides when to play or settle.

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useAppTheme } from '../lib/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK = 'M4.5 12.5l5 5L19.5 7';
const CHECK_LENGTH = 22;

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** From tap to a clear ring again. */
export const TICK_MS = 420;

export interface WatchTickState {
  fill: SharedValue<number>;
  draw: SharedValue<number>;
  ripple: SharedValue<number>;
  /** Jump to rest, no motion: filled when watched, empty when not. */
  settle: (watched: boolean) => void;
  /** Play the tick. `stay` leaves it filled; otherwise it clears itself. */
  play: (stay: boolean) => void;
}

export function useWatchTick(watched: boolean): WatchTickState {
  const fill = useSharedValue(watched ? 1 : 0);
  const draw = useSharedValue(watched ? 1 : 0);
  const ripple = useSharedValue(0);
  return useMemo(() => ({
    fill,
    draw,
    ripple,
    settle: (on) => {
      fill.value = on ? 1 : 0;
      draw.value = on ? 1 : 0;
      ripple.value = 0;
    },
    play: (stay) => {
      const fillIn = withTiming(1, { duration: 130, easing: EASE_OUT });
      fill.value = stay ? fillIn : withSequence(fillIn, withDelay(160, withTiming(0, { duration: 130 })));
      // Restart from zero, so every tap of a quick run draws its own tick.
      draw.value = withSequence(withTiming(0, { duration: 0 }), withDelay(40, withTiming(1, { duration: 150, easing: EASE_OUT })));
      ripple.value = withSequence(withTiming(0, { duration: 0 }), withDelay(70, withTiming(1, { duration: 330, easing: EASE_OUT })));
    },
  }), [fill, draw, ripple]);
}

export default function WatchTick({ tick, size, highlighted = false }: {
  tick: WatchTickState;
  size: number;
  /** On a neon (highlighted) card the disc and tick swap colours. */
  highlighted?: boolean;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const { fill, draw, ripple } = tick;
  const icon = Math.round(size * 0.48);
  const round = { borderRadius: size / 2 };

  const discStyle = useAnimatedStyle(() => ({
    opacity: fill.value,
    transform: [{ scale: 0.7 + 0.3 * fill.value }],
  }));
  const rippleStyle = useAnimatedStyle(() => ({
    opacity: ripple.value > 0 && ripple.value < 1 ? 0.6 * (1 - ripple.value) : 0,
    transform: [{ scale: 1 + 0.4 * ripple.value }],
  }));
  // One past the length, so the round cap does not leave a dot before it draws.
  const drawProps = useAnimatedProps(() => ({ strokeDashoffset: (CHECK_LENGTH + 1) * (1 - draw.value) }));

  return (
    <View pointerEvents="none" style={[styles.center, { width: size, height: size }]}>
      <View style={[StyleSheet.absoluteFill, round, styles.ring, { borderColor: highlighted ? c.onAccent : c.hairline }]} />
      <Svg width={icon} height={icon} viewBox="0 0 24 24" opacity={highlighted ? 0.7 : 0.55}>
        <Path d={CHECK} fill="none" stroke={highlighted ? c.onAccent : c.textTertiary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, round, styles.ring, { borderColor: highlighted ? c.onAccent : c.accentInk }, rippleStyle]} />
      <Animated.View style={[StyleSheet.absoluteFill, round, styles.center, { backgroundColor: highlighted ? c.onAccent : c.accentFill }, discStyle]}>
        <Svg width={icon} height={icon} viewBox="0 0 24 24">
          <AnimatedPath
            d={CHECK}
            fill="none"
            stroke={highlighted ? c.accentFill : c.onAccent}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${CHECK_LENGTH} ${CHECK_LENGTH * 2}`}
            animatedProps={drawProps}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 2 },
});
