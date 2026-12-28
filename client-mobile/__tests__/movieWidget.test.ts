import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildMovieWidgetData, movieGroup, MOVIE_WIDGET_KEY, readMovieWidgetData, writeMovieWidgetData } from '../lib/movieWidget';
import type { MovieWatchlistItem } from '../store/watchStore';

const NOW = new Date(2026, 11, 28, 10, 49);
const local = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).toISOString();
const saved = (id: number, added_at: string, movie: object = {}) =>
  ({ id, added_at, updated_at: added_at, movie: { tmdb_id: id * 10, title: `Movie ${id}`, poster_path: '/p.jpg', release_date: '2024-02-27', runtime_minutes: 167, genres_string: 'Science Fiction, Adventure', vote_average: 8.14, ...movie } }) as MovieWatchlistItem;

it('puts the last added movie first, whatever order the server sent', () => {
  const data = buildMovieWidgetData([saved(1, local(20, 9)), saved(3, local(28, 9)), saved(2, local(28, 9)), saved(4, local(27, 9))], NOW);
  expect(data.movies.map((m) => m.id)).toEqual([30, 20, 40, 10]);
  expect(data.total).toBe(4);
});

it('keeps 20 movies and the full count', () => {
  const data = buildMovieWidgetData(Array.from({ length: 33 }, (_, i) => saved(i + 1, local(1, 0, i))), NOW);
  expect(data.movies).toHaveLength(20);
  expect(data.movies[0].id).toBe(330);
  expect(data.total).toBe(33);
});

it('reads year, genre, length and rating, and leaves unknown ones empty', () => {
  expect(buildMovieWidgetData([saved(1, local(28, 9))], NOW).movies[0]).toMatchObject({ year: '2024', genre: 'Science Fiction', runtime: 167, rating: '8.1' });
  const bare = saved(1, local(28, 9), { release_date: null, runtime_minutes: 0, genres_string: '', vote_average: 0 });
  expect(buildMovieWidgetData([bare], NOW).movies[0]).toMatchObject({ year: '', genre: '', runtime: 0, rating: '' });
});

it("groups by the phone's own days, across midnight", () => {
  expect(movieGroup(local(28, 0, 1), NOW)).toBe('Added today');
  expect(movieGroup(local(27, 23, 59), NOW)).toBe('This week');
  expect(movieGroup(local(22, 0, 1), NOW)).toBe('This week');
  expect(movieGroup(local(21, 23, 59), NOW)).toBe('Earlier');
  // The phone's clock runs a little behind the server's.
  expect(movieGroup(local(29, 0, 5), NOW)).toBe('Added today');
  expect(movieGroup('', NOW)).toBe('Earlier');
});

it('reads back what was saved, and nothing from missing or broken text', async () => {
  await AsyncStorage.clear();
  expect(await readMovieWidgetData()).toBeNull();
  const data = buildMovieWidgetData([saved(1, local(28, 9))], NOW);
  await writeMovieWidgetData(data);
  expect(await readMovieWidgetData()).toEqual(data);
  for (const bad of ['{', '{}', 'null', '{"movies":[],"syncedAt":"x"}']) {
    await AsyncStorage.setItem(MOVIE_WIDGET_KEY, bad);
    expect(await readMovieWidgetData()).toBeNull();
  }
});
