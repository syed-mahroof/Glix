// client-mobile/components/tour/Scenes.tsx
// The tour's first and last screens, and the poster that flies to the Shows tab.

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Check } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeInDown, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePrefersReducedMotion } from '../../lib/motion';
import { useAppTheme, withAlpha } from '../../lib/theme';
import PressableScale from '../PressableScale';
import { MOVES, POSTER } from './content';

const IMAGE = 'https://image.tmdb.org/t/p/w342';
export const FLIGHT_MS = 720;

export function BigButton({ label, onPress, quiet = false }: { label: string; onPress: () => void; quiet?: boolean }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <PressableScale
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={[styles.button, !quiet && { backgroundColor: c.accentFill }]}
    >
      <Text style={[styles.buttonText, { color: quiet ? c.textSecondary : c.onAccent }]}>{label}</Text>
    </PressableScale>
  );
}

// ─── Welcome ──────────────────────────────────────────────────────────────────

const FAN = [
  { poster: POSTER.dragon, x: -76, y: 16, turn: -13 },
  { poster: POSTER.severance, x: 76, y: 16, turn: 13 },
  { poster: POSTER.arcane, x: 0, y: 0, turn: 0 },
];

function FanPoster({ poster, x, y, turn, index, still }: (typeof FAN)[number] & { index: number; still: boolean }) {
  const { theme: { colors: c } } = useAppTheme();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.value = withDelay(120 + index * 90, withSpring(1, { duration: 700, dampingRatio: 0.72 }));
  }, [still, index, p]);
  // Dealt from one pile in the middle.
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 3),
    transform: [
      { translateX: x * p.value }, { translateY: y * p.value + 60 * (1 - p.value) },
      { rotate: `${turn * p.value}deg` }, { scale: 0.9 + 0.1 * p.value },
    ],
  }));
  return (
    <Animated.View style={[styles.fanPoster, { backgroundColor: c.bgElevated, borderColor: c.edgeLight }, style]}>
      <Image source={`${IMAGE}${poster}`} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Animated.View>
  );
}

export function Welcome({ onStart, onLeave }: { onStart: () => void; onLeave: () => void }) {
  const { theme: { colors: c } } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const still = usePrefersReducedMotion();
  return (
    <ScrollView
      bounces={false} showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.scene, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
    >
      <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.fan, { minHeight: Math.min(330, height * 0.42) }]}>
        {FAN.map((item, i) => <FanPoster key={item.poster} {...item} index={i} still={still} />)}
        <LinearGradient pointerEvents="none" colors={[withAlpha(c.bg, 0), c.bg]} style={styles.fanFade} />
      </View>
      <Animated.View entering={still ? undefined : FadeInDown.delay(260).duration(320)}>
        <Text accessibilityRole="header" style={[styles.big, { color: c.textPrimary }]}>{'Learn Glix\nby using it.'}</Text>
        <Text style={[styles.body, { color: c.textSecondary }]}>
          Four quick moves on real screens. Nothing you do here is saved, and you can take the tour again from Settings.
        </Text>
        <BigButton label="Show me" onPress={onStart} />
        <BigButton quiet label="I'll look around myself" onPress={onLeave} />
      </Animated.View>
    </ScrollView>
  );
}

// ─── Ticket ───────────────────────────────────────────────────────────────────

const HOLES = Array.from({ length: 22 }, (_, i) => i);

export function Ticket({ onFinish, onGuide }: { onFinish: () => void; onGuide: () => void }) {
  const { theme: { colors: c } } = useAppTheme();
  const insets = useSafeAreaInsets();
  const still = usePrefersReducedMotion();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.value = withSpring(1, { duration: 760, dampingRatio: 0.7 });
  }, [still, p]);
  const rise = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 2),
    transform: [{ translateY: 90 * (1 - p.value) }, { rotate: `${-7 + 5 * p.value}deg` }],
  }));
  return (
    <ScrollView
      bounces={false} showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.scene, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
    >
      <View style={styles.ticketRoom}>
        <Animated.View style={[styles.ticket, { backgroundColor: c.accentFill }, rise]}>
          <Text style={[styles.admit, { color: c.onAccent }]}>Glix · Admit one</Text>
          <Text accessibilityRole="header" style={[styles.ticketTitle, { color: c.onAccent }]}>You know your way around.</Text>
          <View style={styles.seam}>
            {HOLES.map((i) => <View key={i} style={[styles.hole, { backgroundColor: c.bg }]} />)}
            <View style={[styles.notch, styles.notchLeft, { backgroundColor: c.bg }]} />
            <View style={[styles.notch, styles.notchRight, { backgroundColor: c.bg }]} />
          </View>
          <View style={styles.stamps}>
            {MOVES.map((move, i) => (
              <Animated.View key={move} entering={still ? undefined : ZoomIn.delay(420 + i * 110).duration(220)} style={[styles.stamp, i % 2 === 0 && styles.stampWide]}>
                <View style={[styles.stampIcon, { backgroundColor: c.onAccent }]}><Check size={12} strokeWidth={3.5} color={c.accentFill} /></View>
                <Text style={[styles.stampText, { color: c.onAccent }]}>{move}</Text>
              </Animated.View>
            ))}
          </View>
        </Animated.View>
      </View>
      <Animated.View entering={still ? undefined : FadeIn.delay(360).duration(300)}>
        <Text style={[styles.ready, { color: c.textPrimary }]}>You’re all set.</Text>
        <Text style={[styles.body, { color: c.textSecondary }]}>This tour and a guide to every button are in Settings, under Help.</Text>
        <BigButton label="Start watching" onPress={onFinish} />
        <BigButton quiet label="What do the other buttons do?" onPress={onGuide} />
      </Animated.View>
    </ScrollView>
  );
}

// ─── Flight ───────────────────────────────────────────────────────────────────

export function FlyingPoster({ poster, to }: { poster: string; to: { x: number; y: number } }) {
  const { width, height } = useWindowDimensions();
  const p = useSharedValue(0);
  const fromX = width / 2;
  const fromY = height * 0.42;
  useEffect(() => { p.value = withTiming(1, { duration: FLIGHT_MS, easing: Easing.bezier(0.6, 0, 0.3, 1) }); }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.9, 1], [1, 1, 0]),
    transform: [
      { translateX: fromX - 70 + (to.x - fromX) * p.value },
      // Up a little first, then down into the tab.
      { translateY: fromY - 105 + (to.y - fromY) * p.value - 90 * Math.sin(Math.PI * p.value) },
      { rotate: `${-14 * p.value}deg` },
      { scale: interpolate(p.value, [0, 1], [1, 0.16]) },
    ],
  }), [fromX, fromY, to.x, to.y]);
  return (
    <Animated.View pointerEvents="none" style={[styles.flying, style]}>
      <Image source={`${IMAGE}${poster}`} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { flexGrow: 1, justifyContent: 'space-between', gap: 24, paddingHorizontal: 22 },
  button: { minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 8 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 23, marginBottom: 14 },

  fan: { alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
  fanPoster: { position: 'absolute', width: 170, height: 255, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  fanFade: { position: 'absolute', left: -22, right: -22, bottom: 0, height: 70 },
  big: { fontSize: 38, lineHeight: 41, fontWeight: '800', letterSpacing: -1.3, marginBottom: 12 },

  ticketRoom: { flexGrow: 1, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 10 },
  ticket: { borderRadius: 20, paddingHorizontal: 22, paddingVertical: 22 },
  admit: { fontSize: 13, fontWeight: '700' },
  ticketTitle: { fontSize: 40, lineHeight: 41, fontWeight: '800', letterSpacing: -1.6, marginTop: 28 },
  seam: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 24, marginVertical: 14, marginHorizontal: -6 },
  hole: { width: 4, height: 4, borderRadius: 2 },
  notch: { position: 'absolute', width: 24, height: 24, borderRadius: 12 },
  notchLeft: { left: -28 },
  notchRight: { right: -28 },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  stamp: { width: '42%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  stampWide: { width: '58%' }, // "Countdown" does not fit half a ticket at 320 wide.
  stampIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  stampText: { fontSize: 14, fontWeight: '700' },
  ready: { fontSize: 26, fontWeight: '800', letterSpacing: -0.7, marginBottom: 6 },

  flying: { position: 'absolute', left: 0, top: 0, width: 140, height: 210, borderRadius: 14, overflow: 'hidden' },
});
