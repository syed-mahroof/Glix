// client-mobile/components/ColdStartHandoff.tsx
// Cold-start hand-off from the native splash into the app (2026-12-04,
// spec: docs/superpowers/specs/2026-12-04-splash-halo-handoff-design.md).
//
// The native splash (app.json → expo-splash-screen: black, glix-logo.png at
// 156 pt, centred) can't animate on iOS. So this overlay first draws that
// exact frame, hides the native splash on its first layout (no visible
// change), and only then moves:
//   • full — First Light's exit: the lime halo blooms behind the logo, then
//     rises off the top edge, where the hub tabs' HaloGlow sits, while the
//     logo recedes and the overlay fades. ~760 ms.
//   • lite — a plain 250 ms cross-fade. Used under Reduce Motion, on
//     low-spec phones (lib/motion.ts isLowEndDevice), and when signed out
//     (login has no HaloGlow to land on). The halo is never mounted.
// Home is already mounted underneath and taps pass through
// (pointerEvents="none"), so this never delays the app. A 4 s watchdog ends it
// even if hideAsync or an animation callback never arrives.
//
// Like AnimatedSplash, colours are hardcoded: this must match the native
// splash whatever the persisted theme.

import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { isLowEndDevice, usePrefersReducedMotion } from '../lib/motion';

const BG = '#000000';
const ACCENT = '#E4FA1A';
const LOGO = 156; // must equal app.json expo-splash-screen imageWidth
const HALO = 460; // same light as AnimatedSplash's halo
const BLOOM_MS = 200;
const EXIT_MS = 560; // AnimatedSplash EXIT_DURATION_MS
const LITE_MS = 250;
// Last resort only (a hideAsync or animation callback that never arrives),
// so it must not cut a motion that merely started late on a busy JS thread.
const WATCHDOG_MS = 4000;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

const glixLogo = require('../assets/glix-logo.png');

type Props = {
  /** Full halo tier only when the app lands on a screen with HaloGlow (signed in). */
  halo: boolean;
  onDone: () => void;
};

export default function ColdStartHandoff({ halo, onDone }: Props) {
  const reducedMotion = usePrefersReducedMotion();
  const { height } = useWindowDimensions();
  // Decided once at mount so a setting change mid-animation can't swap tiers.
  const [full] = useState(() => halo && !reducedMotion && !isLowEndDevice());

  const overlay = useSharedValue(1);
  const logo = useSharedValue(1);
  const haloIn = useSharedValue(0);
  const lift = useSharedValue(0);

  const finished = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  }, [onDone]);

  const started = useRef(false);
  const start = useCallback(() => {
    const done = (ok?: boolean) => {
      'worklet';
      if (ok) runOnJS(finish)();
    };
    if (!full) {
      overlay.value = withTiming(0, { duration: LITE_MS, easing: Easing.linear }, done);
      return;
    }
    haloIn.value = withTiming(1, { duration: BLOOM_MS, easing: EASE_OUT });
    lift.value = withDelay(BLOOM_MS, withTiming(1, { duration: EXIT_MS, easing: EASE_IN_OUT }));
    // In-out, not out: a strong ease-out blinks the logo away before the halo moves.
    logo.value = withDelay(BLOOM_MS, withTiming(0, { duration: EXIT_MS * 0.6, easing: EASE_IN_OUT }));
    overlay.value = withDelay(
      BLOOM_MS + EXIT_MS * 0.55,
      withTiming(0, { duration: EXIT_MS * 0.45, easing: Easing.linear }, done)
    );
  }, [full, finish, overlay, logo, haloIn, lift]);

  // First layout = our frame is on screen, identical to the native splash.
  // Only now hide the native one, then animate.
  const onLayout = useCallback(() => {
    if (started.current) return;
    started.current = true;
    SplashScreen.hideAsync()
      .catch(() => {})
      .finally(start);
  }, [start]);

  useEffect(() => {
    const t = setTimeout(finish, WATCHDOG_MS);
    return () => clearTimeout(t);
  }, [finish]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.value }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logo.value,
    transform: [{ scale: 0.94 + 0.06 * logo.value }],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: haloIn.value,
    transform: [
      { translateY: -lift.value * (height / 2 + HALO * 0.2) },
      { scale: (0.6 + 0.4 * haloIn.value) * (1 + lift.value * 0.7) },
    ],
  }));

  return (
    <Animated.View
      testID="cold-start-handoff"
      style={[styles.container, overlayStyle]}
      pointerEvents="none"
      onLayout={onLayout}
    >
      {full && (
        <Animated.View testID="cold-start-halo" style={[styles.halo, haloStyle]}>
          <Svg width={HALO} height={HALO}>
            <Defs>
              <RadialGradient id="handoffHalo" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={ACCENT} stopOpacity={0.42} />
                <Stop offset="0.3" stopColor={ACCENT} stopOpacity={0.22} />
                <Stop offset="0.65" stopColor={ACCENT} stopOpacity={0.05} />
                <Stop offset="1" stopColor={ACCENT} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={HALO} height={HALO} fill="url(#handoffHalo)" />
          </Svg>
        </Animated.View>
      )}
      <Animated.View style={logoStyle}>
        <Image source={glixLogo} style={styles.logo} contentFit="contain" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: BG,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  halo: {
    position: 'absolute',
    width: HALO,
    height: HALO,
    top: '50%',
    left: '50%',
    marginLeft: -HALO / 2,
    marginTop: -HALO / 2,
  },
  logo: {
    width: LOGO,
    height: LOGO,
  },
});
