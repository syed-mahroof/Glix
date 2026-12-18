// What a held item says in the End Credits editions (pure). Each edition words and draws it its own way.
import { hourLabel, plural } from './endCredits';
import type { TheaterYear } from '../store/listsStore';
import type { TopShow, YearReview, YearReviewTitle } from '../store/watchStore';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Mar 3" (or "March 3"); null without a real date. The dates are plain days, so no time zone is involved. */
export function dayOf(iso?: string | null, long = false): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? ''), name = m && MONTH_NAMES[+m[2] - 1];
  return name ? `${long ? name : name.slice(0, 3)} ${+m[3]}` : null;
}
function span(t: YearReviewTitle | undefined, long: boolean): string | null {
  const a = dayOf(t?.first_watched, long), b = dayOf(t?.last_watched, long);
  return a && b && a !== b ? `${a} ${long ? 'to' : '→'} ${b}` : a ?? b;
}
/** 138 -> "2 h 18 min", 120 -> "2 h", 45 -> "45 min". */
export function hm(min: number): string {
  const n = Math.round(min), h = Math.floor(n / 60), m = n % 60;
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}

export interface ShowFact { id: number; title: string; poster: string | null; hours: number | null; episodes: number; dates: string | null; longDates: string | null }
export function showFact(r: YearReview, s: TopShow): ShowFact {
  const t = (r.watched_shows ?? []).find((x) => x.tmdb_id === s.tmdb_id);
  return {
    id: s.tmdb_id, title: s.title, poster: s.poster_path ?? t?.poster_path ?? null, hours: Math.round((t?.minutes_watched ?? 0) / 60) || null,
    episodes: t?.episodes_watched ?? s.episodes_watched, dates: span(t, false), longDates: span(t, true),
  };
}

/** `minutes` is ONE viewing (0 when unknown): the API adds up every viewing. `length` is "2 h 49 min", or "2 h 49 min × 2" when watched twice, which is why a list can show double the hours. */
export interface FilmFact { id: number; title: string; poster: string | null; minutes: number; length: string | null; dates: string | null; longDates: string | null }
export function filmFact(t: YearReviewTitle): FilmFact {
  const times = Math.max(1, t.watches || 1), minutes = Math.round((t.minutes_watched || 0) / times);
  return { id: t.tmdb_id, title: t.title, poster: t.poster_path, minutes, length: minutes ? `${hm(minutes)}${times > 1 ? ` × ${times}` : ''}` : null, dates: span(t, false), longDates: span(t, true) };
}

/** The first 5 genres: share of those 5, and plays (the API counts every episode and film watched, not titles). */
export interface GenreFact { genre: string; pct: number; plays: number }
export function genreFacts(r: YearReview): GenreFact[] {
  const top = r.top_genres.slice(0, 5), sum = top.reduce((a, g) => a + g.count, 0);
  return sum > 0 ? top.map((g) => ({ genre: g.genre, pct: Math.round((g.count / sum) * 100), plays: g.count })) : [];
}

export interface MonthFact { name: string; hours: number; episodes: number; movies: number }
/** January to December, or null when no month has any time. */
export function monthFacts(r: YearReview): MonthFact[] | null {
  const out = MONTH_NAMES.map((name, i) => {
    const m = r.months?.find((x) => x.month === i + 1);
    return { name, hours: Math.round(((m?.series_minutes ?? 0) + (m?.movie_minutes ?? 0)) / 60), episodes: m?.episodes ?? 0, movies: m?.movies ?? 0 };
  });
  return out.some((m) => m.hours > 0) ? out : null;
}

export function peakHour(r: YearReview): { label: string; plays: number } | null {
  const h = r.hour_counts ?? [], plays = Math.max(0, ...h);
  return plays ? { label: hourLabel(h.indexOf(plays)), plays } : null;
}
/** Average minutes per active day, or null. */
export const minutesPerDay = (r: YearReview): number | null =>
  Math.round(r.active_days ? r.minutes_per_active_day ?? (r.minutes_watched ?? r.hours_watched * 60) / r.active_days : 0) || null;

/** Cinema trips per month, January to December, or null when none is dated. */
export function tripMonths(theater?: TheaterYear): { name: string; trips: number }[] | null {
  const by = theater?.stats?.by_month ?? [];
  return by.some((n) => n > 0) ? MONTH_NAMES.map((name, i) => ({ name, trips: by[i] ?? 0 })) : null;
}
export const minutesPerTrip = (theater?: TheaterYear): number | null =>
  Math.round(theater?.stats?.visits ? (theater.stats.minutes || 0) / theater.stats.visits : 0) || null;

/** "58 hours, 87 episodes, 2 films": only the parts that are not zero. */
export const monthText = (m: MonthFact, sep = ' · '): string =>
  [m.hours && plural(m.hours, 'hour'), m.episodes && plural(m.episodes, 'episode'), m.movies && plural(m.movies, 'film')].filter(Boolean).join(sep);
export const showText = (s: ShowFact, sep = ' · '): string =>
  [s.hours && plural(s.hours, 'hour'), s.episodes && plural(s.episodes, 'episode')].filter(Boolean).join(sep);
