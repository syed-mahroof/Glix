// Roll Credits cards: one credit section per card on a letterboxed film frame.
// Mocked: intro (title card), time (THE PRODUCTION), topShow (STARRING), topShows (AND / WITH), finale.
// Unmocked cards each get a credit section: FEATURE PRESENTATIONS, SHOWINGS, GENRE, CALL TIME, CASTING.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { primeTime, watcherType, type CreditCard } from '../../../lib/endCredits';
import type { TheaterYear } from '../../../store/listsStore';
import type { YearReview } from '../../../store/watchStore';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { RollFinale } from './RollFinale';
import { Backdrop, Cap, serif, Slow, useRc } from './rollUi';

export interface CardProps { r: YearReview; theater?: TheaterYear; onBreakdown(): void; onShare(): void; sharing: boolean }

const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
const ORD = ['First billing', 'Second billing', 'Third billing', 'Fourth', 'Fifth'];
const hoursOf = (min: number) => Math.round(min / 60);

/** One page: film frame, content centred between the close button and the bottom gutter (never fixed offsets). */
function Page({ intro, children }: { intro?: boolean; children: React.ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <>
      <Backdrop intro={intro} />
      <View style={[styles.page, { paddingTop: top + 64, paddingBottom: bottom + X_DOTS_BOTTOM + 16 }]}>{children}</View>
    </>
  );
}

const Sec = ({ text, delay = 0 }: { text: string; delay?: number }) => <Slow delay={delay} style={styles.sec}><Cap text={text} /></Slow>;
function Lead({ small, text, size = 34, delay = 0 }: { small?: string; text: string; size?: number; delay?: number }) {
  const rc = useRc();
  return (
    <Slow delay={delay}>
      {small ? <Cap text={small} style={{ opacity: 0.8, marginBottom: 6 }} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={serif(rc, size, false, { color: rc.pal.lead, textAlign: 'center' })}>{text}</Text>
    </Slow>
  );
}
function Cr({ label, value, delay = 0 }: { label: string; value: string; delay?: number }) {
  const rc = useRc();
  return (
    <Slow delay={delay} style={styles.cr}>
      <Text numberOfLines={1} style={[styles.crLabel, { color: rc.pal.ink }]}>{label}</Text>
      <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[serif(rc, 19), styles.crValue, { color: rc.pal.ink }]}>{value}</Text>
    </Slow>
  );
}
const Rows = ({ rows }: { rows: ([string, string | null | undefined] | false)[] }) => (
  <>{rows.filter((x): x is [string, string] => !!x && !!x[1]).map(([l, v], i) => <Cr key={l} label={l} value={v} delay={300 + i * 150} />)}</>
);

function Intro({ r }: CardProps) {
  const rc = useRc();
  return (
    <Page intro>
      <Slow delay={200}><Cap text="GLIX PICTURES PRESENTS" style={{ letterSpacing: 6, fontSize: 12 }} /></Slow>
      <Slow delay={500}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={serif(rc, 104, rc.look === 1, { textAlign: 'center', letterSpacing: 10, color: rc.look === 2 ? '#f6b13a' : rc.pal.ink })}>{String(r.year)}</Text>
      </Slow>
      <Slow delay={1100}><Text style={[serif(rc, 26, true, { textAlign: 'center', color: rc.pal.ink, marginTop: 14 })]}>a year in stories</Text></Slow>
    </Page>
  );
}

function Time({ r }: CardProps) {
  const h = Math.round(r.hours_watched || 0);
  return (
    <Page>
      <Sec text="THE PRODUCTION" />
      <Rows rows={[
        ['Running time', plural(h, 'hour')],
        ['Episodes', r.episodes_watched.toLocaleString('en-US')],
        ['Feature films', (r.movies_watched ?? 0) > 0 ? String(r.movies_watched) : null],
        ['Longest take', r.longest_streak > 1 ? `${r.longest_streak} days straight` : null],
      ]} />
    </Page>
  );
}

function TopShow({ r }: CardProps) {
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const t = lead && (r.watched_shows ?? []).find((s) => s.tmdb_id === lead.tmdb_id);
  return (
    <Page>
      {lead ? <Lead small="STARRING" text={lead.title} size={40} delay={150} /> : <Sec text="NO LEADING ROLE THIS YEAR" />}
      {lead ? <Slow delay={700} style={styles.gap}><Cap text={`${plural(lead.episodes_watched, 'episode')}${t ? ` · ${plural(hoursOf(t.minutes_watched), 'hour')}` : ''}`} style={{ letterSpacing: 2 }} /></Slow> : null}
    </Page>
  );
}

function TopShows({ r }: CardProps) {
  const [second, ...rest] = r.top_shows.slice(1, 5);
  return (
    <Page>
      <Sec text="AND" />
      {second ? <Lead text={second.title} size={30} delay={150} /> : <Cap text="THE REST OF THE CAST STAYED HOME" />}
      {rest.length ? <Sec text="WITH" delay={400} /> : null}
      {rest.map((s, i) => <Cr key={s.tmdb_id} label={ORD[i + 2]} value={s.title} delay={600 + i * 150} />)}
    </Page>
  );
}

function Movies({ r }: CardProps) {
  const list = (r.top_movies?.length ? r.top_movies : r.watched_movies ?? []).slice(0, 4);
  return (
    <Page>
      <Sec text="FEATURE PRESENTATIONS" />
      <Lead text={plural(r.movies_watched ?? 0, 'film')} size={30} delay={150} />
      <View style={styles.gap} />
      {list.map((m, i) => <Cr key={m.tmdb_id} label={`${plural(hoursOf(m.minutes_watched), 'hour')}`} value={m.title} delay={400 + i * 150} />)}
    </Page>
  );
}

function BigScreen({ theater }: CardProps) {
  const s = theater?.stats;
  return (
    <Page>
      <Sec text="SHOWINGS" />
      <Rows rows={[
        ['Big-screen trips', String(s?.visits ?? 0)],
        ['Films', String(s?.films ?? 0)],
        ['In the dark', s?.minutes ? plural(hoursOf(s.minutes), 'hour') : null],
        ['Favourite night', s?.favorite_weekday],
      ]} />
    </Page>
  );
}

function Taste({ r }: CardProps) {
  const g = r.top_genres.slice(0, 5);
  return (
    <Page>
      <Sec text="GENRE" />
      {g.length ? <Lead text={g[0].genre} size={34} delay={150} /> : <Lead text={r.favorite_genre ?? 'Genre-less'} size={34} delay={150} />}
      <View style={styles.gap} />
      {g.slice(1).map((x, i) => <Cr key={x.genre} label={ORD[i + 1]} value={x.genre} delay={400 + i * 150} />)}
    </Page>
  );
}

function Rhythm({ r }: CardProps) {
  return (
    <Page>
      <Sec text="CALL TIME" />
      <Rows rows={[
        ['Call time', primeTime(r.hour_counts)],
        ['Biggest month', r.biggest_month],
        ['Longest take', r.longest_streak > 1 ? `${r.longest_streak} days straight` : null],
        ['Days on set', plural(r.active_days ?? 0, 'day')],
      ]} />
    </Page>
  );
}

function Type({ r }: CardProps) {
  const rc = useRc();
  const w = watcherType(r);
  return (
    <Page>
      <Sec text="CASTING" />
      <Lead text={w.title} size={32} delay={150} />
      <Slow delay={500} style={styles.gap}><Text style={[serif(rc, 18, true, { textAlign: 'center', color: rc.pal.ink })]}>{w.blurb}</Text></Slow>
      <Sec text="DIRECTED BY" delay={900} />
      <Slow delay={1100}><Text style={[serif(rc, 64, true, { textAlign: 'center', color: rc.pal.lead })]}>You</Text></Slow>
    </Page>
  );
}

const CARDS: Record<CreditCard, (p: CardProps) => React.ReactElement> = {
  intro: Intro, time: Time, topShow: TopShow, topShows: TopShows, movies: Movies, bigScreen: BigScreen, taste: Taste, rhythm: Rhythm, type: Type,
  finale: (p) => <RollFinale r={p.r} onBreakdown={p.onBreakdown} onShare={p.onShare} sharing={p.sharing} />,
};
export const RollCard = ({ kind, ...p }: CardProps & { kind: CreditCard }) => CARDS[kind](p);

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  sec: { marginTop: 30, marginBottom: 10 },
  gap: { marginTop: 14 },
  cr: { flexDirection: 'row', gap: 14, marginVertical: 5, alignItems: 'baseline' },
  crLabel: { flex: 1, textAlign: 'right', fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', opacity: 0.8 },
  crValue: { flex: 1 },
});
