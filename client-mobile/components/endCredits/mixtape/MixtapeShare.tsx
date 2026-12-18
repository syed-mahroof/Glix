// Mixtape's share picture: a record sleeve. One big cover, four small ones, then the track list and three colour tiles.
// A free place in the sleeve is a flat colour block, so one show still makes a full cover.
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { Art, listHeight, Names, nameFit, Signature, T, useShare, useYear } from '../shareKit';
import { blockFor, display, TILES, useMx } from './mixtapeUi';

const W = 318, GAP = 8, ROW = 30;

export function MixtapeArt({ r }: { r: YearReview }) {
  const { look, font } = useMx(), { tint } = useShare(), { items, totals } = useYear(r);
  const b = blockFor(look, 'intro'), tiles = TILES[look];
  const cover = (i: number, w: number, h: number) => {
    const c = tiles[(i + 2) % 3], t = items[i];
    const edge = i > 0 && !t?.poster && c.bg === b.bg && { borderWidth: 2, borderColor: b.ink }; // a tile in the page's own colour
    return t ? <Art key={i} t={t} w={w} h={h} res={i ? 'w500' : 'w780'} tile={{ bg: i ? c.bg : tint, ink: i ? c.ink : undefined, type: font ? { fontFamily: font, fontWeight: 'normal' } : undefined }} style={edge} />
      : <View key={i} style={[{ width: w, height: h, backgroundColor: c.bg }, edge]} />;
  };
  const [hours, ...rest] = totals;
  const counts = [hours, ...(rest.length ? [[rest[0][0], [rest[0][1], ...rest.slice(1).map((x) => x.join(' '))].join(', ')]] : [])];
  const high = 381 - listHeight(items.length, ROW), big = high / 1.5, side = (W - big - 2 * GAP) / 2; // five titles: 231, 154, 74
  const small = (high - GAP) / 2, type = watcherType(r).title;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: b.bg }]}>
      <Signature r={r} ink={b.ink} style={{ top: 20 }} />
      <View style={styles.head}>
        <T style={[display(font, 41), { color: b.ink, lineHeight: 43 }]}>That's a wrap</T>
        <T style={[display(font, 41), { color: b.hot, lineHeight: 43 }]}>{`on ${r.year}.`}</T>
      </View>
      <View style={styles.sleeve}>
        {cover(0, big, high)}
        <View style={{ gap: GAP }}>{cover(1, side, small)}{cover(3, side, small)}</View>
        <View style={{ gap: GAP }}>{cover(2, side, small)}{cover(4, side, small)}</View>
      </View>
      <View style={[styles.tracks, { top: 153 + high }]}>
        <Names items={items} width={W} row={ROW} max={14.5} min={11.5} ratio={0.6} type={(n) => display(font, n, { letterSpacing: -0.3 })} ink={b.ink} accent={b.hot} sub={b.ink} />
      </View>
      <View style={styles.tiles}>
        {counts.map(([n, w], i) => (
          <View key={w} style={[styles.tile, { backgroundColor: tiles[i].bg }, tiles[i].bg === b.bg && { borderWidth: 2, borderColor: b.ink }]}>
            <T style={[display(font, nameFit(n, 70, 23, 12, 0.66).size), { color: tiles[i].ink, lineHeight: 27 }]}>{n}</T>
            <T style={[styles.small, { color: tiles[i].ink }]}>{w}</T>
          </View>
        ))}
        <View style={[styles.tile, { flex: 1, backgroundColor: tiles[2].bg }]}>
          <T lines={2} style={[display(font, 12.5), { color: tiles[2].ink, lineHeight: 16 }]}>{type}</T>
        </View>
      </View>
      <View style={[styles.tint, { backgroundColor: tint }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { position: 'absolute', left: 20, top: 46 },
  sleeve: { position: 'absolute', left: 21, top: 144, flexDirection: 'row', gap: GAP },
  tracks: { position: 'absolute', left: 21 },
  tiles: { position: 'absolute', left: 21, right: 21, top: 546, flexDirection: 'row', gap: GAP },
  tile: { height: 56, minWidth: 82, paddingHorizontal: 9, justifyContent: 'center' },
  small: { fontSize: 11, fontWeight: '700' },
  tint: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 12 },
});
