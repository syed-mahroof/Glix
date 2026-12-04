import type { Episode } from '../store/watchStore';
import { resolveAirInstant } from './dateFormat';

/** What the user plans to watch. Season 0 (specials) is never included. */
export interface WatchChoice {
  key: 'next' | 'left' | 'whole' | 'season';
  season: number | null;
  /** In watch order (season, then episode). */
  episodes: Episode[];
  /** Episodes of seasons not cached yet (total_episodes − cached): counted as
   *  already aired, at the average runtime. */
  extra: number;
  /** Counts episodes the user has already watched. */
  rewatch: boolean;
  averageRuntime: number;
}

/** minutes per watch day, and which days (Monday first). */
export interface WatchPace {
  minutes: number;
  days: boolean[];
}

export interface AirSlot {
  airsTime?: string | null;
  airsTimezone?: string | null;
}

export interface WatchPlan {
  episodes: number;
  minutes: number;
  /** Episodes whose runtime is the average, not their own. */
  estimated: number;
  /** Episodes with no air date yet: not in the plan. */
  undated: number;
  watchDays: number;
  /** Local midnight of the last watch day; null if the plan is empty or
   *  more than MAX_DAYS away. */
  finish: Date | null;
  /** The day everything already out is watched, when more is still to air. */
  caughtUp: Date | null;
  upcoming: number;
  lastAirs: Date | null;
}

const MAX_DAYS = 365 * 30;
const hasRuntime = (e: Episode) => Number.isFinite(e.runtime_minutes) && e.runtime_minutes > 0;

function regularEpisodes(episodes: Episode[]): Episode[] {
  const unique = new Map<number, Episode>();
  for (const e of episodes) if (e.season_number > 0) unique.set(e.tmdb_id, e);
  return [...unique.values()].sort((a, b) => a.season_number - b.season_number || a.episode_number - b.episode_number);
}

/** The choices worth showing, first = the default. Rows that would repeat
 *  another row are left out. `season` picks the One season row's season. */
export function watchChoices(all: Episode[], totalEpisodes: number, season?: number, fallbackRuntime = 45): WatchChoice[] {
  const episodes = regularEpisodes(all);
  const timed = episodes.filter(hasRuntime);
  const averageRuntime = timed.length ? Math.max(1, Math.round(timed.reduce((sum, e) => sum + e.runtime_minutes, 0) / timed.length)) : fallbackRuntime;
  const extra = Math.max(0, (totalEpisodes || 0) - episodes.length);
  const unwatched = episodes.filter((e) => !e.is_watched);
  const seasons = [...new Set(episodes.map((e) => e.season_number))];
  const make = (key: WatchChoice['key'], list: Episode[], extraCount: number, n: number | null, rewatch: boolean): WatchChoice =>
    ({ key, season: n, episodes: list, extra: extraCount, rewatch, averageRuntime });

  const choices: WatchChoice[] = [];
  const nextSeason = unwatched[0]?.season_number ?? null;
  const next = nextSeason === null ? null : unwatched.filter((e) => e.season_number === nextSeason);
  if (next) choices.push(make('next', next, 0, nextSeason, false));
  if ((unwatched.length || extra) && !(next && next.length === unwatched.length && !extra)) choices.push(make('left', unwatched, extra, null, false));
  if (episodes.length || extra) choices.push(make('whole', episodes, extra, null, episodes.length > unwatched.length));
  if (seasons.length > 1) {
    // Default to a season the Up next row doesn't already cover: the one after it, else the first.
    const pick = season !== undefined && seasons.includes(season) ? season : seasons.find((n) => nextSeason !== null && n > nextSeason) ?? seasons.find((n) => n !== nextSeason) ?? seasons[0];
    const inSeason = episodes.filter((e) => e.season_number === pick);
    const left = inSeason.filter((e) => !e.is_watched);
    choices.push(make('season', left.length ? left : inSeason, 0, pick, !left.length));
  }
  return choices;
}

/** Day-by-day plan: each watch day spends `pace.minutes` on episodes in
 *  order (one can run over into the next day), but only on episodes that
 *  air by the end of that day — so a season still airing finishes no
 *  earlier than its last episode. */
export function planWatch(choice: WatchChoice, pace: WatchPace, slot: AirSlot = {}, now = new Date()): WatchPlan | null {
  if (!Number.isFinite(pace.minutes) || pace.minutes < 1 || pace.minutes > 1440 || !pace.days.some(Boolean)) return null;
  const items: { minutes: number; at: number }[] = Array.from({ length: choice.extra }, () => ({ minutes: choice.averageRuntime, at: -Infinity }));
  let undated = 0;
  let estimated = choice.extra;
  for (const e of choice.episodes) {
    if (!e.air_date) { undated += 1; continue; }
    if (!hasRuntime(e)) estimated += 1;
    items.push({ minutes: hasRuntime(e) ? e.runtime_minutes : choice.averageRuntime, at: resolveAirInstant(e.air_date, e.air_datetime, slot.airsTime, slot.airsTimezone).getTime() });
  }
  const nowMs = now.getTime();
  const out = items.filter((x) => x.at <= nowMs).length;
  const lastAt = items.reduce((max, x) => Math.max(max, x.at), -Infinity);

  let i = 0;
  let carry = 0;
  let watchDays = 0;
  let finish: Date | null = null;
  let caughtUp: Date | null = null;
  for (let n = 0; n < MAX_DAYS && i < items.length; n++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    if (!pace.days[(day.getDay() + 6) % 7]) continue;
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n + 1).getTime();
    let left = pace.minutes;
    let watched = false;
    while (i < items.length && items[i].at < end && left > 0) {
      const take = Math.min(items[i].minutes - carry, left);
      left -= take;
      carry += take;
      watched = true;
      if (carry >= items[i].minutes) { i += 1; carry = 0; }
    }
    if (!watched) continue;
    watchDays += 1;
    finish = day;
    if (!caughtUp && out && out < items.length && i >= out) caughtUp = day;
  }
  return {
    episodes: items.length,
    minutes: items.reduce((sum, x) => sum + x.minutes, 0),
    estimated,
    undated,
    watchDays,
    finish: i < items.length ? null : finish,
    caughtUp,
    upcoming: items.length - out,
    lastAirs: lastAt > nowMs ? new Date(lastAt) : null,
  };
}

/** Per-season flags for the season chips: all watched, and still airing. */
export function seasonSummaries(all: Episode[], slot: AirSlot = {}, now = new Date()) {
  const bySeason = new Map<number, { season: number; finished: boolean; airing: boolean }>();
  for (const e of regularEpisodes(all)) {
    const s = bySeason.get(e.season_number) ?? { season: e.season_number, finished: true, airing: false };
    if (!e.is_watched) s.finished = false;
    if (e.air_date && resolveAirInstant(e.air_date, e.air_datetime, slot.airsTime, slot.airsTimezone).getTime() > now.getTime()) s.airing = true;
    bySeason.set(e.season_number, s);
  }
  return [...bySeason.values()];
}

export function formatWatchMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = Math.round(minutes % 60);
  return hours ? `${hours}h${remainder ? ` ${remainder}m` : ''}` : `${remainder}m`;
}
