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
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Check, ChevronRight, ListPlus, Plus, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AddToListSheet from './AddToListSheet';
import CinematicLift, { type LiftOrigin } from './CinematicLift';
import PressableScale from './PressableScale';
import { usePosterHold } from './usePosterHold';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme, withAlpha } from '../lib/theme';
import { useWatchStore } from '../store/watchStore';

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
type DiscoverPeek = {
  overview: string;
  backdropPath: string | null;
  onDetails: () => void;
  onClose: () => void;
};
type HostPeekData = PeekData & ({ discover: DiscoverPeek; origin?: never } | { origin: LiftOrigin; discover?: never });
let show: ((data: HostPeekData) => void) | null = null;

export function openDiscoverPeek(data: PeekData, discover: DiscoverPeek): boolean {
  if (!show) return false;
  show({ ...data, discover });
  return true;
}

/** Long-press props for a card: opens the peek, or nothing where long-press
 *  already means "highlight". Spread AFTER highlightProps. */
export function useQuickPeek(build: () => PeekData, highlightEnabled: boolean, row?: { width: number; inset: number }) {
  const hold = usePosterHold(origin => show?.({ ...build(), origin }), row);
  return highlightEnabled ? {} : hold;
}

export function usePeekWatchlist(data: Pick<PeekData, 'kind' | 'tmdbId'>) {
  const added = useWatchStore(({ movieWatchlist, watchlist }) => data.kind === 'movie'
    ? movieWatchlist.watch_next.some((item) => item.movie.tmdb_id === data.tmdbId)
      || movieWatchlist.watched.some((item) => item.movie.tmdb_id === data.tmdbId)
    : watchlist.to_watch.results.some((item) => item.show.tmdb_id === data.tmdbId)
      || watchlist.up_to_date.results.some((item) => item.show.tmdb_id === data.tmdbId)
      || watchlist.archived.results.some((item) => item.show.tmdb_id === data.tmdbId));
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const onWatchlist = added || confirmed;

  const add = async () => {
    if (onWatchlist || pending.current) return;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    const { addMovieToWatchlist, addShowToWatchlist } = useWatchStore.getState();
    try {
      const ok = await (data.kind === 'movie' ? addMovieToWatchlist(data.tmdbId) : addShowToWatchlist(data.tmdbId));
      setConfirmed(ok);
      setFailed(!ok);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return { onWatchlist, saving, failed, add };
}

function DiscoverPeekSheet({ data, discover, close }: { data: PeekData; discover: DiscoverPeek; close: () => void }) {
  const { theme: { colors: c } } = useAppTheme();
  const still = usePrefersReducedMotion();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { onWatchlist, saving, failed, add } = usePeekWatchlist(data);

  return (
    <View pointerEvents="box-none" style={styles.sheetPosition}>
      <Animated.View entering={still ? undefined : SlideInDown.duration(220)} accessibilityViewIsModal
        style={[styles.sheet, { backgroundColor: c.bgElevated, borderColor: c.hairline, maxHeight: height - insets.top - 12 }]}>
        <View pointerEvents="box-none" style={styles.sheetTop}>
          <View style={[styles.grabber, { backgroundColor: withAlpha(c.textPrimary, 0.5) }]} />
          <PressableScale accessibilityRole="button" accessibilityLabel="Close quick peek" onPress={close}
            style={[styles.sheetClose, { backgroundColor: c.heroGlassFill, borderColor: c.hairline }]}>
            <X size={20} color={c.textPrimary} />
          </PressableScale>
        </View>
        <ScrollView style={styles.sheetScroll} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }} showsVerticalScrollIndicator={false}>
          <View style={styles.peekArt}>
            {discover.backdropPath && <Image source={`https://image.tmdb.org/t/p/w780${discover.backdropPath}`} style={StyleSheet.absoluteFill} contentFit="cover" />}
            <LinearGradient colors={[withAlpha(c.bgElevated, 0.25), c.bgElevated]} style={StyleSheet.absoluteFill} />
            <View style={styles.artRow}>
              <Image source={data.posterPath ? `${POSTER}${data.posterPath}` : undefined}
                style={[styles.peekPoster, { backgroundColor: c.glassFill }]} contentFit="cover" />
              <View style={styles.artText}>
                <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]}>{data.title}</Text>
                <Text style={[styles.sub, { color: c.textSecondary }]}>{data.subtitle}</Text>
              </View>
            </View>
          </View>
          <View style={styles.sheetBody}>
            {!!discover.overview && <Text style={[styles.synopsis, { color: c.textSecondary }]}>{discover.overview}</Text>}
            <PressableScale accessibilityRole="button" accessibilityState={{ disabled: saving || onWatchlist, busy: saving }}
              disabled={saving || onWatchlist} onPress={add}
              style={[styles.primary, { backgroundColor: onWatchlist ? c.glassFill : c.accentFill }]}>
              {onWatchlist ? <Check size={18} color={c.textPrimary} /> : <Plus size={18} color={c.onAccent} />}
              <Text style={[styles.primaryText, { color: onWatchlist ? c.textPrimary : c.onAccent }]}>
                {onWatchlist ? 'On your watchlist' : saving ? 'Adding…' : failed ? 'Retry add to watchlist' : 'Add to Watchlist'}
              </Text>
            </PressableScale>
            {failed && <Text accessibilityLiveRegion="polite" style={[styles.sub, { color: c.textSecondary }]}>Couldn’t add this title. Try again.</Text>}
            <PressableScale accessibilityRole="button" onPress={() => { close(); discover.onDetails(); }}
              style={[styles.secondary, styles.details, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
              <Text style={[styles.secondaryText, { color: c.textPrimary }]}>View details</Text>
              <ChevronRight size={16} color={c.textPrimary} />
            </PressableScale>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

export default function QuickPeekHost() {
  const { theme, name } = useAppTheme();
  const c = theme.colors;
  const still = usePrefersReducedMotion();
  const [data, setData] = useState<HostPeekData | null>(null);
  const [listFor, setListFor] = useState<PeekData | null>(null);

  useEffect(() => {
    show = setData;
    return () => { show = null; };
  }, []);

  const close = () => { data?.discover?.onClose(); setData(null); };

  return (
    <>
      {data?.origin && (
        <CinematicLift origin={data.origin} title={data.title} posterPath={data.posterPath} onClose={close}>
          {open => (
            <>
              {(data.badge || data.subtitle) && (
                <Text style={[styles.sub, { color: c.textSecondary }]}>{[data.badge, data.subtitle].filter(Boolean).join(' · ')}</Text>
              )}
              {data.progress != null && (
                <View style={[styles.track, { backgroundColor: c.trackRing }]}>
                  <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, data.progress))}%`, backgroundColor: c.accentFill }]} />
                </View>
              )}
              {data.action && (
                <PressableScale onPress={() => open(data.action!.run)} disabled={data.action.disabled}
                  accessibilityRole="button" accessibilityLabel={data.action.label}
                  style={[styles.primary, styles.liftAction, { backgroundColor: data.action.done ? c.glassFill : c.accentFill, opacity: data.action.disabled ? 0.45 : 1 }]}>
                  <Check color={data.action.done ? c.textPrimary : c.onAccent} size={16} strokeWidth={3} />
                  <Text style={[styles.primaryText, { color: data.action.done ? c.textPrimary : c.onAccent }]} numberOfLines={1}>{data.action.label}</Text>
                </PressableScale>
              )}
              <View style={styles.row}>
                <PressableScale onPress={() => open(() => router.push(`/${data.kind}/${data.tmdbId}` as any))} accessibilityRole="button" accessibilityLabel={`Open ${data.title}`}
                  style={[styles.secondary, styles.liftAction, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
                  <Text style={[styles.secondaryText, { color: c.textPrimary }]}>Open</Text>
                  <ChevronRight color={c.textPrimary} size={15} />
                </PressableScale>
                <PressableScale onPress={() => open(() => setTimeout(() => setListFor(data), 260))} accessibilityRole="button" accessibilityLabel="Add to list"
                  style={[styles.secondary, styles.liftAction, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
                  <ListPlus color={c.textPrimary} size={15} />
                  <Text style={[styles.secondaryText, { color: c.textPrimary }]}>Add to list</Text>
                </PressableScale>
              </View>
            </>
          )}
        </CinematicLift>
      )}
      <Modal visible={!!data?.discover} transparent animationType="none" onRequestClose={close} statusBarTranslucent>
        {data?.discover && (
          <>
            <Animated.View entering={still ? undefined : FadeIn.duration(160)} exiting={still ? undefined : FadeOut.duration(140)} style={StyleSheet.absoluteFill}>
              <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(c.bg, name === 'dark' ? 0.82 : 0.72) }]} onPress={close} accessibilityLabel="Dismiss quick peek" />
            </Animated.View>
            <DiscoverPeekSheet key={data.kind + '-' + data.tmdbId} data={data} discover={data.discover} close={close} />
          </>
        )}
      </Modal>
      {listFor && <AddToListSheet visible onClose={() => setListFor(null)} mediaType={listFor.kind === 'show' ? 'tv' : 'movie'} tmdbId={listFor.tmdbId} />}
    </>
  );
}

const styles = StyleSheet.create({
  sheetPosition: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  sheetTop: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, height: 48, justifyContent: 'flex-start', alignItems: 'center' },
  grabber: { width: 36, height: 4, borderRadius: 2, marginTop: 10 },
  sheetClose: { position: 'absolute', right: 12, top: 3, width: 44, height: 44, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  sheetScroll: { flexGrow: 0 },
  peekArt: { minHeight: 178, paddingTop: 48, justifyContent: 'flex-end' },
  peekPoster: { width: 70, height: 105, borderRadius: 10 },
  sheetBody: { gap: 10, paddingHorizontal: 16 },
  synopsis: { fontSize: 14, lineHeight: 21, marginBottom: 4 },
  details: { flex: 0 },
  artRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, padding: 16 },
  artText: { flex: 1, gap: 6, paddingBottom: 2 },
  title: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4, lineHeight: 23 },
  sub: { fontSize: 12.5, lineHeight: 17 },
  liftAction: { borderRadius: 13 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: 23, paddingHorizontal: 16 },
  primaryText: { fontSize: 14, fontWeight: '800', flexShrink: 1 },
  row: { flexDirection: 'row', gap: 10 },
  secondary: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  secondaryText: { fontSize: 13, fontWeight: '700' },
});
