// Aurora finale: one glass card (year, posters, numbers, your type in the look's accent) and the Share / Full breakdown buttons,
// one bottom-anchored column (safe area + dot gutter) so a long title grows upward and never meets the buttons.
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { Glass, Rise, useAu } from './auroraUi';

const TMDB = 'https://image.tmdb.org/t/p/w342';
const num = (n: number) => Math.round(n).toLocaleString('en-US');

export function AuroraFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { pal, tint } = useAu();
  const { bottom } = useSafeAreaInsets();
  const shows = r.top_shows.length ? r.top_shows : r.most_watched_show ? [r.most_watched_show] : [];
  const stat = (n: number, l: string) => (
    <View style={{ flex: 1 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.statN, { color: pal.ink }]}>{num(n)}</Text>
      <Text numberOfLines={1} style={[styles.statL, { color: pal.ink }]}>{l}</Text>
    </View>
  );
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: pal.accent } : { borderColor: pal.ink, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.btnText, { color: solid ? '#111' : pal.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.col, { bottom: bottom + X_DOTS_BOTTOM }]}>
      <Rise delay={150}>
        <Glass>
          <Text numberOfLines={1} style={[styles.k, { color: pal.ink }]}>GLIX END CREDITS</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.year, { color: pal.ink }]}>{String(r.year)}</Text>
          <View style={styles.row}>
            {shows.slice(0, 4).map((s) => s.poster_path
              ? <Image key={s.tmdb_id} source={{ uri: `${TMDB}${s.poster_path}` }} style={styles.pst} contentFit="cover" cachePolicy="memory-disk" />
              : <View key={s.tmdb_id} style={[styles.pst, { backgroundColor: tint }]} />)}
          </View>
          <View style={styles.stats}>{stat(r.hours_watched || 0, 'hours')}{stat(r.unique_shows ?? r.top_shows.length, 'shows')}{stat(r.movies_watched ?? 0, 'films')}</View>
          <Text testID="au-type" numberOfLines={1} style={[styles.ty, { color: pal.accentText }]}>{watcherType(r).title}</Text>
        </Glass>
      </Rise>
      <Rise delay={900} style={styles.buttons}>
        {btn(sharing ? 'Preparing…' : 'Share ↗', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  col: { position: 'absolute', left: 22, right: 22, gap: 14 },
  k: { fontSize: 11, fontWeight: '600', letterSpacing: 3, opacity: 0.7 },
  year: { fontSize: 64, fontWeight: '200', letterSpacing: -3, lineHeight: 70 },
  row: { flexDirection: 'row', gap: 6, marginVertical: 14 },
  pst: { flex: 1, height: 84, borderRadius: 10, overflow: 'hidden' },
  stats: { flexDirection: 'row', gap: 8 },
  statN: { fontSize: 22, fontWeight: '600', letterSpacing: -0.5 },
  statL: { fontSize: 11, opacity: 0.65 },
  ty: { marginTop: 14, fontSize: 18, fontWeight: '600' },
  buttons: { gap: 10 },
  btn: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { fontSize: 16, fontWeight: '700' },
});
