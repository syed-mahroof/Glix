// client-mobile/lib/calendarDays.ts
// Upcoming > Calendar: what each day of a month holds. Days come from
// resolveDisplayDateIso, like the list and the grid, so the three views can
// never put one episode on two days.

import { buildMonthGrid, hasAiredAt, resolveDisplayDateIso, todayLocalIso } from './dateFormat';
import type { UpcomingItem } from './upcoming';
import { displayDay } from './upcomingLayout';
import type { WatchlistEntry } from '../store/watchStore';

export type CalendarItem = UpcomingItem & { watched: boolean; aired: boolean };

export interface CalendarDay {
  /** Not watched first, so the picture and the first row are what is left. */
  items: CalendarItem[];
  state: 'watched' | 'missed' | 'coming';
}

export interface CalendarMonth {
  /** Only the weeks that hold a day of the month; days outside it included. */
  weeks: string[][];
  days: Map<string, CalendarDay>;
  toCome: number;
  missed: number;
  /** Episodes with a date in the month. */
  dated: number;
}

/** A day's own date moved by whole days, as YYYY-MM-DD. */
export function shiftDay(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return todayLocalIso(new Date(y, m - 1, d + days));
}

export function calendarMonth(entries: WatchlistEntry[], year: number, month: number, now: Date): CalendarMonth {
  const weeks = buildMonthGrid(year, month)
    .filter((week) => week.some((d) => d.getMonth() === month))
    .map((week) => week.map((d) => todayLocalIso(d)));
  const first = weeks[0][0];
  const last = weeks[weeks.length - 1][6];
  // A library can hold tens of thousands of episodes. The network's own date
  // sits within a day or so of the viewer's, so only episodes near this month
  // are worth the time zone work.
  const from = shiftDay(first, -7);
  const to = shiftDay(last, 7);

  const days = new Map<string, CalendarDay>();
  const add = (item: CalendarItem, iso: string) => {
    if (iso < first || iso > last) return;
    const day = days.get(iso);
    if (day) day.items.push(item);
    else days.set(iso, { items: [item], state: 'coming' });
  };

  for (const { status, show } of entries) {
    if (status === 'ARCHIVED') continue;
    const base = {
      showTitle: show.title, posterPath: show.poster_path, backdropPath: show.backdrop_path, tmdbShowId: show.tmdb_id,
      airsTime: show.airs_time ?? null, airsTimezone: show.airs_timezone ?? null, airTimeSource: show.air_time_source,
    };
    const place = (date: string, dateTime: string | null, rest: Pick<CalendarItem, 'key' | 'episodeTitle' | 'seasonNumber' | 'episodeNumber' | 'episodeId' | 'watched'>) =>
      add({ ...base, ...rest, airDate: date, airDateTime: dateTime, aired: hasAiredAt(date, dateTime, show.airs_time, show.airs_timezone, now) },
        resolveDisplayDateIso(date, dateTime, show.airs_time, show.airs_timezone));

    let nextIsCached = false;
    for (const ep of show.episodes) {
      if (ep.season_number === show.next_episode_season_number && ep.episode_number === show.next_episode_number) nextIsCached = true;
      if (!ep.air_date || ep.air_date < from || ep.air_date > to) continue;
      place(ep.air_date, ep.air_datetime ?? null, {
        key: String(ep.tmdb_id), episodeTitle: ep.title, seasonNumber: ep.season_number, episodeNumber: ep.episode_number,
        episodeId: ep.tmdb_id, watched: ep.is_watched,
      });
    }
    // A premiere known only as a date, before its season is saved on the phone.
    const nextDate = show.next_episode_air_date;
    if (!nextIsCached && nextDate && nextDate >= from && nextDate <= to && show.next_episode_season_number != null && show.next_episode_number != null) {
      place(nextDate, show.next_episode_air_datetime ?? null, {
        key: `next-${show.tmdb_id}`, episodeTitle: show.next_episode_name || 'TBA', seasonNumber: show.next_episode_season_number,
        episodeNumber: show.next_episode_number, episodeId: null, watched: false,
      });
    }
  }

  let toCome = 0;
  let missed = 0;
  let dated = 0;
  const prefix = weeks[1][0].slice(0, 7); // the second week always starts inside the month
  for (const [iso, day] of days) {
    day.items.sort((a, b) => Number(a.watched) - Number(b.watched));
    day.state = day.items.every((i) => i.watched) ? 'watched' : day.items.some((i) => i.aired && !i.watched) ? 'missed' : 'coming';
    if (!iso.startsWith(prefix)) continue;
    for (const i of day.items) {
      dated += 1;
      if (!i.watched) i.aired ? (missed += 1) : (toCome += 1);
    }
  }
  return { weeks, days, toCome, missed, dated };
}

export interface ReleaseDay { iso: string; count: number }

/** Today and later, in order, each with the number of episodes still to watch. */
export function releaseDays(items: UpcomingItem[], now: Date): ReleaseDay[] {
  const today = todayLocalIso(now);
  const counts = new Map<string, number>();
  for (const item of items) {
    const iso = displayDay(item);
    if (iso >= today) counts.set(iso, (counts.get(iso) ?? 0) + 1);
  }
  return [...counts].map(([iso, count]) => ({ iso, count })).sort((a, b) => a.iso.localeCompare(b.iso));
}

export const nextReleaseDay = (days: ReleaseDay[], after: string): ReleaseDay | undefined => days.find((d) => d.iso > after);
