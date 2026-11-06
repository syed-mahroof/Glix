// client-mobile/components/AnimatedSplash.tsx
// Full-screen animated splash overlay for Glix, wired into app/loading.tsx.
//
// "First Light" choreography (2026-11-06 redesign):
//   1. The orbit logo — cut out of the native splash artwork without its
//      black tile (assets/glix-logo.png, transparent) — settles in.
//   2. A lime halo blooms centred BEHIND the logo (same three-tone light as
//      HaloGlow). A soft black core sits between them, so the glass rings
//      stay crisp on black and the light reads as an even aura around them.
//   3. A glint sweeps across the logo. It is a white-tinted copy of the logo
//      seen through a moving clip window, so only the rings light up, never
//      the empty space around them. The GLIX letters then rise in and catch
//      the light left → right.
//   4. While waiting on `ready` the halo breathes and the shine repeats on a
//      slow cadence, so a 20–50 s Render cold start still feels alive.
//   5. Exit: icon and wordmark recede while the halo rises off the top edge —
//      landing where the hub tabs' HaloGlow sits — then the overlay fades.
//
// JS-only (Reanimated + react-native-svg + expo-image,
// all already in the binary), so changes here ship via `eas update` without a
// new native build. Changing the NATIVE splash image itself still needs one.
//
// Design tokens are intentionally hardcoded, not pulled from lib/theme.ts —
// the splash must look identical regardless of the persisted theme
// (see AI_RULES.md section 2a).

import { Image } from 'expo-image';
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { usePrefersReducedMotion } from '../lib/motion';

const BG = '#000000';
const ACCENT = '#E4FA1A'; // Cinema Neon Yellow
const GREEN = '#96FF6E'; // HaloGlow side tints — light only, never UI color
const GOLD = '#FFD63C';

const LOGO = 156;
// Halo: round and centred on the logo. Its bright middle is hidden by the
// logo's dark core, so what shows is an even aura spreading out around it.
const HALO_W = 460;
const HALO_H = 460;
const HALO_DROP = 0;
// Soft-edged glint built from nested clip windows (wide + faint → narrow +
// bright), since a real alpha mask would need a native module.
const GLINT_LAYERS = [
  { width: LOGO * 0.5, opacity: 0.16 },
  { width: LOGO * 0.3, opacity: 0.22 },
  { width: LOGO * 0.13, opacity: 0.4 },
];

const WORDMARK = ['G', 'L', 'I', 'X'];
const MIN_DISPLAY_MS = 1400; // floor so a fast prefetch never causes a jarring flash
const EXIT_DURATION_MS = 560;
const SHINE_MS = 900;
const SHINE_GAP_MS = 2600;

const glixLogo = require('../assets/glix-logo.png');

type Props = {
  /** Flip to true once the existing auth/prefetch gate (loading.tsx) has resolved. */
  ready: boolean;
  /** Called after the exit animation finishes -- unmount this overlay / navigate here. */
  onExitComplete: () => void;
  /** Optional line under the wordmark for a slow boot (Render free-tier
   *  cold start) or a genuine failure -- absent in the common fast-boot
   *  path, so it never competes with the core choreography above. */
  statusText?: string;
};

export default function AnimatedSplash({ ready, onExitComplete, statusText }: Props) {
  const reducedMotion = usePrefersReducedMotion();
  const mountedAt = useMemo(() => Date.now(), []);
  const { height } = useWindowDimensions();

  const iconOpacity = useSharedValue(0);
  const iconScale = useSharedValue(0.96);
  const haloOpacity = useSharedValue(0);
  const haloScale = useSharedValue(0.6);
  const haloBreath = useSharedValue(1);
  const haloLift = useSharedValue(0);
  const shine = useSharedValue(0); // 0 = parked left of the icon, 1 = past the right edge

  const l0 = useSharedValue(0);
  const l1 = useSharedValue(0);
  const l2 = useSharedValue(0);
  const l3 = useSharedValue(0);
  const letters = [l0, l1, l2, l3];
  const k0 = useSharedValue(0);
  const k1 = useSharedValue(0);
  const k2 = useSharedValue(0);
  const k3 = useSharedValue(0);
  const lit = [k0, k1, k2, k3];

  const contentFade = useSharedValue(1);
  const containerOpacity = useSharedValue(1);

  useEffect(
    () => () => {
      cancelAnimation(haloBreath);
      cancelAnimation(shine);
    },
    [haloBreath, shine]
  );

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(haloBreath);
      cancelAnimation(shine);
      haloBreath.value = 1;
      shine.value = 0;
      iconScale.value = 1;
      haloScale.value = 1;
      iconOpacity.value = withTiming(1, { duration: 200 });
      haloOpacity.value = withTiming(1, { duration: 200 });
      letters.forEach((v) => {
        v.value = withDelay(120, withTiming(1, { duration: 200 }));
      });
      return;
    }

    const out = Easing.out(Easing.cubic);
    iconOpacity.value = withTiming(1, { duration: 260, easing: out });
    iconScale.value = withTiming(1, { duration: 700, easing: out });

    haloOpacity.value = withDelay(120, withTiming(1, { duration: 600, easing: out }));
    haloScale.value = withDelay(120, withTiming(1, { duration: 900, easing: out }));
    haloBreath.value = withDelay(
      1200,
      withRepeat(
        withSequence(
          withTiming(1.07, { duration: 1300, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) })
        ),
        -1
      )
    );

    // First sweep at 350 ms, then a slow repeat while still waiting.
    shine.value = withDelay(
      350,
      withRepeat(
        withSequence(
          withTiming(1, { duration: SHINE_MS, easing: Easing.inOut(Easing.cubic) }),
          withTiming(0, { duration: 0 }),
          withDelay(SHINE_GAP_MS, withTiming(0, { duration: 0 }))
        ),
        -1
      )
    );

    letters.forEach((v, i) => {
      v.value = withDelay(620 + i * 70, withTiming(1, { duration: 380, easing: out }));
    });
    // Light passes across the wordmark left → right, trailing the icon shine.
    lit.forEach((v, i) => {
      v.value = withDelay(820 + i * 90, withTiming(1, { duration: 560, easing: Easing.inOut(Easing.quad) }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  useEffect(() => {
    if (!ready) return;
    const elapsed = Date.now() - mountedAt;
    const wait = Math.max(MIN_DISPLAY_MS - elapsed, 0);
    const timer = setTimeout(() => {
      const done = (finished?: boolean) => {
        'worklet';
        if (finished) runOnJS(onExitComplete)();
      };
      if (reducedMotion) {
        containerOpacity.value = withTiming(0, { duration: 250 }, done);
        return;
      }
      cancelAnimation(shine);
      const inCubic = Easing.in(Easing.cubic);
      contentFade.value = withTiming(0, { duration: EXIT_DURATION_MS * 0.6, easing: inCubic });
      // The halo rises to the top edge — where the hub tabs' HaloGlow lives —
      // so the light carries straight into the first screen.
      haloLift.value = withTiming(1, { duration: EXIT_DURATION_MS, easing: Easing.inOut(Easing.cubic) });
      containerOpacity.value = withDelay(
        EXIT_DURATION_MS * 0.55,
        withTiming(0, { duration: EXIT_DURATION_MS * 0.45, easing: inCubic }, done)
      );
    }, wait);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const containerStyle = useAnimatedStyle(() => ({ opacity: containerOpacity.value }));

  const haloStyle = useAnimatedStyle(() => ({
    opacity: haloOpacity.value,
    transform: [
      { translateY: -haloLift.value * (height / 2 + HALO_DROP + HALO_H * 0.2) },
      { scale: haloScale.value * haloBreath.value * (1 + haloLift.value * 0.7) },
    ],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    opacity: iconOpacity.value * contentFade.value,
    transform: [{ scale: iconScale.value * (0.94 + 0.06 * contentFade.value) }],
  }));

  const wordStyle = useAnimatedStyle(() => ({
    opacity: contentFade.value,
    transform: [{ translateY: (1 - contentFade.value) * -6 }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]} pointerEvents="none">
      <Animated.View style={[styles.halo, haloStyle]}>
        <Svg width={HALO_W} height={HALO_H}>
          <Defs>
            <RadialGradient id="splashCore" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={ACCENT} stopOpacity={0.42} />
              <Stop offset="0.3" stopColor={ACCENT} stopOpacity={0.22} />
              <Stop offset="0.65" stopColor={ACCENT} stopOpacity={0.05} />
              <Stop offset="1" stopColor={ACCENT} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="splashLeft" cx="34%" cy="46%" r="34%">
              <Stop offset="0" stopColor={GREEN} stopOpacity={0.18} />
              <Stop offset="1" stopColor={GREEN} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="splashRight" cx="68%" cy="54%" r="32%">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.14} />
              <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={HALO_W} height={HALO_H} fill="url(#splashCore)" />
          <Rect width={HALO_W} height={HALO_H} fill="url(#splashLeft)" />
          <Rect width={HALO_W} height={HALO_H} fill="url(#splashRight)" />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.iconWrap, iconStyle]}>
        {/* Dark core: keeps the glass interior black like the app icon, so the
            under-glow frames the logo instead of washing through it. */}
        <Svg width={LOGO} height={LOGO} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="logoCore" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={BG} stopOpacity={1} />
              <Stop offset="0.8" stopColor={BG} stopOpacity={1} />
              <Stop offset="0.9" stopColor={BG} stopOpacity={0.7} />
              <Stop offset="1" stopColor={BG} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={LOGO} height={LOGO} fill="url(#logoCore)" />
        </Svg>
        <Image source={glixLogo} style={styles.icon} contentFit="contain" />
        {!reducedMotion &&
          GLINT_LAYERS.map((layer) => (
            <Glint key={layer.width} shine={shine} width={layer.width} opacity={layer.opacity} />
          ))}
      </Animated.View>

      <Animated.View style={[styles.wordRow, wordStyle]}>
        {WORDMARK.map((letter, i) => (
          <LetterReveal key={letter + i} letter={letter} progress={letters[i]} lit={lit[i]} />
        ))}
      </Animated.View>

      {statusText ? <StatusLine text={statusText} /> : null}
    </Animated.View>
  );
}

/** A vertical window that slides across the logo, showing a white-tinted
 *  copy of it. The inner image counter-slides so it stays aligned with the
 *  logo underneath, which makes the light land on the rings only. */
function Glint({ shine, width, opacity }: { shine: SharedValue<number>; width: number; opacity: number }) {
  const windowStyle = useAnimatedStyle(() => {
    const x = -width + shine.value * (LOGO + width * 2);
    return { transform: [{ translateX: x - width / 2 }] };
  });
  const imageStyle = useAnimatedStyle(() => {
    const x = -width + shine.value * (LOGO + width * 2);
    return { transform: [{ translateX: -(x - width / 2) }] };
  });
  return (
    <Animated.View style={[styles.glintWindow, { width, opacity }, windowStyle]}>
      <Animated.View style={[styles.glintImage, imageStyle]}>
        <Image source={glixLogo} style={styles.icon} contentFit="contain" tintColor="#FFFFFF" />
      </Animated.View>
    </Animated.View>
  );
}

function StatusLine({ text }: { text: string }) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: 300 });
  }, [text, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.Text style={[styles.statusText, style]} numberOfLines={2}>
      {text}
    </Animated.Text>
  );
}

function LetterReveal({
  letter,
  progress,
  lit,
}: {
  letter: string;
  progress: SharedValue<number>;
  lit: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    color: interpolateColor(lit.value, [0, 0.45, 1], ['#FFFFFF', ACCENT, '#FFFFFF']),
    transform: [{ translateY: (1 - progress.value) * 10 }],
  }));
  return <Animated.Text style={[styles.letter, style]}>{letter}</Animated.Text>;
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: BG,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  halo: {
    position: 'absolute',
    width: HALO_W,
    height: HALO_H,
    // the column's centre sits ~34 px below the logo's (wordmark underneath)
    top: '50%',
    left: '50%',
    marginLeft: -HALO_W / 2,
    marginTop: -HALO_H / 2 - 34 + HALO_DROP,
  },
  iconWrap: {
    width: LOGO,
    height: LOGO,
  },
  icon: {
    width: LOGO,
    height: LOGO,
  },
  glintWindow: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: LOGO,
    overflow: 'hidden',
  },
  glintImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: LOGO,
    height: LOGO,
  },
  wordRow: {
    flexDirection: 'row',
    marginTop: 28,
  },
  letter: {
    color: '#FFFFFF',
    fontFamily: 'Akony',
    // See app/login.tsx's wordmark style comment — Akony is a single Bold
    // weight; a numeric fontWeight here fights the font resolution on iOS.
    fontWeight: 'normal',
    fontSize: 24,
    letterSpacing: 6,
  },
  statusText: {
    marginTop: 22,
    paddingHorizontal: 40,
    color: 'rgba(255,255,255,0.55)',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
});
