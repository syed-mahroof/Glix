// client-mobile/lib/endCredits.ts
// End Credits: Glix's year-end story recap (spec:
// docs/superpowers/specs/2026-12-02-end-credits-design.md). Pure logic only —
// the seasonal window, prime time, the watcher archetype and which story
// cards have something to say. Nothing here knows a fixed year: every
// December it opens for that year, and 1–15 January it replays the year just
// finished, then it is gone until next December.

import type { YearReview } from '../store/watchStore';

/** Last January day the previous year's End Credits are still offered. */
export const LAST_JANUARY_DAY = 15;

/** The year whose End Credits are in season on `now` (device local time), or
 *  null outside 1 Dec – 15 Jan. */
export function endCreditsYear(now: Date): number | null {
  if (now.getMonth() === 11) return now.getFullYear();
  if (now.getMonth() === 0 && now.getDate() <= LAST_JANUARY_DAY) return now.getFullYear() - 1;
  return null;
}

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

/** The local hour with the most watches ("10 pm"), earliest on a tie. */
export function primeTime(hourCounts: number[] | undefined): string | null {
  if (!hourCounts?.some((n) => n > 0)) return null;
  return hourLabel(hourCounts.indexOf(Math.max(...hourCounts)));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** 214 → "8 days and 22 hours". */
export function daysAndHours(hours: number): string {
  const total = Math.round(hours);
  const days = Math.floor(total / 24);
  const rest = total % 24;
  if (!days) return plural(rest, 'hour');
  return rest ? `${plural(days, 'day')} and ${plural(rest, 'hour')}` : plural(days, 'day');
}

export interface WatcherType {
  key: 'night' | 'rewatch' | 'cinephile' | 'binge' | 'completionist' | 'explorer' | 'steady';
  title: string;
  blurb: string;
  facts: string[];
}

const LATE_HOURS = [22, 23, 0, 1, 2, 3];

/** First archetype whose rule fits, in this order, plus three facts that
 *  back it up. Thresholds are deliberately simple and readable. */
export function watcherType(r: YearReview): WatcherType {
  const episodes = r.episodes_watched;
  const movies = r.movies_watched ?? 0;
  const total = episodes + movies;
  const rewatches = (r.episode_rewatches ?? 0) + (r.movie_rewatches ?? 0);
  const activeDays = r.active_days ?? 0;
  const perDay = activeDays ? episodes / activeDays : 0;
  const hours = r.hour_counts ?? [];
  const logged = hours.reduce((a, b) => a + b, 0);
  const late = LATE_HOURS.reduce((a, h) => a + (hours[h] ?? 0), 0);
  const titles = (r.unique_shows ?? 0) + (r.unique_movies ?? 0);

  const [key, title, blurb]: [WatcherType['key'], string, string] =
    logged >= 10 && late / logged >= 0.4 ? ['night', 'The Night Owl', 'When the house goes quiet, your screen lights up.']
    : total >= 10 && rewatches / total >= 0.25 ? ['rewatch', 'The Comfort Rewatcher', 'You know what you love, and you keep going back to it.']
    : movies >= 10 && (r.movie_hours ?? 0) >= (r.series_hours ?? 0) ? ['cinephile', 'The Cinephile', 'Lights down, phone away, one story start to finish.']
    : episodes >= 20 && perDay >= 4 ? ['binge', 'The Binge Voyager', "Once a show grabs you, you don't let go."]
    : r.shows_finished >= 3 ? ['completionist', 'The Completionist', 'You finish what you start. Every last episode.']
    : titles >= 25 ? ['explorer', 'The Explorer', 'Always something new. Your watchlist is a passport.']
    : ['steady', 'The Steady Viewer', 'A little, often. You made room for stories all year.'];

  const facts = [
    episodes > 0 ? `${plural(Math.max(1, Math.round(perDay)), 'episode')} per watch day` : null,
    r.shows_finished > 0 ? `${r.shows_finished} series finished` : null,
    rewatches > 0 ? `1 in ${Math.round(total / rewatches)} watches a rewatch` : null,
    r.longest_streak > 1 ? `${r.longest_streak}-day streak` : null,
    titles > 0 ? `${plural(titles, 'title')} watched` : null,
    `${plural(activeDays, 'active day')}`,
  ].filter((f): f is string => !!f).slice(0, 3);
  return { key, title, blurb, facts };
}

export type CreditCard = 'intro' | 'time' | 'topShow' | 'topShows' | 'movies' | 'bigScreen' | 'taste' | 'rhythm' | 'type' | 'finale';

/** The story, minus any card that would have nothing to show. Empty when the
 *  year has no watches at all (no End Credits to roll). */
export function creditCards(r: YearReview, theaterVisits: number): CreditCard[] {
  if (r.episodes_watched + (r.movies_watched ?? 0) === 0) return [];
  const shows = r.watched_shows ?? [];
  const cards: (CreditCard | false)[] = [
    'intro', 'time',
    shows.length > 0 && 'topShow',
    shows.length > 1 && 'topShows',
    (r.movies_watched ?? 0) > 0 && !!r.watched_movies?.length && 'movies',
    theaterVisits > 0 && 'bigScreen',
    r.top_genres.length > 0 && 'taste',
    'rhythm', 'type', 'finale',
  ];
  return cards.filter((c): c is CreditCard => !!c);
}
