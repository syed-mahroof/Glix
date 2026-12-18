// Terrain's data cards: time (the year as one skyline), topShow, topShows.
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { monthFacts, monthText, showFact, showText } from '../../../lib/endCreditsFacts';
import { MONTH_Y, monthHeight, monthX, PEAK_XY, yScale } from '../../../lib/terrain/fields';
import type { YearReview } from '../../../store/watchStore';
import { usePosters } from '../shells/hold';
import { Marker, useSpot, type Spot } from './TerrainMarker';
import { monthHours } from './terrainScale';
import { BottomRise, Eyebrow, Legend, MONTH_NAMES, Pin, pinOpacity, Rise, s, Tile, Tiles, type Pal } from './terrainUi';

/** `live` is false while the screen is unfocused or backgrounded. */
export type DataCardProps = { r: YearReview; pal: Pal; reduce: boolean; live: boolean; top: number };

const LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
/** The time card's title block, in points below `top` and below the safe area. */
const HEAD = 170;
export const TIME_HEAD = 64 + HEAD;
export const axisText = { fontSize: 10, fontWeight: '700' } as const;
const TMDB = 'https://image.tmdb.org/t/p/w342';

export function TimeCard({ r, pal, reduce, top }: DataCardProps) {
  const { width: W, height: H } = useWindowDimensions();
  const mh = monthHours(r), hours = Math.round(r.hours_watched || 0);
  const max = mh ? Math.max(...mh) : 0, min = mh ? Math.min(...mh) : 0;
  const hi = mh ? [...mh.keys()].sort((a, b) => mh[b] - mh[a]).slice(0, 3) : [];
  const peak = mh ? mh.indexOf(max) : 0;
  const facts = monthFacts(r), k = yScale(W, H), tall = monthHeight(top + HEAD, W, k);
  const spots: Spot[] = mh && facts ? mh.map((h, i) => ({ x: monthX(i) * W, y: (MONTH_Y - (tall * h) / Math.max(1, max)) * k * W, title: facts[i].name, lines: [monthText(facts[i])] })) : [];
  const picked = useSpot(spots, 'x');
  return (
    <>
      <Rise reduce={reduce} style={[styles.top, { top }]}>
        <Eyebrow pal={pal} text="THE LANDSCAPE OF YOUR YEAR" />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.num, { color: pal.ink }]}>{hours}</Text>
        <Text numberOfLines={1} style={[s.title, { color: pal.ink, textShadowColor: pal.halo }]}>hours, climbed.</Text>
      </Rise>
      {mh ? (
        <>
          <Pin pal={pal} x={monthX(peak)} y={MONTH_Y - tall - 0.07} rank="↑" text={MONTH_NAMES[peak]} value={`${max} h`} opacity={picked < 0 ? 1 : 0} />
          <Rise reduce={reduce} delay={900} style={[styles.months, { top: (MONTH_Y * k + 0.019) * W, left: 0.02 * W }]}>
            {mh.map((h, i) => (
              <View key={i} style={{ width: 0.08 * W, alignItems: 'center' }}>
                <Text style={[styles.mHours, { color: (picked < 0 ? hi.includes(i) : picked === i) ? pal.accent : pal.ink }]}>{h}</Text>
                <Text style={[axisText, { color: (picked < 0 ? hi.includes(i) : picked === i) ? pal.accent : pal.sub }]}>{LETTERS[i]}</Text>
              </View>
            ))}
          </Rise>
          <BottomRise reduce={reduce} delay={1300} style={{ gap: 10 }}>
            <Legend pal={pal} text="Taller = more hours that month" />
            <Tiles>
              <Tile pal={pal} big={MONTH_NAMES[peak]} small={`busiest · ${max} h`} />
              <Tile pal={pal} big={MONTH_NAMES[mh.indexOf(min)]} small={`quietest · ${min} h`} />
              <Tile pal={pal} big={`${Math.round(mh.reduce((a, b) => a + b, 0) / 12)} h`} small="a typical month" />
            </Tiles>
          </BottomRise>
          <Marker pal={pal} reduce={reduce} spot={spots[picked]} headBottom={top + HEAD} />
        </>
      ) : null}
    </>
  );
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso?: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? ''); return m ? `${MONTH_SHORT[+m[2] - 1]} ${+m[3]}` : null; };

export function TopShowCard({ r, pal, reduce }: DataCardProps) {
  const { width: W, height: H } = useWindowDimensions();
  const show = r.watched_shows?.[0];
  const top = r.top_shows[0] ?? r.most_watched_show;
  const title = show?.title ?? top?.title ?? '';
  const hours = Math.round((show?.minutes_watched ?? 0) / 60);
  const seriesMin = (r.series_hours ?? r.hours_watched ?? 0) * 60;
  const pct = show && seriesMin > 0 ? Math.min(100, Math.round((show.minutes_watched / seriesMin) * 100)) : null;
  const a = day(show?.first_watched), b = day(show?.last_watched);
  // Short phones shrink the poster so it stays clear of the words below: 322 is their height with a two-line title.
  const { bottom } = useSafeAreaInsets();
  const posterTop = (0.84 * yScale(W, H) - 0.27) * W, posterH = Math.max(0, Math.min(0.53 * W, H - bottom - 322 - posterTop)), posterW = posterH * 0.66;
  return (
    <>
      {show?.poster_path ? (
        <Rise reduce={reduce} delay={300} style={[styles.abs, { left: (W - posterW) / 2, top: posterTop }]}>
          <Image source={{ uri: `${TMDB}${show.poster_path}` }} cachePolicy="memory-disk" contentFit="cover" style={{ width: posterW, height: posterH, borderRadius: 12 }} />
        </Rise>
      ) : null}
      <BottomRise reduce={reduce} delay={400}>
        <Eyebrow pal={pal} text="YOUR SUMMIT" />
        <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.big, { color: pal.ink, textShadowColor: pal.halo }]}>{title}</Text>
        <Tiles>
          <Tile pal={pal} big={`${hours} h`} small="watched" />
          <Tile pal={pal} big={String(show?.episodes_watched ?? top?.episodes_watched ?? 0)} small="episodes" />
          {pct != null ? <Tile pal={pal} big={`${pct}%`} small="of your show time" /> : null}
        </Tiles>
        {a && b ? <Legend pal={pal} style={{ marginTop: 10 }} text={`Watched ${a} → ${b}`} /> : null}
      </BottomRise>
    </>
  );
}

export function TopShowsCard({ r, pal, reduce, live, top }: DataCardProps) {
  const { width: W, height: H } = useWindowDimensions();
  const shows = (r.watched_shows ?? []).slice(0, PEAK_XY.length);
  const facts = shows.map((t) => showFact(r, t));
  usePosters(live, facts.map((f) => f.poster));
  const spots: Spot[] = facts.map((f, i) => ({ x: PEAK_XY[i][0] * W, y: PEAK_XY[i][1] * yScale(W, H) * W, title: f.title, lines: [showText(f), f.dates ?? ''], poster: f.poster }));
  const picked = useSpot(spots, 'xy');
  return (
    <>
      <Rise reduce={reduce} style={[styles.top, { top }]}>
        <Eyebrow pal={pal} text={shows.length === PEAK_XY.length ? 'YOUR FIVE PEAKS' : 'YOUR PEAKS'} />
        <Text numberOfLines={2} style={[s.title, { color: pal.ink, textShadowColor: pal.halo }]}>The ones you kept climbing.</Text>
      </Rise>
      {shows.map((t, i) => (
        <Rise key={t.tmdb_id} reduce={reduce} delay={500 + i * 150} pointerEvents="none" style={styles.fill}>
          <Pin pal={pal} x={PEAK_XY[i][0]} y={PEAK_XY[i][1]} rank={String(i + 1)} text={t.title} value={`${Math.round(t.minutes_watched / 60)} h`} opacity={pinOpacity(picked, i)} />
        </Rise>
      ))}
      <BottomRise reduce={reduce} delay={1400}>
        <Legend pal={pal} text="Bigger mountain = more hours" />
      </BottomRise>
      <Marker pal={pal} reduce={reduce} spot={spots[picked]} headBottom={top + 105} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 22, right: 22 },
  abs: { position: 'absolute' },
  fill: { ...StyleSheet.absoluteFillObject },
  num: { fontSize: 96, fontWeight: '800', letterSpacing: -6, lineHeight: 104 },
  big: { fontSize: 40, fontWeight: '800', letterSpacing: -2, marginBottom: 12, textShadowRadius: 12 },
  months: { position: 'absolute', flexDirection: 'row' },
  mHours: { fontSize: 11, fontWeight: '800', letterSpacing: -0.3 },
});
