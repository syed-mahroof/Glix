import type { CompletedShowInfo, WatchlistEntry } from '../store/watchStore';
import { hasAiredAt } from './dateFormat';

export function finishedSeason(before: WatchlistEntry | undefined, after: WatchlistEntry | null | undefined,
  changed: ReadonlySet<number>): CompletedShowInfo | null {
  if (!before || !after || before.active_rewatch || after.active_rewatch) return null;
  const { show } = after;
  const newlyWatched = new Set(before.show.episodes.filter(e => !e.is_watched && changed.has(e.tmdb_id)).map(e => e.tmdb_id));
  const seasons = new Set(show.episodes.filter(e => newlyWatched.has(e.tmdb_id) && e.is_watched).map(e => e.season_number));
  for (const number of seasons) {
    if (!number || show.next_episode_season_number === number) continue;
    // A returning show may have only this week's episodes cached.
    if (show.status !== 'ENDED' && show.status !== 'CANCELED' &&
        Math.max(show.total_seasons, show.next_episode_season_number ?? 0) <= number) continue;
    const episodes = show.episodes.filter(e => e.season_number === number);
    if (!episodes.every(e => e.is_watched)) continue;
    const minutes = episodes.every(e => e.runtime_minutes > 0)
      ? episodes.reduce((sum, e) => sum + e.runtime_minutes, 0) : null;
    return { showId: show.tmdb_id, title: show.title, posterPath: show.poster_path,
      season: { number, count: episodes.length, minutes, backdrop: show.backdrop_path } };
  }
  return null;
}

export function lastTime(entry: WatchlistEntry, now = Date.now()) {
  if (entry.active_rewatch || !entry.last_watched_at) return null;
  const days = Math.floor((now - Date.parse(entry.last_watched_at)) / 86400000);
  if (!(days >= 14)) return null;
  const { show } = entry;
  const episodes = show.episodes.filter(e => e.season_number > 0 && e.episode_number > 0)
    .sort((a, b) => a.season_number - b.season_number || a.episode_number - b.episode_number);
  const index = episodes.findIndex(e => !e.is_watched);
  if (index <= 0) return null;
  const next = episodes[index];
  if (!hasAiredAt(next.air_date, next.air_datetime, show.airs_time, show.airs_timezone)) return null;
  const season = episodes.filter(e => e.season_number === next.season_number);
  return { days, next, recaps: episodes.slice(Math.max(0, index - 3), index).reverse(),
    watched: season.filter(e => e.is_watched).length, total: season.length };
}
