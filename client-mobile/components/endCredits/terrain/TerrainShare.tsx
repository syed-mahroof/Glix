// Terrain's share picture: the year's posters stand as a mountain range in front of the finale's sunrise, #1 the summit.
import React, { useMemo } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { watcherType } from '../../../lib/endCredits';
import { LANDS } from '../../../lib/terrain/fields';
import { packLand } from '../../../lib/terrain/shader';
import type { YearReview } from '../../../store/watchStore';
import { SHARE_H, SHARE_W } from '../../EndCreditsShareImage';
import { Art, listHeight, Names, Signature, T, useShare, useYear } from '../shareKit';
import { TerrainCanvas } from './TerrainCanvas';
import { RANGE_COLORS } from './terrainLook';
import type { Pal } from './terrainUi';

const SIZE = { width: SHARE_W, height: SHARE_H };
const ROW = 33, TOP = 153; // the summit's top edge
/** [centre from the middle, width] of the posters by rank: the summit, its two shoulders, the two outer peaks. */
const PEAKS = [[0, 142], [-85, 98], [85, 98], [-138, 72], [138, 72]];
const SIDE = [undefined, 'left', 'right', 'left', 'right'] as const; // where a lower peak still shows
/** Rock faces for posters that are missing, per look. */
const FACE = [['#14507a', '#123f66', '#0f3157', '#0d2a4d'], ['#8a2436', '#74203a', '#5f1c3c', '#4f1938'], ['#4c7a70', '#3f6a62', '#8a5a3c', '#7a4c32']];

export function TerrainArt({ r, look, pal }: { r: YearReview; look: 0 | 1 | 2; pal: Pal }) {
  const { tint } = useShare(), { items, totals } = useYear(r);
  const cam = useSharedValue(0);
  const lands = useMemo(() => [packLand(LANDS.finale(r))], [r]);
  const panel = 548 - listHeight(items.length, ROW), k = (panel - 16 - TOP) / 213;
  const shadow = { textShadowColor: pal.halo, textShadowRadius: 10 };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: RANGE_COLORS[look][0] }]}>
      {/* Drawn at the picture's own size and full density: Android's capture misplaces a scaled view. */}
      <TerrainCanvas lands={lands} look={look} camera={cam} still density={PixelRatio.get()} size={SIZE} />
      <Signature r={r} ink={pal.ink} style={{ top: 20 }} />
      <T style={[styles.hours, shadow, { color: pal.ink }]}>{totals[0][0]}</T>
      <T style={[styles.climbed, shadow, { color: pal.ink }]}>{`${totals[0][1]}, climbed in ${r.year}.`}</T>
      {items.map((t, i) => (
        <View key={t.id} style={[styles.peak, { left: SHARE_W / 2 + (PEAKS[i][0] - PEAKS[i][1] / 2) * k, top: panel - 16 - PEAKS[i][1] * 1.5 * k, zIndex: 5 - i }]}>
          <Art t={t} w={PEAKS[i][1] * k} res={i ? 'w500' : 'w780'} tile={{ bg: i ? FACE[look][i - 1] : tint, side: SIDE[i] }} style={[styles.poster, i ? { borderColor: pal.border } : { borderColor: tint, borderWidth: 2 }]} />
        </View>
      ))}
      <View style={[styles.panel, { top: panel, backgroundColor: pal.glass, borderColor: pal.border }]}>
        <Names items={items} width={300} row={ROW} max={15} min={12} ratio={0.54} type={(n) => ({ fontSize: n, fontWeight: '800', letterSpacing: -0.2 })} ink={pal.ink} accent={pal.accent} sub={pal.sub} />
        <View style={[styles.foot, { borderColor: pal.border }]}>
          <T style={[styles.type, { color: pal.accent }]}>{watcherType(r).title}</T>
          <T style={[styles.totals, { color: pal.ink }]}>{totals.slice(1).map((x) => x.join(' ')).join(', ')}</T>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hours: { position: 'absolute', left: 18, top: 42, fontSize: 68, lineHeight: 74, fontWeight: '800', letterSpacing: -4 },
  climbed: { position: 'absolute', left: 21, top: 114, fontSize: 16, fontWeight: '700' },
  peak: { position: 'absolute', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  poster: { borderRadius: 8, borderWidth: 1 },
  panel: { position: 'absolute', left: 14, right: 14, borderRadius: 18, borderWidth: 1, paddingHorizontal: 15, paddingTop: 6 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, height: 44, marginTop: 4, borderTopWidth: 1 },
  type: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 },
  totals: { fontSize: 12, fontWeight: '700' },
});
