// Box Office cards. Mockup: intro = bulb sign, time = departure board, topShows = letterboard, finale = ticket.
// Unmocked cards reuse those pieces: one board or letterboard per card.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { daysAndHours, primeTime, watcherType, type CreditCard } from '../../../lib/endCredits';
import type { TheaterYear } from '../../../store/listsStore';
import type { YearReview } from '../../../store/watchStore';
import { MarqueeFinale } from './MarqueeFinale';
import { bebas, Body, Flap, Letterboard, Note, Rise, Scene, Sign, useMq } from './marqueeUi';

export interface CardProps { r: YearReview; tint: string; theater?: TheaterYear; onBreakdown(): void; onShare(): void; sharing: boolean }
const up = (s: string) => s.toUpperCase();
const mon = (m: string | null | undefined) => (m ? up(m.slice(0, 3)) : '—'); // a full month name never fits a flap row
/** Largest tile size (max 28) at which `len` tiles fit the value column; never truncates the text. */
const flapSize = (len: number) => Math.max(12, Math.min(28, Math.floor((135 / Math.max(1, len) - 3) / 0.66)));
const hoursOf = (m?: number) => (m == null ? '' : ` · ${Math.round(m / 60)} H`);

function Intro({ r }: CardProps) {
  const { pal, font } = useMq();
  return (
    <>
      <Scene />
      <Body>
        <Sign>
          <Text style={[bebas(font, 20, { letterSpacing: 8, color: pal.now })]}>NOW SHOWING</Text>
          <View style={styles.gap}><Flap text="END CREDITS" size={24} /></View>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[bebas(font, 92, { lineHeight: 92, color: pal.year })]}>{String(r.year)}</Text>
        </Sign>
      </Body>
      <Note text="One night only. Starring your year." />
    </>
  );
}

function Board({ head, rows, note }: { head: string; rows: [string, string][]; note?: string }) {
  const { pal, font } = useMq();
  return (
    <>
      <Scene />
      <Body>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[bebas(font, 34, { letterSpacing: 3, color: pal.now }), styles.head]}>{head}</Text>
        <View style={styles.dep}>
          {rows.map(([k, v], i) => (
            <Rise key={k} delay={150 + i * 120} style={[styles.row, { borderBottomColor: pal.boardLine, borderBottomWidth: i === rows.length - 1 ? 0 : 1 }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.k, { color: '#999' }]}>{k}</Text>
              <Flap text={up(v)} size={flapSize(v.length)} />
            </Rise>
          ))}
        </View>
      </Body>
      {note ? <Note text={note} /> : null}
    </>
  );
}

function Boarded({ head, rows, note }: { head: string; rows: string[]; note?: string }) {
  const { pal, font } = useMq();
  return (
    <>
      <Scene />
      <Body>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[bebas(font, 34, { letterSpacing: 3, color: pal.now }), styles.head]}>{head}</Text>
        <Letterboard rows={rows} />
      </Body>
      {note ? <Note text={note} /> : null}
    </>
  );
}

const ranked = (xs: string[]) => xs.map((t, i) => `${i + 1} ${up(t)}`);

export function MarqueeCard({ kind, ...p }: CardProps & { kind: CreditCard }) {
  const { r, theater } = p;
  const h = Math.round(r.hours_watched || 0);
  const lead = r.top_shows[0] ?? r.most_watched_show;
  switch (kind) {
    case 'intro': return <Intro {...p} />;
    case 'time':
      return <Board head="BOX OFFICE REPORT" note={`That's ${daysAndHours(h)} of screen time.`}
        rows={[['HOURS', String(h)], ['EPISODES', String(r.episodes_watched)], ['FILMS', String(r.movies_watched ?? 0)], ['PEAK SHOW', primeTime(r.hour_counts) ?? '—']]} />;
    case 'topShow': {
      const t = (r.watched_shows ?? []).find((s) => s.tmdb_id === lead?.tmdb_id);
      return lead
        ? <Boarded head="TOP BILLING" rows={['NOW PLAYING', `1 ${up(lead.title)}`, `${lead.episodes_watched} EPISODES${hoursOf(t?.minutes_watched)}`]} note={`${lead.title} held the #1 screen.`} />
        : <Boarded head="TOP BILLING" rows={['NOW PLAYING', 'NO TOP SHOW THIS YEAR']} />;
    }
    case 'topShows': return <Boarded head="TOP BILLING" rows={['NOW PLAYING', ...ranked(r.top_shows.slice(0, 5).map((s) => s.title))]} />;
    case 'movies': return <Boarded head="FEATURE PRESENTATIONS" rows={['NOW SCREENING', ...ranked((r.top_movies ?? r.watched_movies ?? []).slice(0, 5).map((m) => m.title))]} />;
    case 'bigScreen': return <Board head="THE BIG SCREEN" rows={[['THEATER TRIPS', String(theater?.stats?.visits ?? 0)]]} />;
    case 'taste': return <Boarded head="GENRE" rows={['NOW SHOWING', ...ranked(r.top_genres.slice(0, 5).map((g) => g.genre))]} />;
    case 'rhythm':
      return <Board head="SHOWTIMES" rows={[['PEAK SHOW', primeTime(r.hour_counts) ?? '—'], ['BUSIEST MONTH', mon(r.biggest_month)], ['LONGEST STREAK', `${r.longest_streak ?? 0} DAY${r.longest_streak === 1 ? '' : 'S'}`], ['ACTIVE DAYS', String(r.active_days ?? '—')]]} />;
    case 'type': {
      const w = watcherType(r);
      return <Boarded head="YOUR BILLING" rows={['YOU ARE', up(w.title), ...w.facts.map(up)]} note={w.blurb} />;
    }
    default: return <MarqueeFinale r={r} tint={p.tint} onBreakdown={p.onBreakdown} onShare={p.onShare} sharing={p.sharing} />;
  }
}

const styles = StyleSheet.create({
  gap: { marginTop: 12, marginBottom: 6 },
  head: { marginBottom: 14, textAlign: 'center' },
  dep: { backgroundColor: '#0d0d0d', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 4, gap: 8 },
  k: { fontSize: 10, fontWeight: '600', letterSpacing: 2, flexShrink: 1 },
});
