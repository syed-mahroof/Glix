// client-mobile/components/EndCreditsBanner.tsx
// The seasonal way into End Credits (spec:
// docs/superpowers/specs/2026-12-02-end-credits-design.md). Shows only while
// End Credits is in season (1 Dec – 15 Jan, see lib/endCredits.ts) AND the
// user watched something that year, built from their own posters.
//   • variant "shows"   — Shows tab card, closable for that year.
//   • variant "profile" — Profile card, replaces the Year in Review row.
// Renders nothing otherwise; `fallback` is what Profile shows instead.

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ChevronRight, X } from 'lucide-react-native';
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import PressableScale from './PressableScale';
import { LAST_JANUARY_DAY } from '../lib/endCredits';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme, withAlpha } from '../lib/theme';
import { hasCredits, useEndCreditsReview, useEndCreditsSeason } from '../lib/useEndCredits';
import { useScreenActive } from '../lib/useScreenActive';
import { usePreferencesStore } from '../store/preferencesStore';
import type { YearReview } from '../store/watchStore';

const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w185';

/** Up to `max` distinct posters from the year, most-watched first. */
export function yearPosters(review: YearReview | null, max = 16): string[] {
  const paths = [...(review?.watched_shows ?? []), ...(review?.watched_movies ?? [])]
    .map((t) => t.poster_path).filter((p): p is string => !!p);
  return [...new Set(paths)].slice(0, max);
}

// Loops only while `run` (screen focused, app in the foreground, motion
// allowed): a blurred tab or a pushed screen otherwise keeps committing a
// frame on the UI thread forever.
function DriftColumn({ posters, reverse, run }: { posters: string[]; reverse: boolean; run: boolean }) {
  const y = useSharedValue(reverse ? 1 : -1);
  useEffect(() => {
    if (!run) return;
    y.value = withRepeat(withTiming(reverse ? -1 : 1, { duration: 16000, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(y);
  }, [run, reverse, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * 40 }] }));
  return (
    <Animated.View style={[styles.column, style]}>
      {posters.map((p, i) => (
        <Image key={`${p}-${i}`} source={{ uri: `${TMDB_IMAGE}${p}` }} style={styles.wallPoster} contentFit="cover" cachePolicy="memory-disk" />
      ))}
    </Animated.View>
  );
}

/** A tilted wall of the year's posters, slowly drifting (still under Reduce
 *  Motion). Fills its parent; used by the banner and the story's intro. */
export function PosterWall({ posters, opacity = 0.55 }: { posters: string[]; opacity?: number }) {
  const reduceMotion = usePrefersReducedMotion();
  const run = useScreenActive() && !reduceMotion;
  if (!posters.length) return null;
  const cell = (c: number, r: number) => posters[(c * 5 + r) % posters.length];
  return (
    <View pointerEvents="none" style={[styles.wall, { opacity }]}>
      {[0, 1, 2, 3].map((c) => (
        <DriftColumn key={c} reverse={c % 2 === 1} run={run} posters={[0, 1, 2, 3, 4, 5].map((r) => cell(c, r))} />
      ))}
    </View>
  );
}

function Shine({ run }: { run: boolean }) {
  const x = useSharedValue(-1);
  useEffect(() => {
    if (!run) return;
    x.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.cubic) }), -1, false);
    return () => cancelAnimation(x);
  }, [run, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 420 }, { rotate: '18deg' }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.shine, style]}>
      <LinearGradient colors={['transparent', 'rgba(228,250,26,0.16)', 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

export default function EndCreditsBanner({ variant, fallback = null, style }: { variant: 'shows' | 'profile'; fallback?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const reduceMotion = usePrefersReducedMotion();
  const screenActive = useScreenActive();
  const year = useEndCreditsSeason();
  const { review } = useEndCreditsReview(year);
  const hiddenYear = usePreferencesStore((s) => s.endCreditsHiddenYear);
  const hide = usePreferencesStore((s) => s.hideEndCredits);
  const posters = useMemo(() => yearPosters(review), [review]);

  if (year == null || !hasCredits(review) || (variant === 'shows' && hiddenYear === year)) return <>{fallback}</>;
  const tall = variant === 'shows';
  const open = () => router.push(`/end-credits?year=${year}` as any);

  return (
    <PressableScale onPress={open} accessibilityRole="button"
      accessibilityLabel={`Your ${year} End Credits. Play your year in watches`}
      style={[styles.card, tall ? styles.tall : styles.short, { borderColor: c.hairline, backgroundColor: c.bgElevated }, style]}>
      <PosterWall posters={posters} />
      <LinearGradient pointerEvents="none" colors={[c.bg, withAlpha(c.bg, 0.55), withAlpha(c.bg, 0)]} locations={[0.15, 0.6, 1]}
        start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      {!reduceMotion && <Shine run={screenActive} />}
      <View style={styles.copy}>
        <Text style={[styles.eyebrow, { color: c.accentInk }]}>{tall ? `NEW · UNTIL JAN ${LAST_JANUARY_DAY}` : `END CREDITS · ${year}`}</Text>
        <Text style={[tall ? styles.title : styles.titleShort, { color: c.textPrimary }]}>
          {tall ? `Your ${year}\nEnd Credits are rolling` : `Your ${year} End Credits`}
        </Text>
        {tall ? (
          <View style={[styles.chip, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
            <Text style={[styles.chipText, { color: c.textPrimary }]}>Play your year</Text>
            <ChevronRight color={c.textPrimary} size={14} />
          </View>
        ) : <Text style={[styles.sub, { color: c.textSecondary }]}>Play your year ›</Text>}
      </View>
      {tall && (
        <PressableScale onPress={() => hide(year)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Hide ${year} End Credits`}
          style={[styles.close, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <X color={c.textSecondary} size={14} />
        </PressableScale>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  tall: { height: 156 },
  short: { height: 96 },
  wall: { position: 'absolute', top: -80, bottom: -80, left: -40, right: -60, flexDirection: 'row', gap: 8, transform: [{ rotate: '-12deg' }] },
  column: { flex: 1, gap: 8 },
  wallPoster: { width: '100%', aspectRatio: 2 / 3, borderRadius: 8 },
  shine: { position: 'absolute', top: -60, bottom: -60, width: 120, left: -60 },
  copy: { flex: 1, padding: 16, justifyContent: 'space-between' },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, lineHeight: 26 },
  titleShort: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  sub: { fontSize: 13, fontWeight: '600' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontSize: 13, fontWeight: '700' },
  close: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
