// client-mobile/components/EndCreditsStory.tsx
// End Credits story player (spec: docs/superpowers/specs/2026-12-02-end-credits-design.md).
// Full-screen cards over the year's own blurred artwork: tap right / left to
// move, hold to pause, auto-advance (off for screen readers and on the last
// card). Which cards appear comes from lib/endCredits.ts::creditCards.
// Motion: Reanimated entrances (rise, spring pop, growing bars), the progress
// bar on the UI thread, a light haptic per card. Reduce Motion: no
// entrances or drift, numbers land instantly.

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { Share2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, FadeIn, FadeInDown, runOnJS, useAnimatedStyle, useSharedValue,
  withDelay, withRepeat, withTiming, ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import Highlight from './Highlight';
import ArtworkWash from './ArtworkWash';
import CountUp from './CountUp';
import { PosterWall, yearPosters } from './EndCreditsBanner';
import EndCreditsShareImage, { SHARE_H, SHARE_W } from './EndCreditsShareImage';
import { languageDisplayName } from './LanguageFilterModal';
import PressableScale from './PressableScale';
import { postersReady } from './SharePoster';
import Snackbar from './Snackbar';
import { creditCards, daysAndHours, primeTime, watcherType, type CreditCard } from '../lib/endCredits';
import { extractErrorMessage } from '../lib/errors';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme, withAlpha } from '../lib/theme';
import type { TheaterYear } from '../store/listsStore';
import type { YearReview, YearReviewTitle } from '../store/watchStore';

const TMDB = 'https://image.tmdb.org/t/p/w342';
const CARD_MS = 6500;
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const hrs = (minutes: number) => `${Math.round(minutes / 6) / 10}h`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

type Colors = ReturnType<typeof useAppTheme>['theme']['colors'];
interface CardProps { r: YearReview; theater: TheaterYear | undefined; c: Colors; still: boolean; light: boolean }

// Light theme: hero words sit on a lime highlighter block in black type (the
// Share button's pairing — lime text on paper reads as muddy olive). Dark
// keeps lime type on black. `ink` is the hero/bar colour for each theme.
const ink = (c: Colors, light: boolean) => (light ? c.onAccent : c.accentInk);
const barInk = (c: Colors, light: boolean) => (light ? c.textPrimary : c.accentInk);
function Marked({ light, c, center, children }: { light: boolean; c: Colors; center?: boolean; children: React.ReactNode }) {
  if (!light) return <>{children}</>;
  return <Highlight color={c.accentFill} radius={8} delay={450} style={[styles.mark, { alignSelf: center ? 'center' : 'flex-start' }]}>{children}</Highlight>;
}

// Entrance helpers: undefined under Reduce Motion, so content just appears.
const rise = (still: boolean, ms: number) => (still ? undefined : FadeInDown.delay(ms).duration(650).easing(Easing.out(Easing.cubic)));
const pop = (still: boolean, ms: number) => (still ? undefined : ZoomIn.delay(ms).springify().damping(13).stiffness(140));

function Poster({ path, style }: { path: string | null | undefined; style: object }) {
  return path ? <Image source={{ uri: `${TMDB}${path}` }} style={[styles.poster, style]} contentFit="cover" cachePolicy="memory-disk" />
    : <View style={[styles.poster, style]} />;
}

/** A tease line that dims once the reveal lands. */
function Tease({ text, c, still }: { text: string; c: Colors; still: boolean }) {
  const o = useSharedValue(1);
  useEffect(() => { if (!still) o.value = withDelay(1100, withTiming(0.5, { duration: 500 })); }, [o, still]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.Text entering={rise(still, 0)} style={[styles.h, { color: c.textPrimary }, style]}>{text}</Animated.Text>;
}

/** A bar that grows to `pct` (0–1) along width or height. */
function Grow({ pct, delay, still, vertical, color, style }: { pct: number; delay: number; still: boolean; vertical?: boolean; color: string; style?: object }) {
  const p = useSharedValue(still ? pct : 0);
  useEffect(() => { if (!still) p.value = withDelay(delay, withTiming(pct, { duration: 900, easing: Easing.out(Easing.cubic) })); }, [p, pct, delay, still]);
  const anim = useAnimatedStyle(() => (vertical ? { height: `${p.value * 100}%` } : { width: `${p.value * 100}%` }));
  return <Animated.View style={[{ backgroundColor: color }, style, anim]} />;
}

function Halo({ c, still, light }: { c: Colors; still: boolean; light: boolean }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    s.value = withRepeat(withTiming(1.18, { duration: 2000, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(s);
  }, [s, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View pointerEvents="none" style={[styles.halo, { backgroundColor: light ? withAlpha(c.accentFill, 0.5) : c.accentDim, shadowColor: light ? c.accentFill : c.accentInk }, style]} />;
}

const Eyebrow = ({ text, c, still, d = 0 }: { text: string; c: Colors; still: boolean; d?: number }) =>
  <Animated.Text entering={rise(still, d)} style={[styles.eyebrow, { color: c.accentInk }]}>{text.toUpperCase()}</Animated.Text>;

function Fact({ value, label, c }: { value: string; label: string; c: Colors }) {
  return (
    <View style={[styles.fact, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
      <Text style={[styles.factValue, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[styles.factLabel, { color: c.textSecondary }]} numberOfLines={2}>{label}</Text>
    </View>
  );
}

function IntroCard({ r, c, still, light }: CardProps) {
  const posters = useMemo(() => yearPosters(r, 20), [r]);
  return (
    <>
      <PosterWall posters={posters} opacity={0.5} />
      {light
        // Light: posters stay vivid up top and fade to paper behind the text.
        ? <LinearGradient pointerEvents="none" colors={[withAlpha(c.bg, 0), withAlpha(c.bg, 0.6), c.bg]} locations={[0.2, 0.55, 0.82]} style={StyleSheet.absoluteFill} />
        : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: 0.45 }]} />}
      <View style={styles.bottom}>
        <Eyebrow text="Glix presents" c={c} still={still} />
        <Animated.View entering={pop(still, 150)}>
          <Marked light={light} c={c}><Text style={[styles.year, { color: ink(c, light) }]} adjustsFontSizeToFit numberOfLines={1}>{r.year}</Text></Marked>
        </Animated.View>
        <Animated.Text entering={rise(still, 500)} style={[styles.h, { color: c.textPrimary }]}>End Credits</Animated.Text>
        <Animated.Text entering={rise(still, 700)} style={[styles.s, { color: c.textSecondary }]}>
          {r.hours_watched} hours, {plural(r.unique_shows ?? 0, 'show')}, {plural(r.unique_movies ?? 0, 'film')}. Roll the tape.
        </Animated.Text>
      </View>
    </>
  );
}

function TimeCard({ r, c, still, light }: CardProps) {
  const series = r.series_hours ?? r.hours_watched;
  const movie = r.movie_hours ?? 0;
  const share = series + movie > 0 ? series / (series + movie) : 1;
  return (
    <>
      <Eyebrow text="Time well spent" c={c} still={still} />
      <Animated.Text entering={rise(still, 200)} style={[styles.h, styles.gapTop, { color: c.textPrimary }]}>
        {r.is_year_to_date ? 'So far this year you watched' : 'This year you watched'}
      </Animated.Text>
      <Animated.View entering={pop(still, 600)} style={styles.bigWrap}>
        <Marked light={light} c={c}><View style={styles.bigRow}>
          <CountUp value={r.hours_watched} style={[styles.big, { color: ink(c, light) }]} adjustsFontSizeToFit numberOfLines={1} />
          <Text style={[styles.bigUnit, { color: ink(c, light) }]}>h</Text>
        </View></Marked>
      </Animated.View>
      <Animated.Text entering={rise(still, 1200)} style={[styles.s, { color: c.textSecondary }]}>That's {daysAndHours(r.hours_watched)} of screen time.</Animated.Text>
      <Animated.View entering={rise(still, 1500)} style={styles.pushDown}>
        <View style={[styles.split, { backgroundColor: c.trackRing }]}>
          <Grow pct={share} delay={1600} still={still} color={barInk(c, light)} style={styles.fullH} />
        </View>
        <View style={styles.legend}>
          <Text style={[styles.small, { color: c.textSecondary }]}>Series · {series}h</Text>
          <Text style={[styles.small, { color: c.textSecondary }]}>Movies · {movie}h</Text>
        </View>
      </Animated.View>
    </>
  );
}

function TopShowCard({ r, c, still, light }: CardProps) {
  const top = r.watched_shows![0];
  const seriesMinutes = (r.series_hours ?? 0) * 60;
  const share = seriesMinutes ? Math.round((top.minutes_watched / seriesMinutes) * 100) : 0;
  return (
    <>
      <Tease text="One show had your heart…" c={c} still={still} />
      <View style={styles.reveal}>
        <Halo c={c} still={still} light={light} />
        <Animated.View entering={pop(still, 1300)}><Poster path={top.poster_path} style={styles.heroPoster} /></Animated.View>
      </View>
      <View style={styles.center}>
        <Eyebrow text="Your #1 show" c={c} still={still} d={1700} />
        <Animated.Text entering={rise(still, 1850)} style={[styles.h, styles.centerText, { color: c.textPrimary }]} numberOfLines={2}>{top.title}</Animated.Text>
        <Animated.Text entering={rise(still, 2000)} style={[styles.s, styles.centerText, { color: c.textSecondary }]}>
          {plural(top.episodes_watched, 'episode')} · {hrs(top.minutes_watched)} · {shortDate(top.first_watched)} → {shortDate(top.last_watched)}
        </Animated.Text>
        {share > 0 && <Animated.View entering={rise(still, 2200)} style={[styles.chip, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <Text style={[styles.chipText, { color: c.textPrimary }]}>{share}% of all your series time</Text>
        </Animated.View>}
      </View>
    </>
  );
}

function TopShowsCard({ r, c, still, light }: CardProps) {
  return (
    <>
      <Eyebrow text="Your top shows" c={c} still={still} />
      <Animated.Text entering={rise(still, 100)} style={[styles.h, styles.gapTop, { color: c.textPrimary }]}>The ones you kept coming back to</Animated.Text>
      <View style={styles.gapTop}>
        {r.watched_shows!.slice(0, 5).map((s, i) => (
          <Animated.View key={s.tmdb_id} entering={rise(still, 300 + i * 180)} style={styles.rankRow}>
            <Text style={[styles.rank, { color: barInk(c, light) }]}>{i + 1}</Text>
            <Poster path={s.poster_path} style={styles.rankPoster} />
            <View style={styles.flex}>
              <Text style={[styles.rankTitle, { color: c.textPrimary }]} numberOfLines={2}>{s.title}</Text>
              <Text style={[styles.small, { color: c.textSecondary }]}>{plural(s.episodes_watched, 'episode')} · {hrs(s.minutes_watched)}</Text>
            </View>
          </Animated.View>
        ))}
      </View>
    </>
  );
}

function MoviesCard({ r, c, still }: CardProps) {
  const movies = r.watched_movies!;
  const fan = movies.slice(0, 4);
  const topRated = movies[0]?.rating != null ? movies[0] : null;
  const comfort = movies.reduce<YearReviewTitle | null>((best, m) => (m.rewatches > 0 && (!best || m.watches > best.watches) ? m : best), null);
  return (
    <>
      <Eyebrow text="At the movies" c={c} still={still} />
      <Animated.Text entering={rise(still, 150)} style={[styles.h, styles.gapTop, { color: c.textPrimary }]}>
        {plural(r.movies_watched ?? 0, 'movie night')}, {plural(r.unique_movies ?? movies.length, 'film')}
      </Animated.Text>
      <View style={styles.fan}>
        {fan.map((m, i) => {
          const off = i - (fan.length - 1) / 2;
          return (
            <Animated.View key={m.tmdb_id} entering={pop(still, 400 + i * 150)}
              style={[styles.fanItem, { transform: [{ translateX: off * 56 }, { translateY: Math.abs(off) * 12 }, { rotate: `${off * 8}deg` }], zIndex: 10 - Math.abs(off) }]}>
              <Poster path={m.poster_path} style={styles.fanPoster} />
            </Animated.View>
          );
        })}
      </View>
      <Animated.View entering={rise(still, 1100)} style={styles.facts}>
        {topRated && <Fact value={`★ ${topRated.rating}`} label={`${topRated.title}, your top rated`} c={c} />}
        {comfort && <Fact value={`×${comfort.watches}`} label={`${comfort.title}, your comfort rewatch`} c={c} />}
        {!topRated && !comfort && <Fact value={hrs((r.movie_hours ?? 0) * 60)} label="of movies this year" c={c} />}
      </Animated.View>
    </>
  );
}

function BigScreenCard({ theater, c, still }: CardProps) {
  const s = theater!.stats;
  const posters = [...new Set(theater!.visits.map((v) => v.poster_path).filter((p): p is string => !!p))].slice(0, 4);
  const facts = [
    s.by_language[0] ? `Mostly ${languageDisplayName(s.by_language[0].language)}` : null,
    s.by_genre[0] ? `${s.by_genre[0].genre} first` : null,
    s.by_format[0] ? `${s.by_format[0].format} favourite` : null,
  ].filter(Boolean);
  return (
    <>
      <Eyebrow text="The big screen" c={c} still={still} />
      <Animated.Text entering={rise(still, 150)} style={[styles.h, styles.gapTop, { color: c.textPrimary }]}>
        You went to the cinema {s.visits === 1 ? 'once' : `${s.visits} times`}
      </Animated.Text>
      <Animated.View entering={rise(still, 500)} style={[styles.ticket, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
        <View style={styles.posterRow}>{posters.map((p) => <Poster key={p} path={p} style={styles.rowPoster} />)}</View>
        <View style={styles.ticketStats}>
          <Text style={[styles.rankTitle, { color: c.textPrimary }]}>{plural(s.films, 'film')}</Text>
          <Text style={[styles.rankTitle, { color: c.textPrimary }]}>{Math.round(s.minutes / 60)}h</Text>
          {s.by_format[0] && <Text style={[styles.rankTitle, { color: c.accentInk }]}>{s.by_format[0].format}</Text>}
        </View>
        {facts.length > 0 && <Text style={[styles.small, { color: c.textSecondary }]}>{facts.join(' · ')}</Text>}
      </Animated.View>
    </>
  );
}

function TasteCard({ r, c, still, light }: CardProps) {
  const max = Math.max(1, ...r.top_genres.map((g) => g.count));
  return (
    <>
      <Eyebrow text="Your taste" c={c} still={still} />
      <Animated.Text entering={rise(still, 100)} style={[styles.s, styles.gapTop, { color: c.textSecondary }]}>Your genre this year</Animated.Text>
      <Animated.View entering={pop(still, 400)} style={styles.giantWrap}>
        <Marked light={light} c={c}><Text style={[styles.giant, { color: ink(c, light) }]} numberOfLines={1} adjustsFontSizeToFit>
          {r.favorite_genre ?? r.top_genres[0].genre}
        </Text></Marked>
      </Animated.View>
      <View style={styles.gapTop}>
        {r.top_genres.map((g, i) => (
          <Animated.View key={g.genre} entering={rise(still, 800 + i * 100)} style={styles.genreRow}>
            <Text style={[styles.genreName, { color: c.textSecondary }]} numberOfLines={1}>{g.genre}</Text>
            <View style={styles.flex}><Grow pct={g.count / max} delay={900 + i * 100} still={still} color={barInk(c, light)} style={styles.genreBar} /></View>
          </Animated.View>
        ))}
      </View>
    </>
  );
}

function RhythmCard({ r, c, still, light }: CardProps) {
  const months = r.months ?? [];
  const peak = Math.max(1, ...months.map((m) => m.series_minutes + m.movie_minutes));
  const best = months.find((m) => m.label === r.biggest_month);
  const prime = primeTime(r.hour_counts);
  const facts: [string, string][] = [
    r.longest_streak > 0 ? [plural(r.longest_streak, 'day'), 'longest streak'] : null,
    r.favorite_weekday ? [`${r.favorite_weekday}s`, 'your favourite day'] : null,
    r.busiest_day ? [`${r.busiest_day.watches} ${r.busiest_day.watches === 1 ? 'watch' : 'watches'}`, `on ${shortDate(r.busiest_day.date)}, your biggest day`] : null,
    prime ? [prime, 'your prime time'] : null,
  ].filter((f): f is [string, string] => !!f).slice(0, 4);
  return (
    <>
      <Eyebrow text="Your rhythm" c={c} still={still} />
      {best && <>
        <Animated.Text entering={rise(still, 100)} style={[styles.h, styles.gapTop, { color: c.textPrimary }]}>{best.label} was your month</Animated.Text>
        <Animated.Text entering={rise(still, 200)} style={[styles.s, { color: c.textSecondary }]} numberOfLines={2}>
          {hrs(best.series_minutes + best.movie_minutes)}{[best.top_show?.title, best.top_movie?.title].filter(Boolean).length ? ` · ${[best.top_show?.title, best.top_movie?.title].filter(Boolean).join(' and ')}` : ''}
        </Animated.Text>
      </>}
      <View style={styles.months}>
        {months.map((m, i) => (
          <View key={m.month} style={styles.monthCol}>
            <View style={styles.monthTrack}>
              <Grow vertical pct={(m.series_minutes + m.movie_minutes) / peak} delay={300 + i * 50} still={still}
                color={m.label === r.biggest_month ? barInk(c, light) : light ? withAlpha(c.textPrimary, 0.14) : c.trackRing} style={styles.monthBar} />
            </View>
            <Text style={[styles.tiny, { color: c.textTertiary }]}>{m.label[0]}</Text>
          </View>
        ))}
      </View>
      <Animated.View entering={rise(still, 1000)} style={styles.facts}>
        {facts.map(([v, l]) => <Fact key={l} value={v} label={l} c={c} />)}
      </Animated.View>
    </>
  );
}

function TypeCard({ r, c, still, light }: CardProps) {
  const t = watcherType(r);
  return (
    <>
      <Tease text="So what kind of watcher are you?" c={c} still={still} />
      <View style={styles.typeBlock}>
        <Eyebrow text="Your watcher type" c={c} still={still} d={1400} />
        <Animated.View entering={pop(still, 1600)} style={styles.typeWrap}>
          <Marked light={light} c={c}><Text style={[styles.type, { color: ink(c, light) }]}>{t.title}</Text></Marked>
        </Animated.View>
        <Animated.Text entering={rise(still, 2000)} style={[styles.s, { color: c.textSecondary }]}>{t.blurb}</Animated.Text>
        <Animated.View entering={rise(still, 2300)} style={styles.chips}>
          {t.facts.map((f) => (
            <View key={f} style={[styles.chip, { backgroundColor: c.glassFill, borderColor: c.hairline }]}><Text style={[styles.chipText, { color: c.textPrimary }]}>{f}</Text></View>
          ))}
        </Animated.View>
      </View>
    </>
  );
}

function FinaleCard({ r, c, still, shareRef, onShare, onBreakdown, sharing }: CardProps & { shareRef: React.RefObject<View | null>; onShare: () => void; onBreakdown: () => void; sharing: boolean }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The exact image that gets shared, scaled to fit between the eyebrow and
  // the buttons. Capture reads the unscaled 360×640 view.
  const scale = Math.min((width - 48) / SHARE_W, (height - insets.top - insets.bottom - 76 - 28 - 52 - 64) / SHARE_H);
  return (
    <>
      <Eyebrow text={`That's a wrap on ${r.year}`} c={c} still={still} />
      <Animated.View entering={pop(still, 200)} pointerEvents="none"
        style={[styles.preview, { width: SHARE_W * scale, height: SHARE_H * scale, borderColor: c.hairline }]}>
        <View style={{ width: SHARE_W, height: SHARE_H, transform: [{ scale }], transformOrigin: 'top left' }}>
          <EndCreditsShareImage ref={shareRef} r={r} />
        </View>
      </Animated.View>
      <Animated.View entering={rise(still, 700)} style={styles.buttons}>
        <PressableScale onPress={onShare} disabled={sharing} accessibilityRole="button" accessibilityLabel={`Share your ${r.year} End Credits`}
          style={[styles.button, { backgroundColor: c.accentFill }]}>
          <Share2 color={c.onAccent} size={18} />
          <Text style={[styles.buttonText, { color: c.onAccent }]}>{sharing ? 'Preparing…' : 'Share'}</Text>
        </PressableScale>
        <PressableScale onPress={onBreakdown} accessibilityRole="button" style={[styles.button, { backgroundColor: c.glassFill, borderColor: c.hairline, borderWidth: StyleSheet.hairlineWidth }]}>
          <Text style={[styles.buttonText, { color: c.textPrimary }]}>Full breakdown</Text>
        </PressableScale>
      </Animated.View>
    </>
  );
}

/** The artwork each card glows with. */
function cardArt(card: CreditCard, r: YearReview, theater: TheaterYear | undefined): string | null | undefined {
  const show = r.watched_shows?.[0];
  const second = r.watched_shows?.[1] ?? show;
  const movie = r.watched_movies?.[0];
  switch (card) {
    case 'time': case 'type': case 'topShow': return show?.backdrop_path ?? show?.poster_path ?? movie?.poster_path;
    case 'topShows': return second?.poster_path;
    case 'movies': return movie?.backdrop_path ?? movie?.poster_path;
    case 'bigScreen': return theater?.visits.find((v) => v.poster_path)?.poster_path;
    case 'taste': return r.watched_shows?.[2]?.poster_path ?? second?.poster_path ?? movie?.poster_path;
    case 'rhythm': return r.watched_shows?.[3]?.poster_path ?? movie?.poster_path ?? show?.poster_path;
    default: return null;
  }
}

export default function EndCreditsStory({ review: r, theater, onClose, onBreakdown }: {
  review: YearReview; theater?: TheaterYear; onClose: () => void; onBreakdown: () => void;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const still = usePrefersReducedMotion();
  const light = theme.name === 'light';
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const cards = useMemo(() => creditCards(r, theater?.stats?.visits ?? 0), [r, theater]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [screenReader, setScreenReader] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const shareRef = useRef<View>(null);
  const progress = useSharedValue(0);
  const held = useRef(false);
  const card = cards[Math.min(index, cards.length - 1)];
  const last = index >= cards.length - 1;
  const auto = !screenReader && !last;

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);

  const go = useCallback((delta: number) => {
    setIndex((i) => {
      const next = Math.max(0, Math.min(cards.length - 1, i + delta));
      if (next !== i && Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
      return next;
    });
  }, [cards.length]);

  const run = useCallback((from: number) => {
    progress.value = from;
    progress.value = withTiming(1, { duration: (1 - from) * CARD_MS, easing: Easing.linear }, (done) => {
      if (done) runOnJS(go)(1);
    });
  }, [progress, go]);

  useEffect(() => {
    cancelAnimation(progress);
    if (!auto) { progress.value = last ? 1 : 0; return; }
    if (!paused) run(0); else progress.value = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, auto]);

  useEffect(() => {
    if (!auto) return;
    if (paused) cancelAnimation(progress); else if (progress.value > 0 && progress.value < 1) run(progress.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const share = async () => {
    if (sharing || !shareRef.current) return;
    setSharing(true);
    let uri: string | undefined;
    try {
      if (!await Sharing.isAvailableAsync()) { setShareError('Sharing is not available on this device.'); return; }
      await postersReady();
      if (!shareRef.current) return; // closed while waiting
      uri = await captureRef(shareRef, { format: 'png', quality: 1, width: SHARE_W * 3, height: SHARE_H * 3 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `My ${r.year} End Credits on GLIX` });
    } catch (err) {
      setShareError(extractErrorMessage(err));
    } finally {
      if (uri) releaseCapture(uri);
      setSharing(false);
    }
  };

  const zone = (delta: number, label: string, flex: number) => (
    <Pressable style={{ flex }} accessibilityRole="button" accessibilityLabel={label}
      delayLongPress={220}
      onLongPress={() => { held.current = true; setPaused(true); }}
      onPressOut={() => { if (held.current) { held.current = false; setPaused(false); } }}
      onPress={() => go(delta)} />
  );
  const props: CardProps = { r, theater, c, still, light };
  const art = cardArt(card, r, theater);

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      {art && <Animated.View key={`art-${card}`} entering={still ? undefined : FadeIn.duration(600)} style={StyleSheet.absoluteFill} pointerEvents="none">
        <ArtworkWash path={art} artHeight={0} washHeight={height} />
        {/* Light: lift the wash toward paper so it reads as a tint, not a smudge. */}
        {light && <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(c.bg, 0.5) }]} />}
      </Animated.View>}
      <View style={[styles.zones, { top: insets.top + 56 }]}>{zone(-1, 'Previous card', 1)}{zone(1, 'Next card', 2)}</View>
      <View key={card} pointerEvents={card === 'finale' ? 'box-none' : 'none'}
        style={[styles.card, { paddingTop: insets.top + 76, paddingBottom: insets.bottom + 28 }]}>
        {card === 'intro' && <IntroCard {...props} />}
        {card === 'time' && <TimeCard {...props} />}
        {card === 'topShow' && <TopShowCard {...props} />}
        {card === 'topShows' && <TopShowsCard {...props} />}
        {card === 'movies' && <MoviesCard {...props} />}
        {card === 'bigScreen' && <BigScreenCard {...props} />}
        {card === 'taste' && <TasteCard {...props} />}
        {card === 'rhythm' && <RhythmCard {...props} />}
        {card === 'type' && <TypeCard {...props} />}
        {card === 'finale' && <FinaleCard {...props} shareRef={shareRef} onShare={share} onBreakdown={onBreakdown} sharing={sharing} />}
      </View>
      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.segments} pointerEvents="none">
          {cards.map((k, i) => (
            <View key={k} style={[styles.segment, { backgroundColor: c.trackRing }]}>
              {i < index ? <View style={[styles.segFill, { width: '100%', backgroundColor: c.textPrimary }]} />
                : i === index ? <Animated.View style={[styles.segFill, { backgroundColor: c.textPrimary }, fill]} /> : null}
            </View>
          ))}
        </View>
        <View style={styles.topRow}>
          <Text style={[styles.eyebrow, { color: c.accentInk }]}>{r.year} · END CREDITS{paused ? '  ❚❚' : ''}</Text>
          <PressableScale onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close End Credits" style={styles.closeBtn}>
            <X color={c.textPrimary} size={22} />
          </PressableScale>
        </View>
      </View>
      <Snackbar visible={!!shareError} message={shareError ?? ''} onDismiss={() => setShareError(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  zones: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  card: { flex: 1, paddingHorizontal: 24 },
  top: { position: 'absolute', left: 14, right: 14, gap: 10 },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  segFill: { height: '100%' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 2.2 },
  h: { fontSize: 27, fontWeight: '800', letterSpacing: -0.6, lineHeight: 32 },
  s: { fontSize: 15, lineHeight: 22, marginTop: 6 },
  small: { fontSize: 12, lineHeight: 17 },
  tiny: { fontSize: 10 },
  gapTop: { marginTop: 14 },
  flex: { flex: 1 },
  bottom: { marginTop: 'auto' },
  year: { fontSize: 124, fontWeight: '900', letterSpacing: -7, lineHeight: 124 },
  bigWrap: { marginTop: 8 },
  bigRow: { flexDirection: 'row', alignItems: 'flex-end' },
  mark: { borderRadius: 8, paddingHorizontal: 10, marginVertical: 2 },
  giantWrap: { marginVertical: 4 },
  typeWrap: { marginTop: 6 },
  big: { fontSize: 104, fontWeight: '900', letterSpacing: -5, lineHeight: 108, fontVariant: ['tabular-nums'] },
  bigUnit: { fontSize: 44, fontWeight: '900', marginBottom: 14, marginLeft: 2 },
  giant: { fontSize: 72, fontWeight: '900', letterSpacing: -3, lineHeight: 80 },
  pushDown: { marginTop: 'auto' },
  split: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fullH: { height: '100%' },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  poster: { borderRadius: 10 },
  reveal: { alignItems: 'center', justifyContent: 'center', height: 300, marginTop: 20 },
  halo: { position: 'absolute', width: 280, height: 280, borderRadius: 140, shadowOpacity: 0.5, shadowRadius: 40 },
  heroPoster: { width: 180, height: 270 },
  center: { alignItems: 'center', gap: 6, marginTop: 10 },
  centerText: { textAlign: 'center' },
  chip: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 7, marginTop: 6 },
  chipText: { fontSize: 12, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 7 },
  rank: { width: 30, fontSize: 30, fontWeight: '900', textAlign: 'center' },
  rankPoster: { width: 44, height: 66, borderRadius: 6 },
  rankTitle: { fontSize: 16, fontWeight: '700' },
  fan: { height: 240, marginTop: 18, alignItems: 'center' },
  fanItem: { position: 'absolute', top: 10 },
  fanPoster: { width: 124, height: 186 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  fact: { flexGrow: 1, flexBasis: '46%', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  factValue: { fontSize: 20, fontWeight: '800' },
  factLabel: { fontSize: 11, marginTop: 2 },
  ticket: { marginTop: 22, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', padding: 16, gap: 12 },
  posterRow: { flexDirection: 'row', gap: 6 },
  rowPoster: { flex: 1, aspectRatio: 2 / 3, borderRadius: 6 },
  ticketStats: { flexDirection: 'row', justifyContent: 'space-between' },
  genreRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 6 },
  genreName: { width: 92, fontSize: 13 },
  genreBar: { height: 12, borderRadius: 6 },
  months: { flexDirection: 'row', gap: 5, height: 150, marginTop: 20 },
  monthCol: { flex: 1, alignItems: 'center', gap: 6 },
  monthTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  monthBar: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4, minHeight: 2 },
  typeBlock: { marginTop: 44, gap: 4 },
  type: { fontSize: 46, fontWeight: '900', letterSpacing: -1.6, lineHeight: 50 },
  preview: { marginTop: 12, alignSelf: 'center', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 'auto' },
  button: { flex: 1, minHeight: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { fontSize: 15, fontWeight: '800' },
});
