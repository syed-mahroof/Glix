// Roll Credits finale: the iris-out end frame (its glow is the personal tint), "The End", the poster
// billing block and the Share / Full breakdown buttons. The billing and buttons are one bottom-anchored
// column (safe area + dot gutter), so a long billing grows upward and never meets the Share button.
import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { daysAndHours } from '../../../lib/endCredits';
import { overlayAlphaForWhite } from '../../../lib/endCreditsTint';
import type { YearReview } from '../../../store/watchStore';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { Backdrop, serif, Slow, useRc } from './rollUi';

/** The end-frame glow: stacked ellipses in the tint, a dark doorway, and an overlay that keeps light type at 4.5:1. */
export function Glow({ tint }: { tint: string }) {
  const { width: W, height: H } = useWindowDimensions();
  const ell = (k: number, o: number) => <View style={{ position: 'absolute', alignSelf: 'center', top: H * 0.38 - H * 0.3 * k, width: W * 1.5 * k, height: H * 0.6 * k, borderRadius: W, backgroundColor: tint, opacity: o }} />;
  return (
    <View testID="rc-glow" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: 'transparent' }]}>
      {ell(1, 0.22)}{ell(0.7, 0.3)}{ell(0.4, 0.4)}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${overlayAlphaForWhite(tint)})` }]} />
      <View style={[styles.door, { top: H * 0.44 }]} />
    </View>
  );
}

export function RollFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const rc = useRc();
  const { top, bottom } = useSafeAreaInsets();
  const [lead, second, ...rest] = r.top_shows.length ? r.top_shows : r.most_watched_show ? [r.most_watched_show] : [];
  const cast = rest.slice(0, 3).map((s) => s.title).join(' · ');
  const h = Math.round(r.hours_watched || 0);
  const i = (t: string) => <Text style={styles.i}>{` ${t} `}</Text>;
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: '#efe7d6' } : { borderColor: rc.pal.ink, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.btnText, { color: solid ? '#111' : rc.pal.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Backdrop />
      <Glow tint={rc.tint} />
      <View pointerEvents="none" style={[styles.end, { top: top + 96 }]}>
        <Slow delay={500}><Text numberOfLines={1} adjustsFontSizeToFit style={serif(rc, 84, true, { textAlign: 'center', color: rc.pal.lead })}>The End</Text></Slow>
        <Slow delay={800}><Text numberOfLines={1} style={[styles.of, { color: rc.pal.ink }]}>{`OF ${r.year}`}</Text></Slow>
      </View>
      <View style={[styles.bottom, { bottom: bottom + X_DOTS_BOTTOM }]}>
        <Slow delay={1000}>
          <Text testID="rc-billing" numberOfLines={4} style={[styles.l1, { color: rc.pal.ink }]}>
            {i('GLIX PICTURES PRESENTS')}{lead ? lead.title.toUpperCase() : ''}
            {second ? <>{i('AND')}{second.title.toUpperCase()}</> : null}
            {cast ? <>{i('WITH')}{cast.toUpperCase()}</> : null}
            {i('RUNNING TIME')}{`${h} ${h === 1 ? 'HOUR' : 'HOURS'}`}{i('DIRECTED BY')}YOU
          </Text>
          <Text testID="rc-billing-2" style={[styles.l2, { color: rc.pal.ink }]}>{`THAT'S ${daysAndHours(h).toUpperCase()} · NO SPOILERS WERE HARMED · GLIX.APP`}</Text>
        </Slow>
        <Slow delay={1200} style={styles.buttons}>
          {btn(sharing ? 'Preparing…' : 'Share the poster ↗', onShare, true, `Share your ${r.year} End Credits`, sharing)}
          {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
        </Slow>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  door: { position: 'absolute', alignSelf: 'center', width: 120, height: 190, borderTopLeftRadius: 60, borderTopRightRadius: 60, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, backgroundColor: '#160a04' },
  end: { position: 'absolute', left: 22, right: 22 },
  of: { textAlign: 'center', fontSize: 12, fontWeight: '600', letterSpacing: 5, marginTop: 6, opacity: 0.9 },
  bottom: { position: 'absolute', left: 22, right: 22, gap: 18 },
  l1: { textAlign: 'center', fontSize: 13, letterSpacing: 1, lineHeight: 18 },
  i: { fontSize: 10, letterSpacing: 1, opacity: 0.85 },
  l2: { textAlign: 'center', fontSize: 10, letterSpacing: 1.5, opacity: 0.8, marginTop: 6 },
  buttons: { gap: 10 },
  btn: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { fontSize: 16, fontWeight: '700' },
});
