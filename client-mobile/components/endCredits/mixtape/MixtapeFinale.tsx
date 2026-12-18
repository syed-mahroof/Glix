// Mixtape finale: the wrap-up card with four colour tiles, then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { primeTime, watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { Blobs, display, Fade, Ln, Pop, TILES, useMx } from './mixtapeUi';

const CARD = ['#fff', '#151515', '#111'] as const;
const SOLID = ['#E4FA1A', '#FF5A1F', '#E4FA1A'] as const;

export function MixtapeFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { look, font, block } = useMx();
  const { top, bottom } = useSafeAreaInsets();
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const w = watcherType(r);
  const ink2 = look === 0 ? '#111' : look === 1 ? '#F3EBDD' : '#fff';
  const tiles = [
    { big: String(Math.round(r.hours_watched || 0)), small: 'hours watched' },
    { big: '#1', small: lead?.title ?? 'No top show' },
    { big: primeTime(r.hour_counts) ?? '—', small: 'prime time' },
    { big: w.title.replace(/^The /, '').split(' ')[0], small: w.title },
  ];
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: SOLID[look] } : { borderColor: block.ink, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[display(font, 17, { letterSpacing: -0.3 }), { color: solid ? '#111' : block.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: block.bg }]} />
      <Blobs />
      <View pointerEvents="none" style={[styles.card, { top: top + 72, backgroundColor: CARD[look] }, look === 2 && styles.neon]}>
        <Ln text="That's a wrap" size={30} color={ink2} delay={150} /><Ln text={`on ${r.year}.`} size={30} color={ink2} delay={270} />
        <View style={styles.tiles}>
          {tiles.map((t, i) => (
            <Pop key={t.small} delay={600 + i * 120} style={[styles.tile, { backgroundColor: TILES[look][i].bg }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[display(font, 30), { color: TILES[look][i].ink }]}>{t.big}</Text>
              <Text numberOfLines={1} style={[styles.tileSmall, { color: TILES[look][i].ink }]}>{t.small}</Text>
            </Pop>
          ))}
        </View>
      </View>
      <Fade delay={1000} style={[styles.buttons, { bottom: bottom + 40 }]}>
        {btn(sharing ? 'Preparing…' : 'Share', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </Fade>
    </>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 20, right: 20, borderRadius: 24, padding: 18 },
  neon: { borderWidth: 2, borderColor: '#00E5FF' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  tile: { width: '48%', flexGrow: 1, borderRadius: 16, padding: 12, minHeight: 86, justifyContent: 'center' },
  tileSmall: { fontSize: 11, fontWeight: '600' },
  buttons: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
