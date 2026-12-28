// What My Shows, My Movies and My Anime say about a title: its shelf, the bar
// of its seasons and the words on its card. Pure, so it is tested without a
// screen (__tests__/libraryShelves.test.ts).

import { isShowComplete, isShowFullyCovered, type Episode, type MovieWatchlistItem, type WatchlistEntry } from '../store/watchStore';
import { comingDay, hasAired, hasAiredAt, pad, resolveDisplayDateIso, watchedLabel } from './dateFormat';
import { pickNextEpisode } from './upcoming';

export type ShelfKey = 'watching' | 'notStarted' | 'caughtUp' | 'finished' | 'notOut' | 'stopped';

const SHELVES: [ShelfKey, string][] = [
  ['watching', 'Watching'],
  ['notStarted', 'Not started'],
  ['caughtUp', 'Caught up'],
  ['finished', 'Finished'],
  ['notOut', 'Not out yet'],
  ['stopped', 'Stopped'],
];

export function showShelf(entry: WatchlistEntry): ShelfKey {
  if (entry.status === 'ARCHIVED') return 'stopped';
  if (isShowComplete(entry)) return 'finished';
  // Nothing aired in our copy: only "not out" when the premiere is still ahead
  // or unknown. An older show whose episodes were never fetched is not.
  if (entry.aired_episode_count === 0 && !hasAired(entry.show.first_air_date)) return 'notOut';
  if (entry.watched_episode_count === 0) return 'notStarted';
  // Seasons that were never fetched must not make a show look caught up.
  if (entry.watched_episode_count >= entry.aired_episode_count && isShowFullyCovered(entry)) return 'caughtUp';
  return 'watching';
}

export interface SeasonBar { season: number; total: number; watched: number }

/** One piece per season, as long as its episodes. A season we have no episodes
 *  for is an empty piece of average length. */
export function seasonBars(entry: WatchlistEntry): SeasonBar[] {
  const seen = new Map<number, SeasonBar>();
  for (const ep of entry.show.episodes) {
    if (ep.season_number < 1) continue;
    const bar = seen.get(ep.season_number) ?? { season: ep.season_number, total: 0, watched: 0 };
    bar.total += 1;
    if (ep.is_watched) bar.watched += 1;
    seen.set(ep.season_number, bar);
  }
  const known = [...seen.values()];
  const average = known.length ? Math.max(1, Math.round(known.reduce((n, b) => n + b.total, 0) / known.length)) : 1;
  const last = Math.max(entry.show.total_seasons, ...seen.keys(), 1);
  return Array.from({ length: last }, (_, i) => seen.get(i + 1) ?? { season: i + 1, total: average, watched: 0 });
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "40h", or "45m" under an hour, over the watched episodes only. */
function timeSpent(episodes: Episode[]): string {
  const minutes = episodes.reduce((n, ep) => n + (ep.is_watched ? ep.runtime_minutes || 0 : 0), 0);
  if (minutes <= 0) return '';
  return minutes < 60 ? `${minutes}m` : `${Math.round(minutes / 60)}h`;
}

export interface ShowCard {
  shelf: ShelfKey;
  /** Under the name. */
  sub: string;
  /** Bottom left. */
  count: string;
  /** The episode to watch now, or null. */
  next: { id: number; label: string } | null;
  /** When the next one comes, for a show with nothing to watch now. */
  coming: string;
  /** Short line for the poster on a shelf. */
  short: string;
}

export function showCard(entry: WatchlistEntry, now: Date = new Date()): ShowCard {
  const { show, watched_episode_count: watched, aired_episode_count: aired } = entry;
  const shelf = showShelf(entry);
  const covered = isShowFullyCovered(entry);
  const seasons = show.total_seasons > 0 ? plural(show.total_seasons, 'season') : '';
  const left = Math.max(0, aired - watched);
  const said = (...parts: string[]) => parts.filter(Boolean).join(' · ');

  const episode = shelf === 'stopped' || shelf === 'finished' ? null : pickNextEpisode(entry);
  const out = !!episode && hasAiredAt(episode.air_date, episode.air_datetime, show.airs_time, show.airs_timezone, now);
  const next = episode && out
    ? { id: episode.tmdb_id, label: `S${pad(episode.season_number)} E${pad(episode.episode_number)}` }
    : null;
  const date = episode?.air_date
    ? resolveDisplayDateIso(episode.air_date, episode.air_datetime, show.airs_time, show.airs_timezone)
    : shelf === 'notOut' ? show.first_air_date : null;
  const coming = !out && date ? comingDay(date, now) : '';

  // Without every season we cannot say how many are left, so we don't.
  const base = { shelf, next, coming, count: covered ? `${watched} of ${aired}` : `${watched} watched` };
  const spent = timeSpent(show.episodes);
  switch (shelf) {
    case 'watching':
      return { ...base, sub: said(seasons, covered && left > 0 ? `${left} left` : ''), short: covered && left > 0 ? `${left} left` : `${watched} watched` };
    case 'notStarted':
      return { ...base, sub: said(seasons, 'Not started'), count: covered ? plural(aired, 'episode') : '', short: seasons || 'Not started' };
    case 'caughtUp':
      return { ...base, sub: said('Caught up', seasons), short: coming || 'Caught up' };
    case 'finished':
      return { ...base, sub: said('Finished', spent && `${spent} with this show`), count: plural(watched, 'episode'), short: spent || 'Finished' };
    case 'notOut':
      return { ...base, sub: 'New show', count: '', coming: coming ? `Starts ${coming}` : 'No date yet', short: coming || 'No date yet' };
    default:
      return { ...base, sub: said('Stopped', seasons), short: `${watched} watched` };
  }
}

export function formatRuntime(minutes: number): string {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h}h`, m && `${m}m`].filter(Boolean).join(' ');
}

/** The lime line on a ticket: where it was seen, and how often. */
export function seenLine(item: MovieWatchlistItem): string {
  const times = item.rewatch_count > 0
    ? `seen ${item.rewatch_count === 1 ? 'twice' : `${item.rewatch_count + 1} times`}`
    : '';
  // null or undefined: no visit. "": a visit without a format.
  const place = item.theater_format == null ? '' : item.theater_format || 'In theaters';
  if (place) return times ? `${place} · ${times}` : place;
  return times && `S${times.slice(1)}`;
}

export const movieSeenOn = (item: MovieWatchlistItem, now?: Date) => watchedLabel(item.watched_at, now);

export type ShowFilter = 'ALL' | 'TO_WATCH' | 'LAST_WATCHED' | 'ENDED';
export type MovieFilter = 'ALL' | 'WATCH_NEXT' | 'WATCHED' | 'LAST_WATCHED';

const newestFirst = (a?: string | null, b?: string | null) => (b ?? '').localeCompare(a ?? '');

/** The list of My Shows, or of My Anime's shows. */
export function filterShows(entries: WatchlistEntry[], filter: ShowFilter, language: string | null, query: string): WatchlistEntry[] {
  const words = query.trim().toLowerCase();
  const result = entries.filter((e) =>
    (filter !== 'TO_WATCH' || (e.status === 'TO_WATCH' && e.show.status !== 'ENDED')) &&
    (filter !== 'ENDED' || e.show.status === 'ENDED') &&
    (!language || e.show.original_language === language) &&
    (!words || e.show.title.toLowerCase().includes(words)));
  // Never-watched shows sink to the bottom.
  return filter === 'LAST_WATCHED' ? result.sort((a, b) => newestFirst(a.last_watched_at, b.last_watched_at)) : result;
}

/** The list of My Movies, or of My Anime's movies. Last Watched holds only
 *  watched movies, by the date their ticket shows. */
export function filterMovies(items: MovieWatchlistItem[], filter: MovieFilter, language: string | null, query: string): MovieWatchlistItem[] {
  const words = query.trim().toLowerCase();
  const result = items.filter((i) =>
    (filter === 'ALL' || i.movie.is_watched === (filter !== 'WATCH_NEXT')) &&
    (!language || i.movie.original_language === language) &&
    (!words || i.movie.title.toLowerCase().includes(words)));
  return filter === 'LAST_WATCHED' ? result.sort((a, b) => newestFirst(a.watched_at ?? a.updated_at, b.watched_at ?? b.updated_at)) : result;
}

/** The languages of these titles, for the language filter. */
export const languagesOf = (titles: { original_language?: string | null }[]): string[] =>
  [...new Set(titles.map((t) => t.original_language).filter((l): l is string => !!l))].sort();

export interface Shelf<T> { key: string; title: string; items: T[] }

/** Last Watched is one order over everything, so it stays one shelf. */
const oneShelf = <T,>(items: T[]): Shelf<T>[] => [{ key: 'last', title: 'Last watched', items }];

export function showShelves(entries: WatchlistEntry[], filter: ShowFilter = 'ALL'): Shelf<WatchlistEntry>[] {
  if (filter === 'LAST_WATCHED') return oneShelf(entries);
  const by = new Map<ShelfKey, WatchlistEntry[]>();
  for (const entry of entries) {
    const key = showShelf(entry);
    by.set(key, [...(by.get(key) ?? []), entry]);
  }
  return SHELVES.map(([key, title]) => ({ key, title, items: by.get(key) ?? [] }));
}

export function movieShelves(items: MovieWatchlistItem[], filter: MovieFilter = 'ALL'): Shelf<MovieWatchlistItem>[] {
  if (filter === 'LAST_WATCHED') return oneShelf(items);
  return [
    { key: 'next', title: 'Watch next', items: items.filter((i) => !i.movie.is_watched) },
    { key: 'seen', title: 'Watched', items: items.filter((i) => i.movie.is_watched) },
  ];
}

export type ShelfRow<T> =
  | { kind: 'head'; key: string; title: string; count: number }
  | { kind: 'row'; key: string; items: T[] };

/** Shelves as list rows of three posters. Empty shelves are left out. */
export function shelfRows<T>(shelves: Shelf<T>[]): ShelfRow<T>[] {
  const rows: ShelfRow<T>[] = [];
  for (const { key, title, items } of shelves) {
    if (!items.length) continue;
    rows.push({ kind: 'head', key, title, count: items.length });
    for (let i = 0; i < items.length; i += 3) rows.push({ kind: 'row', key: `${key}-${i}`, items: items.slice(i, i + 3) });
  }
  return rows;
}
