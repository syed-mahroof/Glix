// Box Office cards. Mockup: intro = bulb sign, time = departure board, topShows = letterboard, finale = ticket.
// Unmocked cards reuse those pieces: one board or letterboard per card.
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { daysAndHours, plural, primeTime, watcherType, type CreditCard } from '../../../lib/endCredits';
import { filmFact, genreFacts, minutesPerDay, monthFacts, peakHour, showFact, type ShowFact } from '../../../lib/endCreditsFacts';
import type { TheaterYear } from '../../../store/listsStore';
import type { YearReview } from '../../../store/watchStore';
import { HoldPoster, useHoldPick, usePosters } from '../shells/hold';
import { MarqueeFinale } from './MarqueeFinale';
import { bebas, Body, Flap, Hl, Letterboard, Note, Rise, Scene, Sign, useMq, type LRow } from './marqueeUi';

export interface CardProps { r: YearReview; tint: string; theater?: TheaterYear; onBreakdown(): void; onShare(): void; sharing: boolean }
const up = (s: string) => s.toUpperCase();
const mon = (m: string | null | undefined) => (m ? up(m.slice(0, 3)) : '—'); // a full month name never fits a flap row
/** Largest tile size (max 28) at which `len` tiles fit the value column; never truncates the text. */
const flapSize = (len: number) => Math.max(12, Math.min(28, Math.floor((135 / Math.max(1, len) - 3) / 0.66)));
const hoursOf = (m?: number) => (m == null ? '' : ` · ${Math.round(m / 60)} H`);

type BRow = [label: string, value: string, alt?: string];
const fits = (s: string | null | undefined) => (s && s.length <= 12 ? s : undefined); // a longer line no longer fits the tiles
const hoursAlt = (h: number) => { const d = Math.floor(h / 24), rest = h % 24; return d ? `${d} DAY${d > 1 ? 'S' : ''}${rest ? ` ${rest} H` : ''}` : `${h} HOUR${h === 1 ? '' : 'S'}`; };
const eachDay = (m: number) => `${[Math.floor(m / 60) && `${Math.floor(m / 60)}H`, m % 60 && `${m % 60}M`].filter(Boolean).join(' ')} EACH`;
/** The tile boards' rows: label, value, and the second fact shown while held (never on a missing or zero value). */
export function boardRows(kind: CreditCard, r: YearReview, theater?: TheaterYear): BRow[] | null {
  const h = Math.round(r.hours_watched || 0), peak = peakHour(r), prime = primeTime(r.hour_counts) ?? '—', streak = r.longest_streak ?? 0;
  const filmHours = Math.round(r.movie_hours ?? 0), shows = r.unique_shows ?? 0, perDay = minutesPerDay(r), trips = theater?.stats?.visits ?? 0, tripFilms = theater?.stats?.films ?? 0;
  const big = r.biggest_month ? monthFacts(r)?.find((m) => m.name === r.biggest_month)?.hours : 0;
  const peakAlt = peak ? fits(up(plural(peak.plays, 'play'))) : undefined;
  switch (kind) {
    case 'time': return [
      ['HOURS', String(h), h > 0 ? fits(hoursAlt(h)) : undefined],
      ['EPISODES', String(r.episodes_watched), r.episodes_watched > 0 && shows > 0 ? fits(up(plural(shows, 'show'))) : undefined],
      ['FILMS', String(r.movies_watched ?? 0), (r.movies_watched ?? 0) > 0 && filmHours > 0 ? fits(up(plural(filmHours, 'hour'))) : undefined],
      ['PEAK SHOW', prime, peakAlt]];
    case 'bigScreen': return [['THEATER TRIPS', String(trips), trips > 0 && tripFilms > 0 ? fits(up(plural(tripFilms, 'film'))) : undefined]];
    case 'rhythm': return [
      ['PEAK SHOW', prime, peakAlt],
      ['BUSIEST MONTH', mon(r.biggest_month), big ? fits(up(plural(big, 'hour'))) : undefined],
      ['LONGEST STREAK', `${streak} DAY${r.longest_streak === 1 ? '' : 'S'}`, streak > 0 && r.active_days ? fits(`OF ${r.active_days} DAY${r.active_days === 1 ? '' : 'S'}`) : undefined],
      ['ACTIVE DAYS', String(r.active_days ?? '—'), r.active_days && perDay ? fits(eachDay(perDay)) : undefined]];
    default: return null;
  }
}
const facts = (f: ShowFact) => [f.hours && `${f.hours} H`, f.episodes && up(plural(f.episodes, 'episode'))].filter(Boolean).join(' · ') || null;
/** The letterboards' rows (the first is the header, never an item). Only a row with an alt can be held. */
function lineRows(kind: CreditCard, r: YearReview): LRow[] | null {
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const rank = (xs: { text: string; alt?: string | null; poster?: string | null }[]) => xs.map((x, i) => ({ ...x, text: `${i + 1} ${up(x.text)}` }));
  switch (kind) {
    case 'topShow': {
      if (!lead) return ['NOW PLAYING', 'NO TOP SHOW THIS YEAR'];
      const f = showFact(r, lead), t = (r.watched_shows ?? []).find((s) => s.tmdb_id === lead.tmdb_id);
      return ['NOW PLAYING', { text: `1 ${up(lead.title)}`, alt: f.dates && up(f.dates), poster: f.poster }, `${lead.episodes_watched} EPISODES${hoursOf(t?.minutes_watched)}`];
    }
    case 'topShows': return ['NOW PLAYING', ...rank(r.top_shows.slice(0, 5).map((s) => { const f = showFact(r, s); return { text: s.title, alt: facts(f), poster: f.poster }; }))];
    case 'movies': return ['NOW SCREENING', ...rank((r.top_movies ?? r.watched_movies ?? []).slice(0, 5).map((m) => {
      const f = filmFact(m), len = f.length && up(f.length).replace(/\bMIN\b/, 'M');
      return { text: m.title, alt: [len, f.dates && up(f.dates)].filter(Boolean).join(' · ') || null, poster: f.poster };
    }))];
    case 'taste': { const g = genreFacts(r); return ['NOW SHOWING', ...rank(r.top_genres.slice(0, 5).map((x, i) => ({ text: x.genre, alt: g[i] && `${g[i].pct}% · ${up(plural(g[i].plays, 'play'))}` })))]; }
    case 'type': { const w = watcherType(r); return ['YOU ARE', up(w.title), ...w.facts.map(up)]; }
    default: return null;
  }
}
/** A card is held only when one of its items has a second fact to show. */
export function isHoldable(kind: CreditCard, r: YearReview, theater?: TheaterYear): boolean {
  return !!(boardRows(kind, r, theater)?.some((x) => x[2]) ?? lineRows(kind, r)?.some((x) => typeof x !== 'string' && x.alt));
}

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

function Board({ head, rows, note }: { head: string; rows: BRow[]; note?: string }) {
  const { pal, font } = useMq();
  const { refs, picked } = useHoldPick(rows.length, 'y');
  return (
    <>
      <Scene />
      <Body>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[bebas(font, 34, { letterSpacing: 3, color: pal.now }), styles.head]}>{head}</Text>
        <View style={styles.dep}>
          {rows.map(([k, v, alt], i) => {
            const on = picked === i && !!alt;
            return (
              <Rise key={k} delay={150 + i * 120} style={{ borderBottomColor: pal.boardLine, borderBottomWidth: i === rows.length - 1 ? 0 : 1 }}>
                <View ref={refs[i]} collapsable={false} testID={`mq-item-${i}`} style={styles.row}>
                  <Hl on={on} style={[styles.edge, { backgroundColor: pal.flapInk }]} />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.k, { color: on ? pal.flapInk : '#999' }]}>{k}</Text>
                  <Flap text={up(v)} alt={alt} on={on} size={flapSize} />
                </View>
              </Rise>
            );
          })}
        </View>
      </Body>
      {note ? <Note text={note} /> : null}
    </>
  );
}

/** The held title's poster in a lit frame under the board; `room` is what is left for the poster itself. */
function PosterFrame({ path, top, room }: { path: string; top: number; room: number }) {
  const { pal, reduce } = useMq();
  return (
    <Animated.View testID="mq-frame" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      entering={reduce ? undefined : FadeIn.duration(160)} exiting={reduce ? undefined : FadeOut.duration(100)} style={[styles.frame, { top }]}>
      <View style={[styles.framed, { borderColor: pal.flapInk, shadowColor: pal.flapInk }]}><HoldPoster path={path} w={Math.min(105, room) / 1.5} /></View>
    </Animated.View>
  );
}

function Boarded({ head, rows, note }: { head: string; rows: LRow[]; note?: string }) {
  const { pal, font, active } = useMq();
  const { bottom } = useSafeAreaInsets();
  const { refs, picked } = useHoldPick(Math.max(0, rows.length - 1), 'y');
  const [box, setBox] = useState({ body: 0, board: 0 });
  const items = rows.slice(1).map((x) => (typeof x === 'string' ? null : x));
  usePosters(active, items.map((x) => x?.poster));
  const held = items[picked], path = held?.alt ? held.poster : null;
  const top = box.board + 12, room = box.body - (bottom + 16) - top - 16; // 16: the frame's 6 pt padding and 2 pt border, both sides
  const framed = !!path && box.board > 0 && room >= 60; // under 60 pt of poster there is no frame
  return (
    <>
      <Scene />
      <Body onLayout={(e) => setBox((b) => ({ ...b, body: e.nativeEvent.layout.height }))}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[bebas(font, 34, { letterSpacing: 3, color: pal.now }), styles.head]}>{head}</Text>
        <Letterboard rows={rows} refs={refs} picked={picked} onLayout={(e) => setBox((b) => ({ ...b, board: e.nativeEvent.layout.y + e.nativeEvent.layout.height }))} />
      </Body>
      {framed ? <PosterFrame path={path!} top={top} room={room} /> : null}
      {note ? <Note text={note} hidden={framed} /> : null}
    </>
  );
}

export function MarqueeCard({ kind, ...p }: CardProps & { kind: CreditCard }) {
  const { r, theater } = p;
  const h = Math.round(r.hours_watched || 0);
  const lead = r.top_shows[0] ?? r.most_watched_show;
  switch (kind) {
    case 'intro': return <Intro {...p} />;
    case 'time': return <Board head="BOX OFFICE REPORT" note={`That's ${daysAndHours(h)} of screen time.`} rows={boardRows(kind, r, theater)!} />;
    case 'topShow': return <Boarded head="TOP BILLING" rows={lineRows(kind, r)!} note={lead ? `${lead.title} held the #1 screen.` : undefined} />;
    case 'topShows': return <Boarded head="TOP BILLING" rows={lineRows(kind, r)!} />;
    case 'movies': return <Boarded head="FEATURE PRESENTATIONS" rows={lineRows(kind, r)!} />;
    case 'bigScreen': return <Board head="THE BIG SCREEN" rows={boardRows(kind, r, theater)!} />;
    case 'taste': return <Boarded head="GENRE" rows={lineRows(kind, r)!} />;
    case 'rhythm': return <Board head="SHOWTIMES" rows={boardRows(kind, r, theater)!} />;
    case 'type': return <Boarded head="YOUR BILLING" rows={lineRows(kind, r)!} note={watcherType(r).blurb} />;
    default: return <MarqueeFinale r={r} tint={p.tint} onBreakdown={p.onBreakdown} onShare={p.onShare} sharing={p.sharing} />;
  }
}

const styles = StyleSheet.create({
  gap: { marginTop: 12, marginBottom: 6 },
  head: { marginBottom: 14, textAlign: 'center' },
  dep: { backgroundColor: '#0d0d0d', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 10 },
  row: { height: 46, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, gap: 8 },
  edge: { position: 'absolute', left: 0, top: 4, bottom: 4, width: 3 },
  frame: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  framed: { padding: 6, borderWidth: 2, borderRadius: 6, backgroundColor: '#0b0b0b', shadowOpacity: 0.7, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  k: { fontSize: 10, fontWeight: '600', letterSpacing: 2, flexShrink: 1 },
});
