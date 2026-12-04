jest.mock('../lib/api', () => ({
  api: { get: jest.fn(), post: jest.fn() },
}));

import { buildUpcomingItems } from '../lib/upcoming';
import { filterUnwatchedEpisodeIds, type Episode, type WatchlistBuckets, type WatchlistEntry } from '../store/watchStore';

const ep = (tmdb_id: number, is_watched: boolean, extra: Partial<Episode> = {}): Episode => ({
  tmdb_id, show: 1, season_number: 1, episode_number: tmdb_id, title: `E${tmdb_id}`,
  air_date: null, air_datetime: null, runtime_minutes: 30, is_watched, ...extra,
});

const entry = (showId: number, episodes: Episode[], extra: Record<string, unknown> = {}): WatchlistEntry => ({
  id: showId, status: 'TO_WATCH', is_favorite: false, ignore_catchup: false,
  watched_episode_count: 0, aired_episode_count: episodes.length, progress_percentage: 0,
  last_watched_at: null, active_rewatch: null,
  show: {
    tmdb_id: showId, title: `Show ${showId}`, overview: '', poster_path: null, backdrop_path: null,
    first_air_date: null, status: 'RETURNING', vote_average: 0, total_seasons: 1,
    total_episodes: episodes.length, original_language: 'en', genres: [],
    next_episode_air_date: null, next_episode_season_number: null, next_episode_number: null,
    next_episode_name: null, episodes, ...extra,
  },
} as unknown as WatchlistEntry);

const page = (results: WatchlistEntry[]) => ({ results, count: results.length, next: null, previous: null } as unknown as WatchlistBuckets['to_watch']);

describe('filterUnwatchedEpisodeIds', () => {
  it('keeps unwatched and unknown ids, drops watched, first match wins across buckets', () => {
    const buckets: WatchlistBuckets = {
      to_watch: page([entry(1, [ep(10, false), ep(11, true)])]),
      // 10 appears again, watched, in a later bucket: the first match (unwatched) wins.
      up_to_date: page([entry(2, [ep(10, true), ep(20, true)])]),
      archived: page([entry(3, [ep(30, false)])]),
    };
    expect(filterUnwatchedEpisodeIds(buckets, [10, 11, 20, 30, 99])).toEqual([10, 30, 99]);
  });
});

describe('buildUpcomingItems ordering', () => {
  it('orders by resolved air instant, not by the raw date string', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const items = buildUpcomingItems([
      entry(1, [ep(1, false, { air_date: '2026-12-10', air_datetime: '2026-12-10T20:00:00Z' })]),
      entry(2, [ep(2, false, { air_date: '2026-12-10', air_datetime: '2026-12-10T08:00:00Z' })]),
      entry(3, [ep(3, false, { air_date: '2026-12-09', air_datetime: '2026-12-09T12:00:00Z' })]),
    ], now);
    expect(items.map((i) => i.episodeId)).toEqual([3, 2, 1]);
  });
});
