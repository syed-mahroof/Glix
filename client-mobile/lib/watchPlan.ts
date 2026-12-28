import type { Episode } from '../store/watchStore';
import { resolveAirInstant } from './dateFormat';

/** What the user plans to watch. Season 0 (specials) is never included. */
export interface WatchChoice {
  key: 'next' | 'left' | 'whole' | 'season';
  season: number | null;
  /** In watch order (season, then episode). */
  episodes: Episode[];
  /** Episodes outside the cached catalogue, with unknown release dates. */
  extra: number;
  /** Counts episodes the user has already watched. */
  rewatch: boolean;
  averageRuntime: number;
}

export type WatchPaceMode = 'time' | 'episodes';

/** New fields are optional for saved time-only plans. Days are Monday first. */
export interface WatchPace {
  minutes: number;
  days: boolean[];
  mode?: WatchPaceMode;
  episodes?: number;
}

export const WATCH_MINUTE_STEP = 15;
export const MAX_WATCH_MINUTES = 480;
export const MAX_WATCH_EPISODES = 24;
const DEFAULT_WATCH_EPISODES = 2;

export function normalizeWatchPace(pace?: WatchPace): Required<WatchPace> {
  const { mode, minutes = 60, episodes = DEFAULT_WATCH_EPISODES, days } = pace ?? {};
  return {
    mode: mode === 'episodes' ? 'episodes' : 'time',
    minutes: Number.isInteger(minutes) && minutes >= WATCH_MINUTE_STEP && minutes <= MAX_WATCH_MINUTES ? minutes : 60,
    episodes: Number.isInteger(episodes) && episodes >= 1 && episodes <= MAX_WATCH_EPISODES ? episodes : DEFAULT_WATCH_EPISODES,
    days: Array.isArray(days) && days.length === 7 && days.every((day) => typeof day === 'boolean') && days.some(Boolean)
      ? days : Array<boolean>(7).fill(true),
  };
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
  /** Episodes that cannot be scheduled without a release date. */
  undated: number;
  watchDays: number;
  /** Local midnight of the last watch day, if the entire scope can be scheduled. */
  finish: Date | null;
  /** The day everything already out is watched, when more is still to air. */
  caughtUp: Date | null;
  available: number;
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
export function watchChoices(all: Episode[], totalEpisodes: number, season?: number, totalSeasons?: number): WatchChoice[] {
  const episodes = regularEpisodes(all);
  const timed = episodes.filter(hasRuntime);
  const averageRuntime = timed.length ? Math.max(1, Math.round(timed.reduce((sum, e) => sum + e.runtime_minutes, 0) / timed.length)) : 45;
  const extra = Math.max(0, (totalEpisodes || 0) - episodes.length);
  const unwatched = episodes.filter((e) => !e.is_watched);
  const seasons = [...new Set(episodes.map((e) => e.season_number))];
  const make = (key: WatchChoice['key'], list: Episode[], extraCount: number, n: number | null, rewatch: boolean): WatchChoice =>
    ({ key, season: n, episodes: list, extra: extraCount, rewatch, averageRuntime });

  const choices: WatchChoice[] = [];
  const nextSeason = unwatched[0]?.season_number ?? null;
  const next = nextSeason === null ? null : unwatched.filter((e) => e.season_number === nextSeason);
  const nextExtra = totalSeasons === 1 ? extra : 0;
  if (next) choices.push(make('next', next, nextExtra, nextSeason, false));
  if ((unwatched.length || extra) && !(next && next.length === unwatched.length && extra === nextExtra)) choices.push(make('left', unwatched, extra, null, false));
  if (episodes.length || extra) choices.push(make('whole', episodes, extra, null, episodes.length > unwatched.length));
  const validSeason = season !== undefined && (seasons.includes(season) || (season > 0 && season <= (totalSeasons ?? 0)));
  if (seasons.length > 1 || validSeason) {
    // Default to a season the Up next row doesn't already cover: the one after it, else the first.
    const pick = validSeason ? season : seasons.find((n) => nextSeason !== null && n > nextSeason) ?? seasons.find((n) => n !== nextSeason) ?? seasons[0];
    const inSeason = episodes.filter((e) => e.season_number === pick);
    const left = inSeason.filter((e) => !e.is_watched);
    const rewatch = inSeason.length > 0 && !left.length && !nextExtra;
    choices.push(make('season', rewatch ? inSeason : left, nextExtra, pick, rewatch));
  }
  return choices;
}

/** Spend each watch day's budget in episode order after releases. Only
 *  time-based plans can carry a partial episode across watch days. */
export function planWatch(choice: WatchChoice, pace: WatchPace, slot: AirSlot = {}, now = new Date()): WatchPlan | null {
  const countEpisodes = pace.mode === 'episodes';
  const budget = countEpisodes ? pace.episodes ?? DEFAULT_WATCH_EPISODES : pace.minutes;
  const validBudget = countEpisodes ? Number.isInteger(budget) && budget <= MAX_WATCH_EPISODES : Number.isFinite(budget) && budget <= 1440;
  if (!validBudget || budget < 1 || !pace.days.some(Boolean)) return null;
  const items: { cost: number; at: number }[] = [];
  let minutes = choice.extra * choice.averageRuntime;
  let undated = choice.extra;
  let estimated = choice.extra;
  for (const e of choice.episodes) {
    const knownRuntime = hasRuntime(e);
    const runtime = knownRuntime ? e.runtime_minutes : choice.averageRuntime;
    minutes += runtime;
    if (!knownRuntime) estimated += 1;
    const at = resolveAirInstant(e.air_date ?? '', e.air_datetime, slot.airsTime, slot.airsTimezone).getTime();
    if (!Number.isFinite(at)) { undated += 1; continue; }
    items.push({ cost: countEpisodes ? 1 : runtime, at });
  }
  const nowMs = now.getTime();
  const available = items.filter((x) => x.at <= nowMs).length;
  const upcoming = items.length - available;
  const lastAt = items.reduce((max, x) => Math.max(max, x.at), -Infinity);

  let i = 0;
  let carry = 0;
  let watchDays = 0;
  let finish: Date | null = null;
  let caughtUp: Date | null = null;
  let availableLeft = available;
  for (let n = 0; n < MAX_DAYS && i < items.length; n++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    if (!pace.days[(day.getDay() + 6) % 7]) continue;
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n + 1).getTime();
    let left = budget;
    while (i < items.length && items[i].at < end && left > 0) {
      const remaining = items[i].cost - carry;
      const take = Math.min(remaining, left);
      left -= take;
      if (take < remaining) {
        carry += take;
      } else {
        if (items[i].at <= nowMs) availableLeft -= 1;
        i += 1;
        carry = 0;
      }
    }
    if (left === budget) continue;
    watchDays += 1;
    finish = day;
    if (!caughtUp && available && !availableLeft && (upcoming || undated)) caughtUp = day;
  }
  return {
    episodes: items.length + undated,
    minutes,
    estimated,
    undated,
    watchDays,
    finish: undated || i < items.length ? null : finish,
    caughtUp,
    available,
    upcoming,
    lastAirs: lastAt > nowMs ? new Date(lastAt) : null,
  };
}

/** Per-season flags for the season chips: all watched, and still airing. */
export function seasonSummaries(all: Episode[], slot: AirSlot = {}, now = new Date()) {
  const bySeason = new Map<number, { season: number; finished: boolean; airing: boolean }>();
  for (const e of regularEpisodes(all)) {
    const s = bySeason.get(e.season_number) ?? { season: e.season_number, finished: true, airing: false };
    if (!e.is_watched) s.finished = false;
    if (resolveAirInstant(e.air_date ?? '', e.air_datetime, slot.airsTime, slot.airsTimezone).getTime() > now.getTime()) s.airing = true;
    bySeason.set(e.season_number, s);
  }
  return [...bySeason.values()];
}

export function formatWatchMinutes(minutes: number): string {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return hours ? `${hours}h${remainder ? ` ${remainder}m` : ''}` : `${remainder}m`;
}
