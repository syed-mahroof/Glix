// Programme guide (mockup .gd): the #1 show is the hot row, its fill is the personal tint under a black scrim so white text stays readable.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { primeTime, plural } from '../../../lib/endCredits';
import { filmFact, hm, showFact, showText } from '../../../lib/endCreditsFacts';
import { overlayAlphaForWhite } from '../../../lib/endCreditsTint';
import type { TopShow, YearReview } from '../../../store/watchStore';
import { usePosters } from '../shells/hold';
import { Body, Fade, InfoBanner, Scene, useCh, useInfo, vt, type Info } from './channelUi';

const hourName = (h: number) => `${((h % 12) || 12)} ${h < 12 ? 'AM' : 'PM'}`;

export interface GuideRow { time: string; title: string; sub: string; hot?: boolean; id?: number; info?: Info | null }

/** Movie night's hold: the totals and the longest single viewing (null when no film has a known length). */
function movieNight(r: YearReview): Info | null {
  const long = (r.watched_movies ?? r.top_movies ?? []).map(filmFact).reduce<ReturnType<typeof filmFact> | null>((a, f) => (f.minutes > (a?.minutes ?? 0) ? f : a), null);
  const lines = [[plural(r.movies_watched ?? 0, 'film'), Math.round(r.movie_hours ?? 0) > 0 && plural(Math.round(r.movie_hours ?? 0), 'hour')].filter(Boolean).join(' · '), long && `Longest: ${long.title}, ${hm(long.minutes)}`].filter(Boolean) as string[];
  return { title: 'Movie night', lines, poster: long?.poster };
}

/** Up to 3 shows before the #1 show, 3 after (then films), times counted around the peak hour. No hour data: no times at all (never invented). */
export function guideRows(r: YearReview): GuideRow[] {
  const mins = new Map((r.watched_shows ?? []).map((s) => [s.tmdb_id, s.minutes_watched]));
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const others = r.top_shows.filter((s) => s.tmdb_id !== lead?.tmdb_id);
  const sub = (s: { tmdb_id: number; episodes_watched: number }) => (mins.get(s.tmdb_id) != null ? `${Math.round(mins.get(s.tmdb_id)! / 60)} h this year` : `${s.episodes_watched} eps this year`);
  const showInfo = (t: TopShow): Info | null => {
    const f = showFact(r, t), lines = [showText(f), f.dates].filter(Boolean) as string[];
    return lines.length ? { title: f.title, lines, poster: f.poster } : null;
  };
  const before = others.slice(0, 3).reverse();
  const after: { title: string; sub: string; id?: number; info?: Info | null }[] = others.slice(3, 6).map((s) => ({ title: s.title, sub: sub(s), id: s.tmdb_id, info: showInfo(s) }));
  if ((r.movies_watched ?? 0) > 0 && after.length < 3) after.push({ title: 'Movie night', sub: `${r.movies_watched} films total`, info: movieNight(r) });
  if (after.length < 3) after.push({ title: 'Off air', sub: '(finally asleep)' });
  const known = !!r.hour_counts?.some((n) => n > 0);
  const peak = known ? r.hour_counts!.indexOf(Math.max(...r.hour_counts!)) : 0;
  const at = (j: number) => (known ? hourName((peak + j + 24) % 24) : '');
  const hot: GuideRow[] = lead
    ? [{ time: at(0), title: `★ ${lead.title}`, sub: mins.get(lead.tmdb_id) != null ? `${lead.episodes_watched} eps · ${Math.round(mins.get(lead.tmdb_id)! / 60)} h` : `${lead.episodes_watched} eps`, hot: true, id: lead.tmdb_id, info: showInfo(lead) }]
    : [];
  return [
    ...before.map((s, i) => ({ time: at(i - before.length), title: s.title, sub: sub(s), id: s.tmdb_id, info: showInfo(s) })),
    ...hot,
    ...after.map((s, i) => ({ time: at(i + 1), ...s })),
  ];
}

export function Guide({ r, tint, ch }: { r: YearReview; tint: string; ch: number }) {
  const { pal, font, active } = useCh();
  const prime = primeTime(r.hour_counts);
  const alpha = overlayAlphaForWhite(tint);
  const rows = guideRows(r);
  const { refs, picked, info, up } = useInfo(rows.map((x) => x.info ?? null));
  usePosters(active, rows.map((x) => x.info?.poster));
  return (
    <>
    <Scene ch={ch}>
      <Body>
        <View style={[styles.gd, { backgroundColor: pal.gdBg, borderColor: pal.gdLine }]}>
          <View style={[styles.hd, { backgroundColor: pal.gdHd }]}>
            <Text numberOfLines={1} style={vt(font, 18, { color: pal.gdHdInk })}>TONIGHT</Text>
            {prime ? <Text numberOfLines={1} style={vt(font, 18, { color: pal.gdHdInk })}>{`PRIME TIME ${prime.toUpperCase()}`}</Text> : null}
          </View>
          {rows.map((row, i) => (
            <View key={row.id ?? row.title} ref={refs[i]} collapsable={false} testID={`ch-row-${i}`} style={[styles.r, { borderBottomColor: pal.gdRow }]}>
              {row.time ? <View style={[styles.t, { backgroundColor: pal.gdT }]}><Fade on={picked === i} style={[StyleSheet.absoluteFill, { backgroundColor: pal.osd }]} /><Text numberOfLines={1} style={vt(font, 22, { color: picked === i ? '#000' : pal.gdTInk })}>{row.time}</Text></View> : null}
              <View style={[styles.s, row.hot && { backgroundColor: tint }]}>
                {row.hot ? <View testID="ch-hot-scrim" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${alpha})` }]} /> : null}
                <Text testID="ch-guide-title" numberOfLines={1} style={vt(font, 21, { color: row.hot ? '#fff' : pal.gdS })}>{row.title}</Text>
                <Text testID="ch-guide-sub" numberOfLines={1} style={vt(font, 17, { color: row.hot ? '#fff' : pal.gdSub })}>{row.sub}</Text>
              </View>
              <Fade on={picked === i} style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: pal.osd }]} />
            </View>
          ))}
        </View>
      </Body>
    </Scene>
    <InfoBanner info={info} up={up} />
    </>
  );
}

const styles = StyleSheet.create({
  gd: { borderWidth: 2, overflow: 'hidden' },
  hd: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 4, gap: 10 },
  r: { flexDirection: 'row', borderBottomWidth: 2, height: 50 },
  t: { width: 76, alignItems: 'center', justifyContent: 'center' },
  s: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 4, justifyContent: 'center' },
});
