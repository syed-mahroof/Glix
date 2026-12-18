// Roll Credits cards: one credit section per card on a letterboxed film frame.
// Mocked: intro (title card), time (THE PRODUCTION), topShow (STARRING), topShows (AND / WITH), finale.
// Unmocked cards each get a credit section: FEATURE PRESENTATIONS, SHOWINGS, GENRE, CALL TIME, CASTING.
// Holding a line (see holdFacts) lights it up and says its detail as a film subtitle (rollUi's Subtitle).
import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { daysAndHours, primeTime, watcherType, type CreditCard } from '../../../lib/endCredits';
import { filmFact, genreFacts, hm, minutesPerDay, minutesPerTrip, monthFacts, monthText, peakHour, showFact, showText, tripMonths } from '../../../lib/endCreditsFacts';
import type { TheaterYear } from '../../../store/listsStore';
import type { TopShow, YearReview, YearReviewTitle } from '../../../store/watchStore';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { usePosters, useHoldPick } from '../shells/hold';
import { RollFinale } from './RollFinale';
import { Backdrop, Cap, serif, Slow, useRc, type Fact } from './rollUi';

export interface CardProps { r: YearReview; theater?: TheaterYear; onBreakdown(): void; onShare(): void; sharing: boolean }

const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
const ORD = ['First billing', 'Second billing', 'Third billing', 'Fourth', 'Fifth'];
const hoursOf = (min: number) => Math.round(min / 60);

// ---- What each held line says (pure). A part without data is left out; a line without any is null. ----
const mk = (text: string, poster?: string | null): Fact | null => (text || poster ? { text, poster } : null);
const join = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(' ');
type Row = [string, string | null | undefined, (Fact | null)?];
type Kept = [string, string, (Fact | null)?];
/** Drops empty rows. Facts are read from the kept rows, so indexes match the lines drawn. */
const keep = (rows: (Row | false)[]) => rows.filter((x): x is Kept => !!x && !!x[1]);
const streakRow = (r: YearReview, fact: Fact | null): Row => ['Longest take', r.longest_streak > 1 ? `${r.longest_streak} days straight` : null, fact];
const onSet = (r: YearReview) => (r.active_days ? mk(`Out of ${plural(r.active_days, 'day')} on set.`) : null);

const timeRows = (r: YearReview) => {
  const h = Math.round(r.hours_watched || 0), mh = Math.round(r.movie_hours || 0);
  return keep([
    ['Running time', plural(h, 'hour'), h > 0 ? mk(`${daysAndHours(h)}, end to end.`) : null],
    ['Episodes', r.episodes_watched.toLocaleString('en-US'), r.unique_shows ? mk(`Across ${plural(r.unique_shows, 'show')}.`) : null],
    ['Feature films', (r.movies_watched ?? 0) > 0 ? String(r.movies_watched) : null, mh > 0 ? mk(`${plural(mh, 'hour')} of film.`) : null],
    streakRow(r, onSet(r)),
  ]);
};
const screenRows = (theater?: TheaterYear) => {
  const s = theater?.stats, top = tripMonths(theater)?.reduce((a, m) => (m.trips > a.trips ? m : a)), trip = minutesPerTrip(theater);
  return keep([
    ['Big-screen trips', String(s?.visits ?? 0), top ? mk(`Busiest month: ${top.name}, ${plural(top.trips, 'trip')}.`) : null],
    ['Films', String(s?.films ?? 0)],
    ['In the dark', s?.minutes ? plural(hoursOf(s.minutes), 'hour') : null, trip ? mk(`About ${hm(trip)} a trip.`) : null],
    ['Favourite night', s?.favorite_weekday],
  ]);
};
const rhythmRows = (r: YearReview) => {
  const peak = peakHour(r), big = monthFacts(r)?.find((m) => m.name === r.biggest_month), bt = big && monthText(big, ', '), day = minutesPerDay(r);
  return keep([
    ['Call time', primeTime(r.hour_counts), peak ? mk(`${plural(peak.plays, 'play')} in that hour.`) : null],
    ['Biggest month', r.biggest_month, bt ? mk(`${bt}.`) : null],
    streakRow(r, onSet(r)),
    ['Days on set', plural(r.active_days ?? 0, 'day'), day ? mk(`About ${hm(day)} each.`) : null],
  ]);
};
const topLead = (r: YearReview) => r.top_shows[0] ?? r.most_watched_show;
const showSays = (r: YearReview, s: TopShow) => {
  const f = showFact(r, s), t = showText(f, ', ');
  return mk(join(t && `${t}.`, f.longDates && `${f.longDates}.`), f.poster);
};
const movieList = (r: YearReview) => (r.top_movies?.length ? r.top_movies : r.watched_movies ?? []).slice(0, 4);
const filmSays = (m: YearReviewTitle) => { const f = filmFact(m); return mk(join(f.length && `${f.length}.`, f.longDates && `Watched ${f.longDates}.`), f.poster); };

/** One entry per holdable line of a card, in order (null: a line with nothing to say). Empty for cards with no hold. */
export function holdFacts(kind: CreditCard, r: YearReview, theater?: TheaterYear): (Fact | null)[] {
  switch (kind) {
    case 'time': return timeRows(r).map((x) => x[2] ?? null);
    case 'topShow': { const lead = topLead(r), f = lead && showFact(r, lead); return f ? [mk(f.longDates ? `${f.longDates}.` : '', f.poster)] : []; }
    case 'topShows': return r.top_shows.slice(1, 5).map((s) => showSays(r, s));
    case 'movies': return movieList(r).map(filmSays);
    case 'bigScreen': return screenRows(theater).map((x) => x[2] ?? null);
    case 'taste': return genreFacts(r).map((g) => mk(`${g.pct}% of your top genres. ${plural(g.plays, 'play')}.`));
    case 'rhythm': return rhythmRows(r).map((x) => x[2] ?? null);
    default: return [];
  }
}
export const holdable = (kind: CreditCard, r: YearReview, theater?: TheaterYear) => holdFacts(kind, r, theater).some(Boolean);

// ---- Lines ----
const HoldRc = createContext<{ refs: React.RefObject<View | null>[]; picked: number }>({ refs: [], picked: -1 });

/** One line of a page: the ref the hold picks by (`at`) and the dimming while another line is held. */
function Line({ at, cap, children }: { at?: number; cap?: boolean; children: React.ReactNode }) {
  const { refs, picked } = useContext(HoldRc), { reduce } = useRc();
  const o = picked < 0 || at === picked ? 1 : cap ? 0.2 : 0.22;
  const v = useSharedValue(o);
  useEffect(() => { v.value = reduce ? o : withTiming(o, { duration: 120 }); }, [o, reduce, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value }));
  const body = <Animated.View style={st}>{children}</Animated.View>;
  return at === undefined ? body : <View ref={refs[at]} collapsable={false} testID={`rc-line-${at}`}>{body}</View>;
}
/** The held line: lead colour and a glow (the lead equals the ink in looks 0 and 1, so those glow on their own). */
function useGlow(at?: number): TextStyle | undefined {
  const { picked } = useContext(HoldRc), { look, pal } = useRc();
  return at !== undefined && at === picked
    ? { color: pal.lead, textShadowColor: look === 0 ? '#ffe9b8' : look === 1 ? '#ffffff' : pal.lead, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 18 }
    : undefined;
}

/** One page: film frame, content centred between the close button and the bottom gutter (never fixed offsets).
 *  `facts`: one entry per holdable line, in order; a held line with a fact says it through `say`. */
function Page({ intro, facts, children }: { intro?: boolean; facts?: (Fact | null)[]; children: React.ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  const { say, active } = useRc();
  const { refs, picked } = useHoldPick(facts?.length ?? 0, 'y');
  const pk = facts?.[picked] ? picked : -1, f = pk >= 0 ? facts![pk] : null;
  usePosters(active, (facts ?? []).map((x) => x?.poster));
  const said = useRef(false);
  useEffect(() => {
    if (!f) { if (said.current) { said.current = false; say(null); } return; }
    let live = true;
    refs[pk].current?.measureInWindow((_x, y, _w, h) => { if (live) { said.current = true; say({ text: f.text, poster: f.poster, bottom: y + h }); } });
    return () => { live = false; };
  }, [pk, f?.text, f?.poster, refs, say]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (said.current) say(null); }, [say]);
  const ctx = useMemo(() => ({ refs, picked: pk }), [refs, pk]);
  return (
    <HoldRc.Provider value={ctx}>
      <Backdrop intro={intro} />
      <View style={[styles.page, { paddingTop: top + 64, paddingBottom: bottom + X_DOTS_BOTTOM + 16 }]}>{children}</View>
    </HoldRc.Provider>
  );
}

const Sec = ({ text, delay = 0 }: { text: string; delay?: number }) => <Line cap><Slow delay={delay} style={styles.sec}><Cap text={text} /></Slow></Line>;
function Lead({ small, text, size = 34, delay = 0, at }: { small?: string; text: string; size?: number; delay?: number; at?: number }) {
  const rc = useRc(), glow = useGlow(at);
  return (
    <Line at={at}>
      <Slow delay={delay}>
        {small ? <Cap text={small} style={{ opacity: 0.8, marginBottom: 6 }} /> : null}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={serif(rc, size, false, { color: rc.pal.lead, textAlign: 'center', ...glow })}>{text}</Text>
      </Slow>
    </Line>
  );
}
function Cr({ label, value, delay = 0, at }: { label: string; value: string; delay?: number; at?: number }) {
  const rc = useRc(), glow = useGlow(at);
  return (
    <Line at={at}>
      <Slow delay={delay} style={styles.cr}>
        <Text numberOfLines={1} style={[styles.crLabel, { color: rc.pal.ink }, glow]}>{label}</Text>
        <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[serif(rc, 19), styles.crValue, { color: rc.pal.ink }, glow]}>{value}</Text>
      </Slow>
    </Line>
  );
}
const Rows = ({ rows }: { rows: Kept[] }) => <>{rows.map(([l, v], i) => <Cr key={l} label={l} value={v} delay={300 + i * 150} at={i} />)}</>;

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
  const rows = timeRows(r);
  return (
    <Page facts={rows.map((x) => x[2] ?? null)}>
      <Sec text="THE PRODUCTION" />
      <Rows rows={rows} />
    </Page>
  );
}

function TopShow({ r }: CardProps) {
  const lead = topLead(r);
  const t = lead && (r.watched_shows ?? []).find((s) => s.tmdb_id === lead.tmdb_id);
  return (
    <Page facts={holdFacts('topShow', r)}>
      {lead ? <Lead small="STARRING" text={lead.title} size={40} delay={150} at={0} /> : <Sec text="NO LEADING ROLE THIS YEAR" />}
      {lead ? <Line><Slow delay={700} style={styles.gap}><Cap text={`${plural(lead.episodes_watched, 'episode')}${t ? ` · ${plural(hoursOf(t.minutes_watched), 'hour')}` : ''}`} style={{ letterSpacing: 2 }} /></Slow></Line> : null}
    </Page>
  );
}

function TopShows({ r }: CardProps) {
  const [second, ...rest] = r.top_shows.slice(1, 5);
  return (
    <Page facts={holdFacts('topShows', r)}>
      <Sec text="AND" />
      {second ? <Lead text={second.title} size={30} delay={150} at={0} /> : <Cap text="THE REST OF THE CAST STAYED HOME" />}
      {rest.length ? <Sec text="WITH" delay={400} /> : null}
      {rest.map((s, i) => <Cr key={s.tmdb_id} label={ORD[i + 2]} value={s.title} delay={600 + i * 150} at={i + 1} />)}
    </Page>
  );
}

function Movies({ r }: CardProps) {
  const list = movieList(r);
  return (
    <Page facts={holdFacts('movies', r)}>
      <Sec text="FEATURE PRESENTATIONS" />
      <Lead text={plural(r.movies_watched ?? 0, 'film')} size={30} delay={150} />
      <View style={styles.gap} />
      {list.map((m, i) => <Cr key={m.tmdb_id} label={`${plural(hoursOf(m.minutes_watched), 'hour')}`} value={m.title} delay={400 + i * 150} at={i} />)}
    </Page>
  );
}

function BigScreen({ theater }: CardProps) {
  const rows = screenRows(theater);
  return (
    <Page facts={rows.map((x) => x[2] ?? null)}>
      <Sec text="SHOWINGS" />
      <Rows rows={rows} />
    </Page>
  );
}

function Taste({ r }: CardProps) {
  const g = r.top_genres.slice(0, 5);
  return (
    <Page facts={holdFacts('taste', r)}>
      <Sec text="GENRE" />
      {g.length ? <Lead text={g[0].genre} size={34} delay={150} at={0} /> : <Lead text={r.favorite_genre ?? 'Genre-less'} size={34} delay={150} />}
      <View style={styles.gap} />
      {g.slice(1).map((x, i) => <Cr key={x.genre} label={ORD[i + 1]} value={x.genre} delay={400 + i * 150} at={i + 1} />)}
    </Page>
  );
}

function Rhythm({ r }: CardProps) {
  const rows = rhythmRows(r);
  return (
    <Page facts={rows.map((x) => x[2] ?? null)}>
      <Sec text="CALL TIME" />
      <Rows rows={rows} />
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
