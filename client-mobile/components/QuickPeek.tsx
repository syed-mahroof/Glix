// client-mobile/components/QuickPeek.tsx
// Long-press a library poster or row for a Quick Peek: the title lifts into
// a card over a dimmed screen with its art, next episode / progress, and the
// actions you'd otherwise open the page for (Mark watched, Open, Add to
// list). One host at the root (like ThemeReveal); cards call `useQuickPeek`.
//
// Long-press already toggles the neon highlight on the filters that enable
// it (Not Started, Attention, Watch Next), so `useQuickPeek` steps aside
// there and the highlight gesture is unchanged.

import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Check, ChevronRight, ListPlus } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from 'react-native-reanimated';

import AddToListSheet from './AddToListSheet';
import PressableScale from './PressableScale';
import { usePrefersReducedMotion } from '../lib/motion';
import { elevation, useAppTheme, withAlpha } from '../lib/theme';

export interface PeekData {
  kind: 'show' | 'movie';
  tmdbId: number;
  title: string;
  posterPath: string | null;
  subtitle?: string;
  /** Small chip over the art, e.g. "S02 · E05". */
  badge?: string;
  /** 0–100. */
  progress?: number;
  action?: { label: string; done?: boolean; disabled?: boolean; run: () => void };
}

const POSTER = 'https://image.tmdb.org/t/p/w342';
let show: ((data: PeekData) => void) | null = null;

/** Long-press props for a card: opens the peek, or nothing where long-press
 *  already means "highlight". Spread AFTER highlightProps. */
export function useQuickPeek(build: () => PeekData, highlightEnabled: boolean) {
  const open = useCallback(() => {
    if (!show) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    show(build());
  }, [build]);
  return highlightEnabled ? {} : { onLongPress: open, delayLongPress: 380 };
}

export default function QuickPeekHost() {
  const { theme, name } = useAppTheme();
  const c = theme.colors;
  const still = usePrefersReducedMotion();
  const [data, setData] = useState<PeekData | null>(null);
  const [listFor, setListFor] = useState<PeekData | null>(null);

  useEffect(() => {
    show = setData;
    return () => { show = null; };
  }, []);

  const close = () => setData(null);
  const go = (d: PeekData) => { close(); router.push(`/${d.kind}/${d.tmdbId}` as any); };

  return (
    <>
      <Modal visible={!!data} transparent animationType="none" onRequestClose={close} statusBarTranslucent>
        {data && (
          <>
            <Animated.View entering={still ? undefined : FadeIn.duration(160)} exiting={still ? undefined : FadeOut.duration(140)} style={StyleSheet.absoluteFill}>
              <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(c.bg, name === 'dark' ? 0.82 : 0.72) }]} onPress={close} accessibilityLabel="Close quick peek" />
            </Animated.View>
            <View pointerEvents="box-none" style={styles.center}>
              <Animated.View entering={still ? undefined : ZoomIn.springify().damping(17).stiffness(220)} exiting={still ? undefined : ZoomOut.duration(140)}
                style={[styles.card, { backgroundColor: c.bgElevated, borderColor: c.hairline }, elevation(theme, 2)]}>
                <View style={styles.art}>
                  {data.posterPath && <Image source={{ uri: `${POSTER}${data.posterPath}` }} style={StyleSheet.absoluteFill} blurRadius={Platform.OS === 'web' ? 0 : 30} contentFit="cover" />}
                  <LinearGradient colors={[withAlpha(c.bgElevated, 0.2), c.bgElevated]} style={StyleSheet.absoluteFill} />
                  <View style={styles.artRow}>
                    <Image source={data.posterPath ? { uri: `${POSTER}${data.posterPath}` } : undefined} style={[styles.poster, { backgroundColor: c.glassFill }]} contentFit="cover" />
                    <View style={styles.artText}>
                      {data.badge ? <View style={[styles.badge, { backgroundColor: c.accentFill }]}><Text style={[styles.badgeText, { color: c.onAccent }]}>{data.badge}</Text></View> : null}
                      <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={3}>{data.title}</Text>
                      {data.subtitle ? <Text style={[styles.sub, { color: c.textSecondary }]} numberOfLines={2}>{data.subtitle}</Text> : null}
                    </View>
                  </View>
                </View>
                <View style={styles.body}>
                  {data.progress != null && (
                    <View style={[styles.track, { backgroundColor: c.trackRing }]}>
                      <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, data.progress))}%`, backgroundColor: c.accentFill }]} />
                    </View>
                  )}
                  {data.action && (
                    <PressableScale onPress={() => { data.action!.run(); close(); }} disabled={data.action.disabled}
                      accessibilityRole="button" accessibilityLabel={data.action.label}
                      style={[styles.primary, { backgroundColor: data.action.done ? c.glassFill : c.accentFill, opacity: data.action.disabled ? 0.45 : 1 }]}>
                      <Check color={data.action.done ? c.textPrimary : c.onAccent} size={16} strokeWidth={3} />
                      <Text style={[styles.primaryText, { color: data.action.done ? c.textPrimary : c.onAccent }]} numberOfLines={1}>{data.action.label}</Text>
                    </PressableScale>
                  )}
                  <View style={styles.row}>
                    <PressableScale onPress={() => go(data)} accessibilityRole="button" accessibilityLabel={`Open ${data.title}`}
                      style={[styles.secondary, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
                      <Text style={[styles.secondaryText, { color: c.textPrimary }]}>Open</Text>
                      <ChevronRight color={c.textPrimary} size={15} />
                    </PressableScale>
                    <PressableScale onPress={() => { close(); setTimeout(() => setListFor(data), 260); }} accessibilityRole="button" accessibilityLabel="Add to list"
                      style={[styles.secondary, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
                      <ListPlus color={c.textPrimary} size={15} />
                      <Text style={[styles.secondaryText, { color: c.textPrimary }]}>Add to list</Text>
                    </PressableScale>
                  </View>
                </View>
              </Animated.View>
            </View>
          </>
        )}
      </Modal>
      {listFor && <AddToListSheet visible onClose={() => setListFor(null)} mediaType={listFor.kind === 'show' ? 'tv' : 'movie'} tmdbId={listFor.tmdbId} />}
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  card: { width: '100%', maxWidth: 360, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  art: { height: 176, justifyContent: 'flex-end' },
  artRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, padding: 16 },
  poster: { width: 92, height: 138, borderRadius: 10 },
  artText: { flex: 1, gap: 6, paddingBottom: 2 },
  badge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.6 },
  title: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4, lineHeight: 23 },
  sub: { fontSize: 12.5, lineHeight: 17 },
  body: { padding: 16, paddingTop: 6, gap: 10 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: 23, paddingHorizontal: 16 },
  primaryText: { fontSize: 14, fontWeight: '800', flexShrink: 1 },
  row: { flexDirection: 'row', gap: 10 },
  secondary: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  secondaryText: { fontSize: 13, fontWeight: '700' },
});
