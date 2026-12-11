// Preview fixtures for /end-credits?sample=1 and ?sample=worst (dev/preview only).
import type { YearReview } from '../store/watchStore';

const month = (m: number, label: string, hours: number) => ({
  month: m, label, series_minutes: hours * 60, movie_minutes: 0, episodes: Math.round(hours * 1.5), movies: 0, rewatches: 0, top_show: null, top_movie: null,
});
const MONTHS = [22, 18, 30, 26, 34, 28, 31, 40, 36, 58, 48, 41];
const LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const title = (s: { tmdb_id: number; title: string; poster_path: null; episodes_watched: number }, hours: number, first: string, last: string) => ({
  ...s, media_type: 'tv' as const, minutes_watched: hours * 60, watches: s.episodes_watched, rewatches: 0, first_watched: first, last_watched: last, rating: null,
});

const nightShift = { tmdb_id: 1001, title: 'Night Shift', poster_path: null, episodes_watched: 86 };

export const SAMPLE_REVIEW: YearReview = {
  year: 2026,
  hours_watched: 412,
  minutes_watched: 412 * 60,
  episodes_watched: 640,
  movies_watched: 24,
  shows_finished: 5,
  most_watched_show: nightShift,
  favorite_genre: 'Drama',
  favorite_actor: null,
  longest_streak: 21,
  biggest_month: 'October',
  biggest_week: null,
  top_shows: [
    nightShift,
    { tmdb_id: 1002, title: 'The Long Harbor', poster_path: null, episodes_watched: 52 },
    { tmdb_id: 1003, title: 'Paper Moons', poster_path: null, episodes_watched: 40 },
  ],
  watched_shows: [
    title(nightShift, 61, '2026-03-03', '2026-11-28'),
    title({ tmdb_id: 1002, title: 'The Long Harbor', poster_path: null, episodes_watched: 52 }, 34, '2026-01-10', '2026-09-02'),
    title({ tmdb_id: 1003, title: 'Paper Moons', poster_path: null, episodes_watched: 40 }, 27, '2026-02-14', '2026-10-19'),
  ],
  top_genres: [{ genre: 'Drama', count: 40 }, { genre: 'Sci-Fi', count: 22 }],
  series_hours: 360,
  movie_hours: 52,
  unique_shows: 31,
  unique_movies: 24,
  active_days: 214,
  months: MONTHS.map((h, i) => month(i + 1, LABELS[i], h)),
  hour_counts: [6, 4, 2, 1, 0, 0, 1, 3, 4, 5, 6, 8, 10, 8, 7, 9, 12, 18, 30, 44, 52, 48, 30, 14],
};

const worstShow = { tmdb_id: 2001, title: '転生したらスライムだった件 〜 異世界でのんびり暮らす魔王の日常と大冒険 そして伝説の始まり編!', poster_path: null, episodes_watched: 4 };

export const WORST_CASE_REVIEW: YearReview = {
  year: 2026,
  hours_watched: 3,
  episodes_watched: 4,
  movies_watched: 0,
  shows_finished: 0,
  most_watched_show: worstShow,
  favorite_genre: null,
  favorite_actor: null,
  longest_streak: 1,
  biggest_month: null,
  biggest_week: null,
  top_shows: [worstShow],
  watched_shows: [title(worstShow, 3, '2026-05-01', '2026-05-01')],
  top_genres: [],
  unique_shows: 1,
  unique_movies: 0,
  active_days: 1,
};
