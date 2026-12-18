// Late Night's share picture: the #1 show on an old TV, the hours on air, and the programme guide with a poster per row.
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { Art, listHeight, Names, nameFit, Signature, T, useShare, useYear } from '../shareKit';
import { useCh, vt } from './channelUi';

const TV = 320, ROW = 42;

export function ChannelArt({ r }: { r: YearReview }) {
  const { pal, font } = useCh(), { tint } = useShare(), { items, totals } = useYear(r);
  const lead = items[0], type = `YOU ARE ${watcherType(r).title.toUpperCase()}`;
  const list = listHeight(items.length, ROW), tv = 396 - list; // the screen takes the rows that are not there
  const big = nameFit(totals[0][0], 188, 92, 40, 0.41).size;
  const hero = (color: string, dx: number) => <T style={[vt(font, big, { lineHeight: 76, color }), dx ? { position: 'absolute', left: dx, top: 0 } : null]}>{totals[0][0]}</T>;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.bg }]}>
      <Signature r={r} ink={pal.bar} style={{ top: 18 }} type={vt(font, 20, { letterSpacing: 2 })} />
      <View style={[styles.tv, { height: tv + 6, borderColor: pal.gdHd === '#0000ff' ? pal.bar : pal.gdHd }]}>
        {lead ? <Art t={lead} path={lead.backdrop ?? lead.poster} w={TV} h={tv} res="w780" tile={{ bg: tint, ink: tint }} /> : null}
        <View style={StyleSheet.absoluteFill}>{Array.from({ length: Math.ceil(tv / 4) }, (_, i) => <View key={i} style={styles.scan} />)}</View>
        <LinearGradient colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} locations={[0, 0.4, 0.82]} style={StyleSheet.absoluteFill} />
        <T style={[vt(font, 26, { color: pal.osd }), styles.ch]}>CH 1</T>
        {lead ? (
          <View style={styles.now}>
            <T lines={2} style={vt(font, nameFit(lead.title.toUpperCase(), 290, 30, 23, 0.41).size, { lineHeight: 24, color: '#fff' })}>{lead.title.toUpperCase()}</T>
          </View>
        ) : null}
      </View>
      <View style={[styles.air, { top: 64 + tv }]}>
        <View>{hero('rgba(255,0,90,0.75)', 3)}{hero('rgba(0,170,255,0.75)', -3)}{hero(pal.hero, 0)}</View>
        <View>
          <T style={vt(font, 22, { lineHeight: 22, color: pal.label })}>{`${totals[0][1].toUpperCase()} ON AIR`}</T>
          {totals.slice(1).map((x) => <T key={x[1]} style={vt(font, 20, { lineHeight: 20, color: pal.meta })}>{x.join(' ').toUpperCase()}</T>)}
        </View>
      </View>
      <View style={[styles.guide, { top: 150 + tv, borderColor: pal.gdLine, backgroundColor: pal.gdRow }]}>
        <View style={[styles.bar, { backgroundColor: pal.gdHd }]}><T style={vt(font, 20, { lineHeight: 22, color: pal.gdHdInk })}>{`THE LINE-UP, ${r.year}`}</T></View>
        <View style={{ paddingHorizontal: 8 }}>
          <Names items={items} width={300} row={ROW} max={20} min={17} note={2.3} ratio={0.4} type={(n) => vt(font, n)} ink={pal.gdS} accent={pal.gdTInk} sub={pal.gdSub} line={pal.gdT}
            thumb={(t) => <Art t={t} w={26} tile={{ bg: pal.gdHd, ink: pal.gdHd }} />} />
        </View>
      </View>
      <T style={[vt(font, nameFit(type, 320, 25, 16, 0.41).size, { color: pal.bye }), styles.bye]}>{type}</T>
      <View style={[styles.tint, { backgroundColor: tint }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tv: { position: 'absolute', left: 17, top: 46, width: TV + 6, borderWidth: 3, borderRadius: 14, overflow: 'hidden' },
  scan: { height: 1, marginBottom: 3, backgroundColor: 'rgba(0,0,0,0.28)' },
  ch: { position: 'absolute', right: 12, top: 4 },
  now: { position: 'absolute', left: 12, right: 12, bottom: 9 },
  air: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 14 },
  guide: { position: 'absolute', left: 17, right: 17, borderWidth: 2 },
  bar: { paddingHorizontal: 8, height: 23 },
  bye: { position: 'absolute', left: 20, right: 20, top: 582, textAlign: 'center' },
  tint: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 8 },
});
