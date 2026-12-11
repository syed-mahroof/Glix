// Box Office finale: the admit-one ticket (top stripe = personal tint), then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { primeTime, watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { bebas, Body, Scene, useMq } from './marqueeUi';

const BARCODE = [2, 1, 3, 1, 2, 3, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2];

export function MarqueeFinale({ r, tint, onBreakdown, onShare, sharing }: { r: YearReview; tint: string; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { pal, font } = useMq();
  const { bottom } = useSafeAreaInsets();
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const cells = [
    [String(Math.round(r.hours_watched || 0)), 'HOURS'], [String(r.movies_watched ?? 0), 'FILMS'],
    [primeTime(r.hour_counts) ?? '—', 'SHOWTIME'], [(lead?.title ?? '—').toUpperCase(), '#1 SHOW'],
  ];
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: pal.bar } : { borderColor: pal.bar, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[bebas(font, 20, { letterSpacing: 1 }), { color: solid ? '#111' : pal.bar }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Scene />
      <Body>
        <View style={styles.ticket}>
          <View style={[styles.main, { backgroundColor: pal.ticket, borderTopColor: tint }]}>
            <Text testID="mq-ticket-label" numberOfLines={1} style={[bebas(font, 13, { letterSpacing: 4, color: pal.adm })]}>{`ADMIT ONE · ${r.year}`}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[bebas(font, 38, { lineHeight: 38, color: pal.ticketInk }), styles.title]}>{watcherType(r).title.toUpperCase()}</Text>
            <View style={styles.grid}>
              {cells.map(([big, small], i) => (
                <View key={small} style={i === 3 ? styles.wide : styles.cell}>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[bebas(font, 24, { lineHeight: 26, color: pal.ticketInk })]}>{big}</Text>
                  <Text testID="mq-ticket-label" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.small, { color: pal.small }]}>{small}</Text>
                </View>
              ))}
            </View>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.bc}>
              {BARCODE.map((w, i) => <View key={i} style={{ width: w, marginRight: 2, backgroundColor: pal.ticketInk }} />)}
            </View>
          </View>
          <View style={[styles.stub, { backgroundColor: pal.ticket, borderLeftColor: pal.stub }]}>
            <Text numberOfLines={1} style={[bebas(font, 22, { letterSpacing: 3, color: pal.ticketInk }), styles.vert]}>ROW Y · SEAT 1</Text>
          </View>
        </View>
      </Body>
      <View style={[styles.buttons, { bottom: bottom + 24 }]}>
        {btn(sharing ? 'Preparing…' : 'Share', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  ticket: { flexDirection: 'row', transform: [{ rotate: '-3deg' }], marginBottom: 90 },
  main: { flex: 1, borderTopWidth: 7, borderTopLeftRadius: 12, borderBottomLeftRadius: 12, padding: 14, paddingTop: 12 },
  title: { marginTop: 4, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, columnGap: 10 },
  cell: { width: '29%' },
  wide: { width: '100%' },
  small: { fontSize: 10.5, fontWeight: '600', letterSpacing: 1 },
  bc: { flexDirection: 'row', height: 36, marginTop: 12 },
  stub: { width: 54, borderLeftWidth: 2, borderStyle: 'dashed', borderTopRightRadius: 12, borderBottomRightRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  vert: { width: 200, maxWidth: 200, textAlign: 'center', transform: [{ rotate: '-90deg' }] },
  buttons: { position: 'absolute', left: 18, right: 18, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
