// Aurora cards: one glass section per card over the drifting light.
// Mocked: intro (hero), time (stat glass + month ribbon), topShow (tilting poster + ring), finale.
// topShows, movies, bigScreen, taste and rhythm draw their numbers in light (auroraCharts); `Section` is their fallback when data is missing.
// type gets one glass section.
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { daysAndHours, hourLabel, primeTime, watcherType, type CreditCard } from '../../../lib/endCredits';
import { genreFacts, monthFacts, tripMonths } from '../../../lib/endCreditsFacts';
import type { TheaterYear } from '../../../store/listsStore';
import type { YearReview } from '../../../store/watchStore';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { AuroraFinale } from './AuroraFinale';
import { CountUp, Ranked, Ribbon, Rings, SHORT_H, genreShares, monthHours, peakIndex, rankRows } from './auroraCharts';
import { Deco, Glass, Light, Page, Rise, useAu } from './auroraUi';

export interface CardProps { r: YearReview; theater?: TheaterYear; onBreakdown(): void; onShare(): void; sharing: boolean }
export const TMDB = 'https://image.tmdb.org/t/p/w342';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
const hoursOf = (min: number) => Math.round(min / 60);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LETTERS = 'JFMAMJJASOND'.split('');

/** 0 -> 1 once the card is active (instant under Reduce Motion). */
function useFill(delay: number, ms: number) {
  const { active, reduce } = useAu();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { v.value = 1; return; }
    v.value = 0;
    v.value = withDelay(delay, withTiming(1, { duration: ms, easing: Easing.out(Easing.cubic) }));
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, delay, ms, v]);
  return v;
}

export function Txt({ text, size, weight = '600', color, style, op = 1, minScale = 0.5 }: { text: string; size: number; weight?: '200' | '600'; color?: string; style?: object; op?: number; minScale?: number }) {
  const { pal } = useAu();
  return <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={minScale} style={[{ fontSize: size, fontWeight: weight, color: color ?? pal.ink, opacity: op }, style]}>{text}</Text>;
}
const Kick = ({ text }: { text: string }) => <Txt text={text} size={11} op={0.7} minScale={0.85} style={styles.k} />;

function Intro({ r }: CardProps) {
  const { pal } = useAu();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { bottom: bottom + X_DOTS_BOTTOM + 60 }]}>
      <Rise delay={100}><Txt text={String(r.year)} size={118} weight="200" style={{ letterSpacing: -7 }} /></Rise>
      <Rise delay={600}><Txt text="Your year, in light." size={26} style={{ letterSpacing: -0.6, marginTop: 6 }} /></Rise>
      <Rise delay={1300}><Text style={{ fontSize: 13, lineHeight: 20, color: pal.ink, opacity: 0.7, marginTop: 10 }}>Every story you let in this year, softly replayed.</Text></Rise>
    </View>
  );
}

function Time({ r }: CardProps) {
  const { pal } = useAu();
  const h = Math.round(r.hours_watched || 0);
  const s = r.series_hours ?? 0, m = r.movie_hours ?? 0;
  const pct = s + m > 0 ? Math.round((s / (s + m)) * 100) : null;
  const fill = useFill(1000, 1400);
  const a = useAnimatedStyle(() => ({ width: `${fill.value * (pct ?? 0)}%` }));
  const b = useAnimatedStyle(() => ({ width: `${fill.value * (100 - (pct ?? 0))}%` }));
  const hrs = monthHours(r), pk = hrs ? peakIndex(hrs) : -1;
  const name = (i: number) => r.months?.find((m) => m.month === i + 1)?.label ?? MON[i];
  const [hp, setHp] = useState(-1), hm = hp >= 0 ? monthFacts(r)?.[hp] : null; // the month under a held finger
  return (
    <Page>
      <Rise delay={150}>
        <Glass>
          <Kick text="TIME WITH STORIES" />
          <CountUp value={h} held={hm?.hours} size={112} style={{ letterSpacing: -6, marginTop: 10 }} />
          <Txt text={hm ? `${hm.hours === 1 ? 'hour' : 'hours'} in ${hm.name}` : `${h === 1 ? 'hour' : 'hours'} · ${daysAndHours(h)}`} size={18} />
          {hrs && pk >= 0 ? (
            <>
              <View style={{ marginTop: 18 }}>
                <Ribbon values={hrs} labels={LETTERS} onPick={setHp} label={`Hours by month. ${name(pk)} was highest, ${plural(Math.round(hrs[pk]), 'hour')}.`} />
              </View>
              <Txt text={`${name(pk)} glowed brightest: ${Math.round(hrs[pk])} h`} size={14} op={0.85} style={{ marginTop: 14 }} />
              {pct != null ? <Txt text={`Series ${pct}% · Films ${100 - pct}%`} size={12} op={0.75} style={{ marginTop: 4 }} /> : null}
            </>
          ) : pct != null ? (
            <>
              <View style={[styles.split, { backgroundColor: pal.ink === '#ffffff' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.08)' }]}>
                <Animated.View style={[{ backgroundColor: pal.accent }, a]} /><Animated.View style={[{ backgroundColor: pal.accent2 }, b]} />
              </View>
              <View style={styles.lg}><Txt text={`Series ${pct}%`} size={12} op={0.75} /><Txt text={`Films ${100 - pct}%`} size={12} op={0.75} style={{ textAlign: 'right' }} /></View>
            </>
          ) : null}
        </Glass>
      </Rise>
    </Page>
  );
}

function Tilt({ children }: { children: React.ReactNode }) {
  const { active, reduce } = useAu();
  const v = useSharedValue(0);
  useEffect(() => {
    if (!active || reduce) return;
    v.value = withRepeat(withTiming(1, { duration: 3000, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => { cancelAnimation(v); v.value = 0; };
  }, [active, reduce, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: `${-14 + v.value * 28}deg` }, { rotateX: `${6 - v.value * 10}deg` }] }));
  return <Animated.View style={[styles.poster, st]}>{children}</Animated.View>;
}

function Ring({ pct }: { pct: number }) {
  const { pal } = useAu();
  const fill = useFill(1000, 1800);
  const props = useAnimatedProps(() => ({ strokeDashoffset: 301.6 * (1 - fill.value * pct / 100) }));
  return (
    <View style={styles.ring}>
      <Svg width={110} height={110} viewBox="0 0 110 110">
        <Circle cx={55} cy={55} r={48} fill="none" stroke={pal.ink === '#ffffff' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)'} strokeWidth={9} />
        <AnimatedCircle cx={55} cy={55} r={48} fill="none" stroke={pal.accent} strokeWidth={9} strokeLinecap="round" strokeDasharray="301.6" animatedProps={props} transform="rotate(-90 55 55)" />
      </Svg>
      <View style={styles.ringTxt}><Txt text={`${pct}%`} size={22} /></View>
    </View>
  );
}

function TopShow({ r }: CardProps) {
  const { pal, tint } = useAu();
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const shows = r.watched_shows ?? [];
  const mine = lead && shows.find((s) => s.tmdb_id === lead.tmdb_id);
  const total = shows.reduce((a, s) => a + s.minutes_watched, 0);
  const pct = mine && total > 0 ? Math.round((mine.minutes_watched / total) * 100) : null;
  if (!lead) return <Page><Rise><Glass><Kick text="NO TOP SHOW THIS YEAR" /></Glass></Rise></Page>;
  return (
    <Page>
      <Rise delay={100} style={styles.stage}>
        <Deco style={styles.halo}><Light color={tint} size={340} /></Deco>
        <Tilt>
          {lead.poster_path ? <Image source={{ uri: `${TMDB}${lead.poster_path}` }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />}
        </Tilt>
      </Rise>
      <Rise delay={500}>
        <Glass style={styles.ringGlass}>
          {pct != null ? <Ring pct={pct} /> : null}
          <View style={{ flex: 1 }}>
            <Txt text={lead.title} size={19} style={{ letterSpacing: -0.4 }} />
            <Text numberOfLines={3} style={[styles.sub, { color: pal.ink }]}>{`Your #1.${pct != null ? ` ${pct}% of all your series time,` : ''} ${plural(lead.episodes_watched, 'episode')}.`}</Text>
          </View>
        </Glass>
      </Rise>
    </Page>
  );
}

/** One glass section: kicker, a big line and up to four supporting rows. */
function Section({ kick, big, rows = [], note }: { kick: string; big: string; rows?: (string | null | undefined | false)[]; note?: string }) {
  const { pal } = useAu();
  return (
    <Page>
      <Rise delay={150}>
        <Glass>
          <Kick text={kick} />
          <Txt text={big} size={34} style={{ letterSpacing: -0.8, marginTop: 10 }} />
          {note ? <Text style={[styles.sub, { color: pal.ink, marginTop: 8 }]}>{note}</Text> : null}
          <View style={{ marginTop: 12, gap: 6 }}>
            {rows.filter((x): x is string => !!x).map((x, i) => <Txt key={`${i}-${x}`} text={x} size={16} op={0.85} />)}
          </View>
        </Glass>
      </Rise>
    </Page>
  );
}

/** Up to 3 posters fanned (#1 centre, tilted, side ones smaller and dimmer) over a halo in the poster tint. */
function Fan({ shows }: { shows: { poster_path: string | null }[] }) {
  const { tint } = useAu();
  const short = useWindowDimensions().height < SHORT_H;
  const slots = [[-78, -12, 0.82, 0.8, 1], [78, 12, 0.82, 0.8, 2], [0, 0, 1, 1, 0]] as const; // x, deg, scale, opacity, show index
  return (
    <View style={[styles.fan, short && { height: 112, transform: [{ scale: 0.75 }] }]}>
      <Deco style={styles.halo}><Light color={tint} size={280} /></Deco>
      <Deco style={styles.halo}>
        {slots.filter(([, , , , i]) => shows[i]).map(([x, deg, sc, op, i]) => (
          <View key={i} style={[styles.fanPoster, { opacity: op, transform: [{ translateX: x }, { rotate: `${deg}deg` }, { scale: sc }] }]}>
            {shows[i].poster_path ? <Image source={{ uri: `${TMDB}${shows[i].poster_path}` }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />}
          </View>
        ))}
      </Deco>
    </View>
  );
}

function TopShows({ r }: CardProps) {
  const rows = rankRows(r.top_shows, r.watched_shows ?? [], 5);
  if (!rows.length) return <Section kick="THE REST OF THE CAST" big={r.top_shows[1]?.title ?? 'Just one star'} rows={r.top_shows.slice(2, 5).map((s) => s.title)} />;
  return (
    <Page>
      <Rise delay={100}><Fan shows={r.top_shows.slice(0, 3)} /></Rise>
      <Rise delay={400}><Ranked rows={rows} head={<Kick text="YOUR TOP 5" />} /></Rise>
    </Page>
  );
}

function Movies({ r }: CardProps) {
  const list = (r.top_movies?.length ? r.top_movies : r.watched_movies ?? []).slice(0, 4);
  const big = plural(r.movies_watched ?? 0, 'film');
  if (!list.length) return <Section kick="FILMS" big={big} rows={[]} />;
  return (
    <Page>
      <Rise delay={150}><Ranked thumbs rows={rankRows(list, r.watched_movies ?? [], 4, 'film')} head={<><Kick text="FILMS" /><Txt text={big} size={34} style={{ letterSpacing: -0.8, marginTop: 10 }} /></>} /></Rise>
    </Page>
  );
}

function BigScreen({ theater }: CardProps) {
  const s = theater?.stats;
  const by = s?.by_month;
  const pk = by?.length === 12 ? peakIndex(by) : -1;
  const trips = plural(s?.visits ?? 0, 'trip');
  const [hp, setHp] = useState(-1), tm = hp >= 0 ? tripMonths(theater)?.[hp] : null;
  const line = [plural(s?.films ?? 0, 'film'), s?.minutes ? `${plural(hoursOf(s.minutes), 'hour')} in the dark` : null].filter(Boolean).join(' · ');
  if (!by || pk < 0) return <Section kick="BIG SCREEN" big={trips} rows={[`${plural(s?.films ?? 0, 'film')}`, s?.minutes ? `${plural(hoursOf(s.minutes), 'hour')} in the dark` : null, s?.favorite_weekday ? `Favourite night: ${s.favorite_weekday}` : null]} />;
  return (
    <Page>
      <Rise delay={150}>
        <Glass>
          <Kick text="BIG SCREEN" />
          <Txt text={tm ? `${plural(tm.trips, 'trip')} in ${tm.name}` : trips} size={34} style={{ letterSpacing: -0.8, marginTop: 10 }} />
          <View style={{ marginTop: 18 }}><Ribbon values={by} labels={LETTERS} onPick={setHp} label={`Trips by month. ${MON[pk]} was busiest.`} /></View>
          {s?.favorite_weekday ? <Txt text={`Favourite night: ${s.favorite_weekday}`} size={14} op={0.85} style={{ marginTop: 14 }} /> : null}
          <Txt text={line} size={14} op={0.85} style={{ marginTop: 4 }} />
        </Glass>
      </Rise>
    </Page>
  );
}

function Taste({ r }: CardProps) {
  const shares = genreShares(r.top_genres);
  const genre = r.top_genres[0]?.genre ?? r.favorite_genre ?? 'Genre-less';
  const [hp, setHp] = useState(-1), gf = hp >= 0 ? genreFacts(r)[hp] : null;
  if (!shares.length) return <Section kick="YOUR GENRE" big={genre} rows={r.top_genres.slice(1, 5).map((g) => g.genre)} />;
  return (
    <Page>
      <Rise delay={150}>
        <Glass>
          <Kick text="YOUR TASTE" />
          <Txt text={gf ? gf.genre : `Mostly ${genre}`} size={34} style={{ letterSpacing: -0.8, marginTop: 10 }} />
          <Txt text={gf ? `${gf.pct}% of your top genres · ${plural(gf.plays, 'play')}` : 'of your top genres'} size={14} op={0.75} style={{ marginTop: 4, marginBottom: 18 }} />
          <Rings shares={shares} onPick={setHp} label={`Top genres: ${shares.map((g) => `${g.genre} ${g.pct}%`).join(', ')}`} />
        </Glass>
      </Rise>
    </Page>
  );
}

function Rhythm({ r }: CardProps) {
  const hc = r.hour_counts, pt = primeTime(hc), streak = r.longest_streak > 1 ? r.longest_streak : 0;
  const [hp, setHp] = useState(-1);
  if (!hc || hc.length !== 24 || !pt) return <Section kick="YOUR RHYTHM" big={pt ?? 'Any hour'} rows={[r.biggest_month && `Biggest month: ${r.biggest_month}`, r.longest_streak > 1 && `${r.longest_streak} days straight`, (r.active_days ?? 0) > 0 && plural(r.active_days ?? 0, 'active day')]} />;
  const stats = [[streak, 'day streak'], [r.active_days ?? 0, r.active_days === 1 ? 'active day' : 'active days'], [r.biggest_month, 'biggest month']].filter(([v]) => !!v);
  return (
    <Page>
      <Rise delay={150}>
        <Glass>
          <Kick text="YOUR RHYTHM" />
          <Txt text={hp >= 0 ? `${hourLabel(hp)} · ${plural(hc[hp], 'play')}` : pt} size={34} style={{ letterSpacing: -0.8, marginTop: 10 }} />
          <View style={{ marginTop: 18 }}>
            <Ribbon values={hc} onPick={setHp} labels={hc.map((_, i) => ({ 0: '12a', 6: '6a', 12: '12p', 18: '6p' } as Record<number, string>)[i] ?? '')} label={`Watches by hour. Busiest at ${pt}.`} />
          </View>
          {stats.length ? (
            <View style={styles.stats}>
              {stats.map(([v, l]) => <View key={l as string} style={{ flex: 1 }}><Txt text={String(v)} size={20} /><Txt text={l as string} size={11} op={0.75} /></View>)}
            </View>
          ) : null}
        </Glass>
      </Rise>
    </Page>
  );
}

const CARDS: Record<CreditCard, (p: CardProps) => React.ReactElement> = {
  intro: Intro, time: Time, topShow: TopShow,
  topShows: TopShows, movies: Movies, bigScreen: BigScreen, taste: Taste, rhythm: Rhythm,
  type: ({ r }) => { const w = watcherType(r); return <Section kick="YOUR TYPE" big={w.title} note={w.blurb} />; },
  finale: (p) => <AuroraFinale r={p.r} onBreakdown={p.onBreakdown} onShare={p.onShare} sharing={p.sharing} />,
};
/** Whether a card has a hold: not for a card drawing its `Section` fallback, nor one with nothing to say. */
export function holds(kind: CreditCard, r: YearReview, theater?: TheaterYear): boolean {
  switch (kind) {
    case 'time': return !!monthHours(r);
    case 'topShows': return r.top_shows.length > 0;
    case 'movies': return rankRows((r.top_movies?.length ? r.top_movies : r.watched_movies ?? []).slice(0, 4), r.watched_movies ?? [], 4, 'film').some((x) => x.held);
    case 'bigScreen': return theater?.stats?.by_month?.length === 12 && peakIndex(theater.stats.by_month) >= 0;
    case 'taste': return genreShares(r.top_genres).length > 0;
    case 'rhythm': return r.hour_counts?.length === 24 && !!primeTime(r.hour_counts);
    default: return false;
  }
}

export const AuroraCard = ({ kind, ...p }: CardProps & { kind: CreditCard }) => CARDS[kind](p);

const styles = StyleSheet.create({
  hero: { position: 'absolute', left: 24, right: 24 },
  k: { letterSpacing: 3 },
  split: { height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row', marginTop: 18, marginBottom: 8 },
  lg: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  stage: { alignItems: 'center', marginBottom: 18 },
  halo: { alignItems: 'center', justifyContent: 'center' },
  fan: { height: 150, marginBottom: 14 },
  fanPoster: { position: 'absolute', width: 84, height: 126, borderRadius: 12, overflow: 'hidden' },
  stats: { flexDirection: 'row', gap: 12, marginTop: 18 },
  poster: { width: 180, height: 270, borderRadius: 18, overflow: 'hidden' },
  ringGlass: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  ring: { width: 110, height: 110 },
  ringTxt: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  sub: { fontSize: 12, lineHeight: 17, opacity: 0.7, marginTop: 3 },
});
