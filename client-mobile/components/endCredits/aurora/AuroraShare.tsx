// Aurora's share picture: the posters fanned out in the light, #1 in front, over one pane of glass with the names.
// The glass is a plain fill (no BlurView): Android's capture does not draw a blur.
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { Art, listHeight, Names, Signature, T, useShare, useYear } from '../shareKit';
import { Light, useAu } from './auroraUi';

const ROW = 30, TOP = 130;
/** [centre from the middle, drop, width, degrees] by rank. */
const FAN = [[0, 0, 140, 0], [-70, 24, 116, -9], [70, 24, 116, 9], [-123, 58, 98, -17], [123, 58, 98, 17]];
const SIDE = [undefined, 'left', 'right', 'left', 'right'] as const; // where a lower card still shows

export function AuroraArt({ r }: { r: YearReview }) {
  const { pal, look } = useAu(), { tint } = useShare(), { items, totals } = useYear(r);
  const pane = 510 - listHeight(items.length, ROW), k = (pane - TOP) / 230;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg }]}>
      <View style={[StyleSheet.absoluteFill, look === 2 && { opacity: 0.7 }]}>
        <Light color={pal.lights[0]} size={440} style={{ right: -170, top: 150 }} />
        <Light color={pal.lights[1]} size={420} style={{ left: -170, top: 250 }} />
        <Light color={pal.lights[2]} size={380} style={{ right: -120, bottom: -130 }} />
        <Light color={tint} size={420} style={{ left: -30, top: -20 }} />
      </View>
      <Signature r={r} ink={pal.ink} style={{ top: 20 }} />
      <T style={[styles.year, { color: pal.ink }]}>{String(r.year)}</T>
      {items.map((t, i) => {
        const [x, y, w, deg] = FAN[i];
        return (
          <View key={t.id} style={[styles.card, { left: 180 + (x - w / 2) * k, top: TOP + y * k, zIndex: 5 - i, transform: [{ rotate: `${deg}deg` }] }]}>
            <Art t={t} w={w * k} res={i ? 'w500' : 'w780'} tile={{ bg: i ? pal.lights[(i - 1) % 3] : tint, side: SIDE[i] }} style={[styles.poster, { borderColor: pal.edge }]} />
          </View>
        );
      })}
      <View style={[styles.glass, { top: pane, borderColor: pal.edge }]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg, opacity: 0.42 }]} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.glass }]} />
        <T testID="au-type" style={[styles.type, { color: pal.accentText }]}>{watcherType(r).title}</T>
        <Names items={items} width={296} row={ROW} max={15} min={11.5} ratio={0.53} type={(n) => ({ fontSize: n, fontWeight: '600', letterSpacing: -0.1 })} ink={pal.ink} accent={pal.accentText} sub={pal.ink} />
        <View style={[styles.stats, { borderColor: pal.edge }]}>
          {totals.map(([n, w]) => (
            <View key={w} style={styles.stat}>
              <T style={[styles.statN, { color: pal.ink }]}>{n}</T>
              <T style={[styles.statL, { color: pal.ink }]}>{w}</T>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  year: { position: 'absolute', left: 0, right: 0, top: 30, textAlign: 'center', fontSize: 128, lineHeight: 140, fontWeight: '200', letterSpacing: -8 },
  card: { position: 'absolute', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 10 } },
  poster: { borderRadius: 12, borderWidth: 1 },
  glass: { position: 'absolute', left: 16, right: 16, borderRadius: 26, borderWidth: 1, overflow: 'hidden', paddingHorizontal: 15, paddingTop: 12 },
  type: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3, marginBottom: 4 },
  stats: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, marginTop: 6, paddingTop: 8, paddingBottom: 12 },
  stat: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  statN: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  statL: { fontSize: 12, fontWeight: '500' },
});
