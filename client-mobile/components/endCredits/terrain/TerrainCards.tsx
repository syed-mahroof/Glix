// Terrain cards: the numbers as text on the landmarks. Data-heavy cards live in TerrainDataCards.
import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { primeTime, watcherType, type CreditCard } from '../../../lib/endCredits';
import { CRATER, MOVIE_XY, PLATEAU_XY, rhythmHourXY, yScale } from '../../../lib/terrain/fields';
import type { TheaterYear } from '../../../store/listsStore';
import type { YearReview } from '../../../store/watchStore';
import { TimeCard, TopShowCard, TopShowsCard, type DataCardProps } from './TerrainDataCards';
import { BottomRise, Eyebrow, Legend, Pin, Rise, s, Tile, Tiles, type Pal } from './terrainUi';

type P = DataCardProps & { theater?: TheaterYear };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function Head({ pal, reduce, top, eyebrow, title }: { pal: Pal; reduce: boolean; top: number; eyebrow: string; title: string }) {
  return (
    <Rise reduce={reduce} style={[styles.top, { top }]}>
      <Eyebrow pal={pal} text={eyebrow} />
      <Text numberOfLines={2} style={[s.title, { color: pal.ink }]}>{title}</Text>
    </Rise>
  );
}
const Key = ({ pal, reduce, text }: { pal: Pal; reduce: boolean; text: string }) => (
  <BottomRise reduce={reduce} delay={1200}><Legend pal={pal} text={text} /></BottomRise>
);

function Intro({ r, pal, reduce }: P) {
  return (
    <BottomRise reduce={reduce} delay={200}>
      <Eyebrow pal={pal} text="GLIX END CREDITS" />
      <Text style={[styles.line, { color: pal.ink }]}>Your</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.year, { color: pal.accent }]}>{r.year}</Text>
      <Text style={[styles.line, { color: pal.ink }]}>mapped.</Text>
      <Text style={[styles.sub, { color: pal.sub }]}>Every peak is something you couldn't stop watching.</Text>
    </BottomRise>
  );
}

function Movies({ r, pal, reduce, top }: P) {
  const movies = (r.watched_movies ?? []).slice(0, MOVIE_XY.length);
  return (
    <>
      <Head pal={pal} reduce={reduce} top={top} eyebrow="ON THE BIG AND SMALL SCREEN" title={`${plural(r.movies_watched ?? 0, 'film')}, one cone each.`} />
      {movies.map((m, i) => (
        <Rise key={m.tmdb_id} reduce={reduce} delay={400 + i * 120} pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Pin pal={pal} x={MOVIE_XY[i][0]} y={MOVIE_XY[i][1]} text={m.title} value={`${Math.round(m.minutes_watched / 60)} h`} />
        </Rise>
      ))}
      <Key pal={pal} reduce={reduce} text={`${Math.round(r.movie_hours ?? 0)} h of film · taller cone = more hours`} />
    </>
  );
}

function BigScreen({ pal, reduce, top, theater }: P) {
  const { width: W, height: H } = useWindowDimensions();
  const visits = theater?.stats?.visits ?? 0;
  return (
    <>
      <Head pal={pal} reduce={reduce} top={top} eyebrow="THE BIG SCREEN" title="Seats in the dark." />
      <Rise reduce={reduce} delay={500} pointerEvents="none" style={[styles.center, { top: CRATER.y * yScale(W, H) * W - 44, width: W }]}>
        <Text style={[styles.craterNum, { color: pal.ink }]}>{visits}</Text>
        <Text style={[styles.craterSub, { color: pal.sub }]}>{visits === 1 ? 'cinema visit' : 'cinema visits'}</Text>
      </Rise>
      <Key pal={pal} reduce={reduce} text={`The ring = your cinema visits · ${plural(theater?.stats?.films ?? 0, 'film')}`} />
    </>
  );
}

function Taste({ r, pal, reduce, top }: P) {
  const g = r.top_genres.slice(0, PLATEAU_XY.length), total = Math.max(1, r.top_genres.reduce((a, x) => a + x.count, 0));
  return (
    <>
      <Head pal={pal} reduce={reduce} top={top} eyebrow="YOUR TASTE" title={g[0] ? `${g[0].genre} held the high ground.` : 'Your taste, mapped.'} />
      {g.map((x, i) => (
        <Rise key={x.genre} reduce={reduce} delay={400 + i * 150} pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Pin pal={pal} x={PLATEAU_XY[i][0]} y={PLATEAU_XY[i][1]} rank={String(i + 1)} text={x.genre} value={`${Math.round((x.count / total) * 100)}%`} />
        </Rise>
      ))}
      <Key pal={pal} reduce={reduce} text="Bigger plateau = bigger share of your watching" />
    </>
  );
}

function Rhythm({ r, pal, reduce, top }: P) {
  const hc = r.hour_counts ?? [], hour = hc.some((n) => n > 0) ? hc.indexOf(Math.max(...hc)) : -1;
  const { width: W, height: H } = useWindowDimensions(), k = yScale(W, H);
  const [px, py] = rhythmHourXY(Math.max(0, hour), k);
  return (
    <>
      <Head pal={pal} reduce={reduce} top={top} eyebrow="YOUR RHYTHM" title={hour >= 0 ? `You peak around ${primeTime(hc)}.` : 'Your day, mapped.'} />
      {hour >= 0 ? <Rise reduce={reduce} delay={600} pointerEvents="none" style={StyleSheet.absoluteFill}><Pin pal={pal} x={px} y={py / k} rank="★" text="Prime time" value={primeTime(hc) ?? undefined} /></Rise> : null}
      <BottomRise reduce={reduce} delay={1000}>
        <Tiles>
          {r.longest_streak > 1 ? <Tile pal={pal} big={`${r.longest_streak} days`} small="longest streak" /> : null}
          <Tile pal={pal} big={String(r.active_days ?? 0)} small={r.active_days === 1 ? 'active day' : 'active days'} />
          {r.biggest_month ? <Tile pal={pal} big={r.biggest_month} small="biggest month" /> : null}
        </Tiles>
        <Legend pal={pal} style={{ marginTop: 10 }} text="24 bumps = 24 hours · taller = more watches" />
      </BottomRise>
    </>
  );
}

function Type({ r, pal, reduce }: P) {
  const w = watcherType(r);
  return (
    <BottomRise reduce={reduce} delay={300}>
      <Eyebrow pal={pal} text="YOU ARE" />
      <Text numberOfLines={2} style={[styles.big, { color: pal.ink }]}>{w.title}</Text>
      <Text style={[styles.sub, { color: pal.sub, marginBottom: 12 }]}>{w.blurb}</Text>
      <View style={{ gap: 8 }}>{w.facts.map((f) => <Legend key={f} pal={pal} text={f} />)}</View>
    </BottomRise>
  );
}

function Finale({ r, pal, reduce, top, onBreakdown, onShare, sharing }: P & { onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const w = watcherType(r), lead = r.top_shows[0] ?? r.most_watched_show;
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: pal.accent } : { backgroundColor: pal.glass, borderColor: pal.border, borderWidth: 1 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.btnText, { color: solid ? pal.onAccent : pal.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Rise reduce={reduce} delay={200} pointerEvents="none" style={[styles.top, { top }]}>
        <Text style={[styles.line, { color: pal.ink }]}>That's a wrap</Text>
        <Text style={[styles.line, { color: pal.ink }]}>{`on ${r.year}.`}</Text>
      </Rise>
      <Rise reduce={reduce} delay={600} pointerEvents="none" style={[styles.card, { backgroundColor: pal.glass, borderColor: pal.border }]}>
        <Eyebrow pal={pal} text={`YOUR MAP · ${r.year}`} />
        <Tiles>
          <Tile pal={pal} big={String(Math.round(r.hours_watched || 0))} small="hours" />
          <Tile pal={pal} big={String(r.unique_shows ?? 0)} small="shows" />
          <Tile pal={pal} big={String(r.unique_movies ?? r.movies_watched ?? 0)} small="films" />
        </Tiles>
        <Text numberOfLines={1} style={[styles.tty, { color: pal.accent }]}>{w.title}{lead ? <Text style={{ color: pal.sub, fontWeight: '500', fontSize: 12 }}>{` · summit: ${lead.title}`}</Text> : null}</Text>
      </Rise>
      <BottomRise reduce={reduce} delay={1200} lift={10} style={{ flexDirection: 'row', gap: 10 }}>
        {btn(sharing ? 'Preparing…' : 'Share', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </BottomRise>
    </>
  );
}

export function TerrainCard({ kind, theater, onBreakdown, onShare, sharing, ...p }: { kind: CreditCard; r: YearReview; pal: Pal; reduce: boolean; live: boolean; theater?: TheaterYear;
  onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const insets = useSafeAreaInsets();
  const q: P = { ...p, theater, top: insets.top + 64 };
  switch (kind) {
    case 'intro': return <Intro {...q} />;
    case 'time': return <TimeCard {...q} />;
    case 'topShow': return <TopShowCard {...q} />;
    case 'topShows': return <TopShowsCard {...q} />;
    case 'movies': return <Movies {...q} />;
    case 'bigScreen': return <BigScreen {...q} />;
    case 'taste': return <Taste {...q} />;
    case 'rhythm': return <Rhythm {...q} />;
    case 'type': return <Type {...q} />;
    case 'finale': return <Finale {...q} onBreakdown={onBreakdown} onShare={onShare} sharing={sharing} />;
  }
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 22, right: 22 },
  line: { fontSize: 48, fontWeight: '800', letterSpacing: -2.5, lineHeight: 50, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 12 },
  year: { fontSize: 110, fontWeight: '800', letterSpacing: -7, lineHeight: 112 },
  sub: { fontSize: 14, fontWeight: '500', lineHeight: 20, marginTop: 12, maxWidth: 280 },
  big: { fontSize: 38, fontWeight: '800', letterSpacing: -1.5, marginBottom: 8 },
  center: { position: 'absolute', left: 0, alignItems: 'center' },
  craterNum: { fontSize: 64, fontWeight: '800', letterSpacing: -3 },
  craterSub: { fontSize: 13, fontWeight: '600' },
  card: { position: 'absolute', left: 20, right: 20, top: '40%', padding: 18, borderRadius: 24, borderWidth: 1 },
  tty: { marginTop: 12, fontSize: 18, fontWeight: '800' },
  btn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnText: { fontSize: 15, fontWeight: '700' },
});
