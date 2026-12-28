// The Watch List row's season strip as data. Packed into one short string so
// ShowRow's memo() still compares by value: a fresh array per row would
// re-render every visible row on every tick.

import type { Episode } from '../store/watchStore';
import { todayLocalIso } from './dateFormat';

/** w = watched, a = aired and unwatched, u = not aired (or undated). */
export interface ReelChip { number: number; state: 'w' | 'a' | 'u' }

/** Chips kept before the current one, so quick taps never slide past the edge. */
export const REEL_BEFORE = 3;
// Enough for a tablet-wide row. A season can hold 500+ episodes.
const REEL_AFTER = 20;

export function episodeReel(episodes: Episode[], current: Episode, now: Date = new Date()): { reel: string; reelIndex: number } {
  const season = episodes.filter((ep) => ep.season_number === current.season_number);
  const reelIndex = Math.max(0, season.findIndex((ep) => ep.tmdb_id === current.tmdb_id));
  const today = todayLocalIso(now);
  // Date-only on purpose: these chips are a picture. The row's own check uses
  // the exact air time.
  const reel = season
    .slice(Math.max(0, reelIndex - REEL_BEFORE), reelIndex + REEL_AFTER + 1)
    .map((ep) => `${ep.episode_number}${ep.is_watched ? 'w' : ep.air_date && ep.air_date <= today ? 'a' : 'u'}`)
    .join(',');
  return { reel, reelIndex };
}

export function parseReel(reel: string): ReelChip[] {
  return reel.split(',').filter(Boolean).map((token) => ({
    number: parseInt(token, 10),
    state: token.slice(-1) as ReelChip['state'],
  }));
}
