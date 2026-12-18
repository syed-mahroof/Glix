// Mixtape cards: a colour block per card, giant stacked type, kinetic rows, sticker pops.
// Mockup cards: intro, time, topShow, topShows, finale. The rest reuse the same pieces.
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { daysAndHours, hourLabel, primeTime, watcherType, type CreditCard } from '../../../lib/endCredits';
import { filmFact } from '../../../lib/endCreditsFacts';
import { overlayAlphaForWhite } from '../../../lib/endCreditsTint';
import type { TheaterYear } from '../../../store/listsStore';
import type { YearReview, YearReviewTitle } from '../../../store/watchStore';
import { MixtapeFinale } from './MixtapeFinale';
import { Cassette, Meter, Poster, Tracks, Wave } from './mixtapeCharts';
import { Blobs, Burst, Deco, display, Drop, Fade, Ln, Pop, Rows, SlideIn, Tape, useMx } from './mixtapeUi';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso?: string) => { const [, m, d] = (iso ?? '').split('-').map(Number); return MONTHS[m - 1] && d ? `${MONTHS[m - 1]} ${d}` : null; };
const hoursOf = (t?: YearReviewTitle) => (t ? Math.round(t.minutes_watched / 60) : null);

export interface CardProps { r: YearReview; theater?: TheaterYear; onBreakdown(): void; onShare(): void; sharing: boolean; tint: string }

const Fill = () => <View style={[StyleSheet.absoluteFill, { backgroundColor: useMx().block.bg }]} />;
function Small({ text, delay, color, style }: { text: string; delay: number; color?: string; style?: object }) {
  const mx = useMx();
  return <Fade delay={delay} style={style}><Text style={[styles.small, { color: color ?? mx.block.ink }]}>{text}</Text></Fade>;
}
/** Chart block under the two-line Head (44 pt lines). */
function Chart({ children }: { children: React.ReactNode }) {
  const { top } = useSafeAreaInsets();
  return <View style={[styles.head, { top: top + 180 }]}>{children}</View>;
}
/** Bottom-anchored stack: safe-area inset plus a gutter, never a fixed top. */
export function Stack({ children, style }: { children: React.ReactNode; style?: object }) {
  const { bottom } = useSafeAreaInsets();
  return <View style={[styles.stack, { bottom: bottom + 104 }, style]}>{children}</View>;
}
export function Head({ lines, delay = 100 }: { lines: string[]; delay?: number }) {
  const { top } = useSafeAreaInsets();
  return <View style={[styles.head, { top: top + 64 }]}>{lines.map((l, i) => <Ln key={l} text={l} size={44} delay={delay + i * 120} />)}</View>;
}

function Intro({ r }: CardProps) {
  const { look, block } = useMx();
  const { top } = useSafeAreaInsets();
  return (
    <>
      <Fill />
      {look === 1 ? <Tape top={top + 72} /> : <Blobs />}
      <Stack>
        <Ln text="This was" size={44} delay={100} /><Ln text="your" size={44} delay={220} />
        <Ln text={String(r.year)} size={96} color={block.hot} delay={360} fit />
        <Ln text="on screen." size={44} delay={520} />
        <Small delay={1100} style={{ marginTop: 14 }} text={`${Math.round(r.hours_watched || 0)} hours · ${plural(r.unique_shows ?? 0, 'show')} · ${plural(r.unique_movies ?? r.movies_watched ?? 0, 'film')}. Press play.`} />
      </Stack>
    </>
  );
}

function Time({ r }: CardProps) {
  const { block, font } = useMx();
  const h = Math.round(r.hours_watched || 0), m = Math.max(1, Math.round(h / 12));
  return (
    <>
      <Fill /><Deco><Burst color={block.hot} /></Deco>
      <Head lines={['You pressed', 'play for']} delay={150} />
      <Stack>
        <Pop delay={500}><Text numberOfLines={1} adjustsFontSizeToFit style={[display(font, 150), styles.num, { color: block.ink }]}>{String(h)}</Text></Pop>
        <Ln text={h === 1 ? 'hour.' : 'hours.'} size={44} delay={900} />
        <Small delay={1500} style={{ marginTop: 8 }} text={`That's ${daysAndHours(h)}. About ${plural(m, 'hour')} a month.`} />
      </Stack>
    </>
  );
}

function TopShow({ r, tint }: CardProps) {
  const { top } = useSafeAreaInsets();
  const lead = r.top_shows[0] ?? r.most_watched_show;
  if (!lead) return <><View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} /><Head lines={['No top show', 'this year.']} /></>;
  const t = (r.watched_shows ?? []).find((s) => s.tmdb_id === lead.tmdb_id);
  const name = lead.title.toUpperCase(), eps = `${lead.episodes_watched} EPISODES`;
  const words = [name, 'OBSESSED', name, eps, name, 'ON REPEAT', name].map((w, i) => ({
    text: i % 2 ? `${w} · `.repeat(5) : `${name} · `.repeat(Math.max(1, Math.ceil(30 / (name.length + 3)))), fill: i === 1 || i === 5 }));
  const dates = [day(t?.first_watched), day(t?.last_watched)].every(Boolean) ? ` · ${day(t?.first_watched)} → ${day(t?.last_watched)}` : '';
  const h = hoursOf(t);
  // White type over the personal tint: a black overlay lifts it to 4.5:1 whatever the poster colour, then the bottom scrim.
  return (
    <View testID="mx-card-topShow" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
      <Rows words={words} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${overlayAlphaForWhite(tint)})` }]} />
      <Deco style={{ left: 72, top: top + 110, width: 170, height: 255, bottom: undefined, right: undefined }}>
        <Drop delay={350}><Poster path={lead.poster_path} style={styles.poster} /></Drop>
      </Deco>
      <Pop delay={1200} rotate={12} style={[styles.sticker, { top: top + 90 }]}><Text style={styles.stickerText}>#1</Text></Pop>
      <LinearGradient testID="mx-scrim" pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)', 'rgba(0,0,0,0.72)']} locations={[0, 0.58, 1]} style={styles.scrim} />
      <Stack>
        <Ln text={lead.title} size={44} color="#fff" delay={1300} lines={2} fit />
        <Small delay={1700} color="#fff" style={{ marginTop: 14 }} text={`${plural(lead.episodes_watched, 'episode')}${h != null ? ` · ${plural(h, 'hour')}` : ''}${dates}`} />
      </Stack>
    </View>
  );
}

function TopShows({ r }: CardProps) {
  const { top } = useSafeAreaInsets();
  const { font, block } = useMx();
  const list = r.top_shows.slice(0, 5);
  return (
    <>
      <Fill />
      <View style={[styles.head, { top: top + 56 }]}>
        <Ln text={`Your top ${list.length},`} size={38} delay={100} /><Ln text="on repeat" size={38} delay={220} />
      </View>
      <View style={[styles.list, { top: top + 150 }]}>
        {list.map((s, i) => {
          const h = hoursOf((r.watched_shows ?? []).find((x) => x.tmdb_id === s.tmdb_id));
          return (
            <SlideIn key={s.tmdb_id} delay={500 + i * 120} style={[styles.rank, { borderBottomColor: block.ink }]}>
              <Text style={[display(font, 40), styles.em, { color: block.ink }]}>{i + 1}</Text>
              <Poster path={s.poster_path} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={[display(font, 19), { color: block.ink }]}>{s.title}</Text>
                <Text numberOfLines={1} style={[styles.small11, { color: block.ink }]}>{h != null ? `${h} h` : plural(s.episodes_watched, 'episode')}</Text>
              </View>
            </SlideIn>
          );
        })}
      </View>
    </>
  );
}

/** Movies, big screen, taste, rhythm and type: head, one giant value, a word and small lines. */
function Plain({ head, big, word, small, size = 120, decor }: { head: string[]; big: string; word?: string; small: string[]; size?: number; decor?: 'burst' | 'blobs' }) {
  const { block } = useMx();
  return (
    <>
      <Fill />
      {decor === 'burst' ? <Deco><Burst color={block.hot} /></Deco> : decor === 'blobs' ? <Blobs /> : null}
      <Head lines={head} />
      <Stack>
        <Ln text={big} size={size} color={block.hot === block.ink ? block.ink : block.hot} delay={450} fit />
        {word ? <Ln text={word} size={44} delay={800} /> : null}
        {small.map((s, i) => <Small key={s} delay={1200 + i * 150} style={{ marginTop: i ? 4 : 10 }} text={s} />)}
      </Stack>
    </>
  );
}

const lenWords = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

const movieRows = (r: YearReview) => (r.top_movies?.length ? r.top_movies : r.watched_movies ?? []).slice(0, 5)
  .map((t) => ({ title: t.title, poster: t.poster_path, minutes: filmFact(t).minutes, date: day(t.first_watched) }));
const bigCols = (theater?: TheaterYear) => {
  const m = theater?.stats?.by_month ?? [];
  return m.some((n) => n > 0) ? MONTHS.map((mon, i) => ({ label: 'JFMAMJJASOND'[i], value: m[i] ?? 0, note: `${mon} · ${plural(m[i] ?? 0, 'trip')}` })) : null;
};
const tasteCols = (r: YearReview) => {
  const g = r.top_genres.slice(0, 5), sum = g.reduce((a, x) => a + x.count, 0);
  return sum ? g.map((x) => {
    const pct = Math.round((x.count / sum) * 100);
    return { label: x.genre, value: pct, note: `${x.genre} · ${pct}% · ${plural(x.count, 'play')}`, text: `${x.genre} ${pct}%`, count: x.count };
  }) : null;
};

/** The sentence a card's chart reads aloud; '' when the card has no chart (or falls back to Plain). The card's own label already covers the type card. */
export function chartLabel(kind: CreditCard, r: YearReview, theater?: TheaterYear): string {
  if (kind === 'movies') {
    const rows = movieRows(r);
    return rows.length ? `Side B tracklist. ${rows.map((t, i) => `B${i + 1} ${t.title}${t.minutes > 0 ? `, ${lenWords(t.minutes)}` : ''}${t.date ? `, watched ${t.date}` : ''}.`).join(' ')}` : '';
  }
  if (kind === 'bigScreen') {
    const cols = bigCols(theater);
    return cols ? `Cinema trips by month. ${cols.filter((c) => c.value > 0).map((c) => `${c.note.replace(' · ', ' ')}.`).join(' ')}` : '';
  }
  if (kind === 'taste') {
    const cols = tasteCols(r);
    return cols ? `Genre levels. ${cols.map((c) => `${c.text}, ${plural(c.count, 'play')}.`).join(' ')}` : '';
  }
  if (kind === 'rhythm') {
    const t = primeTime(r.hour_counts);
    if (!t) return '';
    const hours = r.hour_counts as number[], peak = hours.indexOf(Math.max(...hours));
    const rest = hours.map((v, i) => (v > 0 && i !== peak ? `${hourLabel(i)} ${plural(v, 'play')}` : '')).filter(Boolean);
    return `Hours of the day. Busiest ${t}, ${plural(hours[peak], 'play')}.${rest.length ? ` ${rest.join(', ')}.` : ''}`;
  }
  return '';
}

function Movies({ r }: CardProps) {
  const rows = movieRows(r);
  const n = r.movies_watched ?? 0, h = Math.round(r.movie_hours ?? 0);
  if (!rows.length) return <Plain decor="blobs" head={['You also', 'hit play on']} big={String(n)} word={n === 1 ? 'film.' : 'films.'} small={[`${plural(h, 'hour')} of film.`]} />;
  const label = chartLabel('movies', r);
  return (
    <>
      <Fill />
      <Head lines={['Side B:', 'the films.']} />
      <Chart><Tracks rows={rows} label={label} /></Chart>
      <Stack><Small delay={1200} text={`${plural(n, 'film')} · ${plural(h, 'hour')} of film`} /></Stack>
    </>
  );
}

function BigScreen({ r, theater }: CardProps) {
  const st = theater?.stats, v = st?.visits ?? 0, films = st?.films ?? 0;
  const cols = bigCols(theater);
  if (!cols) return <Plain decor="burst" head={['Seats in', 'the dark.']} big={String(v)} word={v === 1 ? 'cinema visit.' : 'cinema visits.'} small={[plural(films, 'film') + ' on the big screen.']} />;
  const label = chartLabel('bigScreen', r, theater);
  return (
    <>
      <Fill />
      <Head lines={['Live at', 'the cinema.']} />
      <Chart><Meter cols={cols} unit="" label={label} /></Chart>
      <Stack><Small delay={1200} text={`${plural(v, 'cinema visit')} · ${plural(films, 'film')}${st?.favorite_weekday ? ` · Favourite night: ${st.favorite_weekday}` : ''}`} /></Stack>
    </>
  );
}

function Taste({ r }: CardProps) {
  const cols = tasteCols(r);
  if (!cols) return <Plain decor="blobs" head={['Your taste', 'ran on']} big={r.favorite_genre ?? 'Everything'} size={72} small={[]} />;
  const label = chartLabel('taste', r);
  return (
    <>
      <Fill />
      <Head lines={['Your taste,', 'turned up.']} />
      <Chart><Meter cols={cols} unit="%" label={label} /></Chart>
      <Stack><Small delay={1200} text={cols.slice(0, 3).map((c) => c.text).join(' · ')} /></Stack>
    </>
  );
}

function Rhythm({ r }: CardProps) {
  const { block } = useMx();
  const t = primeTime(r.hour_counts);
  const small = [r.longest_streak > 1 ? `${r.longest_streak}-day streak` : null, plural(r.active_days ?? 0, 'active day'), r.biggest_month ? `Biggest month: ${r.biggest_month}` : null].filter((s): s is string => !!s);
  if (!t) return <Plain decor="burst" head={['You hit play', 'on']} big={String(r.active_days ?? 0)} word={r.active_days === 1 ? 'active day.' : 'active days.'} small={small.filter((s) => !s.endsWith('active day') && !s.endsWith('active days'))} />;
  const hours = r.hour_counts as number[];
  return (
    <>
      <Fill />
      <Head lines={['You hit play', 'most around']} />
      <Chart>
        <Ln text={t} size={84} color={block.hot === block.ink ? block.ink : block.hot} delay={450} fit />
        <View style={{ marginTop: 14 }}><Wave values={hours} label={chartLabel('rhythm', r)} /></View>
      </Chart>
      <Stack>{small.map((s, i) => <Small key={s} delay={1200 + i * 150} style={{ marginTop: i ? 4 : 0 }} text={s} />)}</Stack>
    </>
  );
}

function Type({ r }: CardProps) {
  const w = watcherType(r);
  return (
    <>
      <Fill />
      <Head lines={['Your tape', 'is labelled']} />
      <Chart><Cassette title={w.title} blurb={w.blurb} year={r.year} facts={w.facts} /></Chart>
    </>
  );
}

export function MixtapeCard({ kind, ...p }: { kind: CreditCard } & CardProps) {
  switch (kind) {
    case 'intro': return <Intro {...p} />;
    case 'time': return <Time {...p} />;
    case 'topShow': return <TopShow {...p} />;
    case 'topShows': return <TopShows {...p} />;
    case 'finale': return <MixtapeFinale {...p} />;
    case 'movies': return <Movies {...p} />;
    case 'bigScreen': return <BigScreen {...p} />;
    case 'taste': return <Taste {...p} />;
    case 'rhythm': return <Rhythm {...p} />;
    case 'type': return <Type {...p} />;
  }
}

const styles = StyleSheet.create({
  stack: { position: 'absolute', left: 22, right: 18 },
  head: { position: 'absolute', left: 22, right: 18 },
  small: { fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  small11: { fontSize: 11, fontWeight: '600', opacity: 0.8 },
  num: { textAlign: 'center', letterSpacing: -8 },
  poster: { width: 170, height: 255, borderRadius: 6 },
  sticker: { position: 'absolute', left: 206, width: 84, height: 84, borderRadius: 42, backgroundColor: '#E4FA1A', alignItems: 'center', justifyContent: 'center' },
  stickerText: { fontSize: 30, fontWeight: '900', color: '#111' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '44%' },
  list: { position: 'absolute', left: 20, right: 20 },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderBottomWidth: 3 },
  em: { width: 34, textAlign: 'left' },
  thumb: { width: 40, height: 58 },
});
