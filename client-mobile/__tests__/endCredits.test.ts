import { creditCards, daysAndHours, endCreditsYear, primeTime, watcherType } from '../lib/endCredits';
import type { YearReview } from '../store/watchStore';

const base: YearReview = {
  year: 2026, hours_watched: 214, episodes_watched: 186, shows_finished: 1, most_watched_show: null,
  favorite_genre: 'Drama', favorite_actor: null, longest_streak: 12, biggest_month: 'March', biggest_week: null,
  top_shows: [], top_genres: [{ genre: 'Drama', count: 40 }], series_hours: 171, movie_hours: 43,
  movies_watched: 23, episode_rewatches: 5, movie_rewatches: 4, unique_shows: 14, unique_movies: 19,
  active_days: 142, hour_counts: Array(24).fill(0),
  watched_shows: [
    { tmdb_id: 1, title: 'A', poster_path: null, episodes_watched: 62, media_type: 'tv', minutes_watched: 3060, watches: 62, rewatches: 0, first_watched: '2026-01-04', last_watched: '2026-03-19', rating: null },
    { tmdb_id: 2, title: 'B', poster_path: null, episodes_watched: 16, media_type: 'tv', minutes_watched: 960, watches: 16, rewatches: 0, first_watched: '2026-04-01', last_watched: '2026-04-20', rating: null },
  ],
  watched_movies: [
    { tmdb_id: 3, title: 'C', poster_path: null, episodes_watched: 0, media_type: 'movie', minutes_watched: 166, watches: 1, rewatches: 0, first_watched: '2026-03-01', last_watched: '2026-03-01', rating: 5 },
  ],
};

describe('endCreditsYear', () => {
  it('runs 1 Dec to 15 Jan: December is this year, early January is last year', () => {
    expect(endCreditsYear(new Date(2026, 10, 30, 23, 59))).toBeNull();
    expect(endCreditsYear(new Date(2026, 11, 1, 0, 0))).toBe(2026);
    expect(endCreditsYear(new Date(2026, 11, 31, 23, 59))).toBe(2026);
    expect(endCreditsYear(new Date(2027, 0, 1, 0, 0))).toBe(2026);
    expect(endCreditsYear(new Date(2027, 0, 15, 23, 59))).toBe(2026);
    expect(endCreditsYear(new Date(2027, 0, 16, 0, 0))).toBeNull();
    expect(endCreditsYear(new Date(2027, 6, 1))).toBeNull();
  });
});

describe('primeTime', () => {
  it('labels the busiest local hour, earliest on ties, null without data', () => {
    const counts = Array(24).fill(0);
    expect(primeTime(counts)).toBeNull();
    expect(primeTime(undefined)).toBeNull();
    counts[22] = 5; counts[0] = 5; counts[13] = 2;
    expect(primeTime(counts)).toBe('12 am');
    counts[12] = 9;
    expect(primeTime(counts)).toBe('12 pm');
    counts[22] = 10;
    expect(primeTime(counts)).toBe('10 pm');
  });
});

describe('daysAndHours', () => {
  it('turns hours into a days-and-hours phrase', () => {
    expect(daysAndHours(214)).toBe('8 days and 22 hours');
    expect(daysAndHours(25)).toBe('1 day and 1 hour');
    expect(daysAndHours(5.6)).toBe('6 hours');
    expect(daysAndHours(48)).toBe('2 days');
  });
});

describe('watcherType', () => {
  it('picks the first archetype whose rule fits and keeps three facts', () => {
    const late = Array(24).fill(0); late[23] = 6; late[1] = 2; late[20] = 4;
    expect(watcherType({ ...base, hour_counts: late }).key).toBe('night');
    expect(watcherType({ ...base, episode_rewatches: 50, movie_rewatches: 10 }).key).toBe('rewatch');
    expect(watcherType({ ...base, series_hours: 20, movie_hours: 60, movies_watched: 30, episodes_watched: 20 }).key).toBe('cinephile');
    expect(watcherType({ ...base, episodes_watched: 600, active_days: 100 }).key).toBe('binge');
    expect(watcherType({ ...base, shows_finished: 4 }).key).toBe('completionist');
    expect(watcherType({ ...base, unique_shows: 20, unique_movies: 10 }).key).toBe('explorer');
    const steady = watcherType({ ...base, unique_shows: 3, unique_movies: 2 });
    expect(steady.key).toBe('steady');
    expect(steady.facts).toHaveLength(3);
    expect(steady.facts[0]).toBe('1 episode per watch day');
  });
});

describe('creditCards', () => {
  it('skips cards that would be empty', () => {
    expect(creditCards(base, 0)).toEqual(['intro', 'time', 'topShow', 'topShows', 'movies', 'taste', 'rhythm', 'type', 'finale']);
    expect(creditCards(base, 3)).toContain('bigScreen');
    const movieOnly = { ...base, episodes_watched: 0, watched_shows: [], top_genres: [] };
    expect(creditCards(movieOnly, 0)).toEqual(['intro', 'time', 'movies', 'rhythm', 'type', 'finale']);
    expect(creditCards({ ...base, episodes_watched: 0, movies_watched: 0 }, 0)).toEqual([]);
  });
});
