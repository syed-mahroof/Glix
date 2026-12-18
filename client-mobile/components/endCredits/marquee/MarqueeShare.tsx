// Box Office's share picture: a cinema front at night. The lit sign, three posters in their frames, the letterboard
// with the programme, and the admit-one ticket (its top stripe is the personal tint).
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { Art, listHeight, Names, nameFit, Signature, T, useShare, useYear } from '../shareKit';
import { bulbPositions } from './bulbs';
import { bebas, Scene, useMq } from './marqueeUi';

const SIGN = { w: 316, h: 100 }, BULB = 8, ROW = 28;
const BARCODE = [2, 1, 3, 1, 2, 3, 1, 1, 2, 3, 1, 2, 1, 3];

export function MarqueeArt({ r }: { r: YearReview }) {
  const { pal, font } = useMq(), { tint } = useShare(), { items, totals } = useYear(r);
  const wall = [1, 0, 2].filter((i) => items[i]); // #1 hangs in the middle
  const type = watcherType(r).title.toUpperCase();
  const high = 322 - listHeight(items.length, ROW), k = high / 182; // the wall of posters
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg[1] }]}>
      <Scene />
      <Signature r={r} ink={pal.bar} style={{ top: 20 }} />
      <View style={[styles.sign, { backgroundColor: pal.signBg, borderColor: pal.signLine }]}>
        {bulbPositions(SIGN.w - 4, SIGN.h - 4, 10, 16).map((p, i) => <View key={i} style={[styles.bulb, { left: p.x - BULB / 2, top: p.y - BULB / 2, backgroundColor: pal.bulbOn, shadowColor: pal.bulbOn }]} />)}
        <T style={bebas(font, 14, { letterSpacing: 6, lineHeight: 16, color: pal.now })}>NOW SHOWING</T>
        <T style={bebas(font, 47, { letterSpacing: 2, lineHeight: 47, color: pal.year })}>{`MY ${r.year}`}</T>
      </View>
      <View style={[styles.wall, { height: high }]}>
        {wall.map((i) => (
          <View key={items[i].id} style={[styles.frame, { borderColor: pal.bar, shadowColor: pal.bulbOn }]}>
            <Art t={items[i]} w={(i ? 84 : 116) * k} res={i ? 'w500' : 'w780'} tile={{ bg: i ? pal.flapBg : tint, ink: i ? pal.flapInk : undefined, type: bebas(font, 12) }} />
          </View>
        ))}
      </View>
      <View style={[styles.board, { top: 170 + high, borderColor: pal.board }]}>
        <Names items={items.map((t) => ({ ...t, title: t.title.toUpperCase(), note: t.note.toUpperCase() }))} width={286} row={ROW} max={19} min={13} ratio={0.46}
          type={(n) => bebas(font, n, { letterSpacing: 0.8 })} ink="#f4f4f4" accent={pal.flapInk} sub={pal.flapInk} />
      </View>
      <View style={[styles.ticket, { backgroundColor: pal.ticket, borderTopColor: tint }]}>
        <View style={{ flex: 1 }}>
          <T testID="mq-ticket-label" style={bebas(font, 12, { letterSpacing: 3, color: pal.adm })}>{`ADMIT ONE · ${r.year}`}</T>
          <T style={bebas(font, nameFit(type, 190, 27, 14, 0.42).size, { lineHeight: 30, color: pal.ticketInk })}>{type}</T>
          <T testID="mq-ticket-label" style={bebas(font, 14, { letterSpacing: 0.6, color: pal.ticketInk })}>{totals.map((x) => x.join(' ')).join(' · ').toUpperCase()}</T>
        </View>
        <View style={[styles.stub, { borderColor: pal.stub }]}>{BARCODE.map((w, i) => <View key={i} style={{ width: w, marginRight: 2, backgroundColor: pal.ticketInk }} />)}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sign: { position: 'absolute', left: 22, top: 46, width: SIGN.w, height: SIGN.h, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  bulb: { position: 'absolute', width: BULB, height: BULB, borderRadius: BULB / 2, shadowOpacity: 0.9, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  wall: { position: 'absolute', left: 0, right: 0, top: 158, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 9 },
  frame: { borderWidth: 3, borderRadius: 3, shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  board: { position: 'absolute', left: 22, right: 22, borderWidth: 7, borderRadius: 5, backgroundColor: '#161616', paddingVertical: 4, paddingHorizontal: 8 },
  ticket: { position: 'absolute', left: 22, right: 22, top: 527, height: 86, borderTopWidth: 6, borderRadius: 8, flexDirection: 'row', alignItems: 'center', paddingLeft: 14 },
  stub: { flexDirection: 'row', height: 54, borderLeftWidth: 2, borderStyle: 'dashed', paddingHorizontal: 14 },
});
