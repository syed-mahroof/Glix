// Roll Credits' share picture: a film one-sheet. The #1 poster fills the top and fades into black, then "The End",
// a strip of film with the next posters, and the cast with the hours each one ran.
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { watcherType } from '../../../lib/endCredits';
import { withAlpha } from '../../../lib/theme';
import type { YearReview } from '../../../store/watchStore';
import { SHARE_W } from '../../EndCreditsShareImage';
import { Art, nameFit, Signature, T, useShare, useYear } from '../shareKit';
import { serif, useRc } from './rollUi';

const Holes = () => <View style={styles.holes}>{Array.from({ length: 24 }, (_, i) => <View key={i} style={styles.hole} />)}</View>;

export function RollArt({ r }: { r: YearReview }) {
  const rc = useRc(), { tint } = useShare(), { items, totals } = useYear(r);
  const [lead, ...rest] = items, { pal } = rc;
  const high = rest.length ? 480 - rest.length * 20 : 540; // the poster takes the room of credits that are not there
  const big = lead ? nameFit(lead.title, 320, 27, 19, 0.44) : null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg }]}>
      {lead?.poster ? <Art t={lead} w={SHARE_W} h={high} res="w780" tile={{ bg: tint, ink: tint }} /> : <View style={{ height: high, backgroundColor: tint }} />}
      <LinearGradient colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0)', withAlpha(tint, 0.3), pal.bg]} locations={[0, 0.2, 0.42, 0.84]} style={[styles.fade, { height: high + 1 }]} />
      <Signature r={r} ink="#fff" style={{ top: 20 }} />
      <View style={styles.col}>
        <T style={[serif(rc, 88, true, { color: pal.lead, textAlign: 'center' }), styles.end]}>The End</T>
        <T style={[styles.of, { color: pal.ink }]}>{`OF ${r.year}`}</T>
        {rest.length ? (
          <View style={styles.film}>
            <Holes />
            <View style={styles.frames}>{rest.map((t) => <Art key={t.id} t={t} w={56} tile={{ bg: '#3a3329', ink: '#efe7d6' }} />)}</View>
            <Holes />
          </View>
        ) : null}
        {lead && big ? <T style={[styles.star, { color: pal.ink }]}>STARRING</T> : null}
        {lead && big ? <T testID="share-name" lines={big.lines} style={serif(rc, big.size, false, { lineHeight: big.size * 1.1, color: pal.lead, textAlign: 'center' })}>{lead.title}</T> : null}
        <View style={styles.cast}>
          {rest.map((t) => {
            const f = nameFit(t.title, 220, 17, 13.5, 0.44);
            return (
              <View key={t.id} style={styles.credit}>
                <T style={[styles.role, { color: pal.ink }]}>{t.note}</T>
                <T testID="share-name" style={[serif(rc, f.size, false, { color: pal.ink }), { flex: 1 }]}>{t.title}</T>
              </View>
            );
          })}
        </View>
        <T testID="rc-billing" style={[styles.bill, { color: pal.ink }]}>{totals.map((x) => x.join(' ')).join(' · ').toUpperCase()}</T>
        <T style={[styles.bill, { color: pal.lead }]}>{`DIRECTED BY YOU, ${watcherType(r).title.toUpperCase()}`}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, top: 0 },
  col: { position: 'absolute', left: 0, right: 0, bottom: 22, paddingHorizontal: 20 },
  end: { lineHeight: 96, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 18 },
  of: { textAlign: 'center', fontSize: 11, fontWeight: '700', letterSpacing: 5, marginTop: -4, marginBottom: 12 },
  film: { marginHorizontal: -20, backgroundColor: '#15120e', paddingVertical: 4, marginBottom: 10 },
  frames: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 4 },
  holes: { flexDirection: 'row', justifyContent: 'space-evenly' },
  hole: { width: 7, height: 5, borderRadius: 1.5, backgroundColor: '#d8cfba' },
  star: { textAlign: 'center', fontSize: 10, fontWeight: '700', letterSpacing: 3, opacity: 0.85, marginBottom: 1 },
  cast: { marginTop: 3, marginBottom: 9 },
  credit: { flexDirection: 'row', alignItems: 'center', height: 20 },
  role: { width: 84, marginRight: 12, textAlign: 'right', fontSize: 11.5, fontWeight: '600', opacity: 0.85 },
  bill: { textAlign: 'center', fontSize: 10, fontWeight: '700', letterSpacing: 1.4, lineHeight: 15 },
});
