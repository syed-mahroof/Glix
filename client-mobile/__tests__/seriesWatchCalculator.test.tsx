jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => true }));
jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('lucide-react-native', () => {
  const { View } = require('react-native');
  return { CalendarClock: View, Check: View, ChevronDown: View, ChevronUp: View, Minus: View, Plus: View };
});
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: {
    accentInk: '#E4FA1A', accentFill: '#E4FA1A', onAccent: '#000', accentDim: '#202200',
    textPrimary: '#fff', textSecondary: '#aaa', textTertiary: '#777', glassFill: '#222', hairline: '#333', trackRing: '#444',
  } } }),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import SeriesWatchCalculator from '../components/SeriesWatchCalculator';
import { api } from '../lib/api';
import { usePreferencesStore } from '../store/preferencesStore';
import type { Episode, Show, WatchlistEntry } from '../store/watchStore';

const ep = (season: number, number: number, air: string | null, watched = false): Episode => ({
  tmdb_id: season * 100 + number, season_number: season, episode_number: number, title: 'Episode', air_date: air, runtime_minutes: 45, is_watched: watched,
});
const makeShow = (episodes: Episode[]): Show => ({
  tmdb_id: 1, title: 'Series', overview: '', poster_path: null, backdrop_path: null, first_air_date: null,
  status: 'RETURNING', vote_average: 8, total_seasons: Math.max(...episodes.map((episode) => episode.season_number)),
  total_episodes: episodes.length, original_language: 'en', genres: [],
  next_episode_air_date: null, next_episode_season_number: null, next_episode_number: null, next_episode_name: null, episodes,
});
const inDays = (n: number, options: Intl.DateTimeFormatOptions) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? options : { ...options, year: 'numeric' });
};
const long = { weekday: 'short', day: 'numeric', month: 'short' } as const;

beforeEach(() => {
  jest.clearAllMocks();
  usePreferencesStore.getState().setWatchPace({ minutes: 60, days: Array(7).fill(true) });
});

it('answers when you finish, closed and open, and the pace stepper moves the date', async () => {
  const show = makeShow([1, 2, 3].map((n) => ep(1, n, '2020-01-01')));
  await render(<SeriesWatchCalculator show={show} entry={null} />);
  expect(screen.getByText(inDays(2, { day: 'numeric', month: 'short' }))).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  expect(screen.getByText(inDays(2, long))).toBeTruthy();
  expect(screen.getByText('3 episodes · 2h 15m total')).toBeTruthy();
  expect(screen.getByText('1h a day')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Runtime details' }));
  expect(screen.getByText('Uses the runtimes for the selected episodes.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'More time per day' }));
  await fireEvent.press(screen.getByRole('button', { name: 'More time per day' }));
  expect(screen.getByText(inDays(1, long))).toBeTruthy();
  expect(usePreferencesStore.getState().watchPace.minutes).toBe(90);
  await fireEvent.press(screen.getByRole('tab', { name: 'Episodes per day' }));
  expect(screen.getByText('2 episodes a day')).toBeTruthy();
  expect(screen.getByText('About 1h 30m at this pace')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'More episodes per day' }));
  expect(screen.getByText(inDays(0, long))).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'Time per day' }));
  expect(screen.getByText('1h 30m a day')).toBeTruthy();
  expect(usePreferencesStore.getState().watchPace.episodes).toBe(3);
});

it('offers only useful choices, switches between them and explains unaired episodes', async () => {
  const future = new Date();
  future.setDate(future.getDate() + 20);
  const iso = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
  const show = makeShow([ep(1, 1, '2020-01-01', true), ep(2, 1, '2021-01-01'), ep(2, 2, iso)]);
  await render(<SeriesWatchCalculator show={show} entry={null} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  expect(screen.queryByRole('radio', { name: /^Whole series/ })).toBeNull();
  expect(screen.getByText('Up next · Season 2')).toBeTruthy();
  expect(screen.getByText('Catch up today with 1 episode')).toBeTruthy();
  expect(screen.getByText('The last release sets your finish date.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'What to watch' }));
  expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel.split(',')[0])).toEqual(['Up next', 'Whole series', 'Season 1', 'Season 2']);
  await fireEvent.press(screen.getByRole('radio', { name: /^Whole series/ }));
  expect(screen.getByText('Whole series')).toBeTruthy();
  expect(screen.queryByRole('radio', { name: /^Whole series/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'What to watch' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Season 1, rewatch' }));
  expect(screen.getByText('Season 1 · Rewatch')).toBeTruthy();
  expect(screen.getByText('1 episode · 45m total')).toBeTruthy();
});

it('keeps at least one watch day on', async () => {
  usePreferencesStore.getState().setWatchPace({ minutes: 60, days: [true, false, false, false, false, false, false] });
  await render(<SeriesWatchCalculator show={makeShow([ep(1, 1, '2020-01-01')])} entry={null} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Watch days' }));
  const monday = screen.getByRole('checkbox', { name: 'Monday' });
  expect(monday).toBeDisabled();
  await fireEvent.press(monday);
  expect(usePreferencesStore.getState().watchPace.days[0]).toBe(true);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Friday' }));
  expect(screen.getByText('2 days a week')).toBeTruthy();
});

it('offers Everything left across seasons and keeps the finish pending when a date is missing', async () => {
  const show = makeShow([ep(1, 1, '2020-01-01'), ep(2, 1, null)]);
  await render(<SeriesWatchCalculator show={show} entry={null} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  await fireEvent.press(screen.getByRole('button', { name: 'What to watch' }));
  await fireEvent.press(screen.getByRole('radio', { name: /^Everything left/ }));
  expect(screen.getByText('Finish date pending')).toBeTruthy();
  expect(screen.getByText('Release date pending for 1 episode.')).toBeTruthy();
  expect(screen.getByText('Catch up today with 1 episode')).toBeTruthy();
});

it('loads a missing season on selection and retries a failed request', async () => {
  const show = { ...makeShow([ep(1, 1, '2020-01-01')]), total_seasons: 2, total_episodes: 2 };
  (api.get as jest.Mock).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ data: [ep(2, 1, '2021-01-01')] });
  await render(<SeriesWatchCalculator show={show} entry={null} />);
  expect(api.get).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  await fireEvent.press(screen.getByRole('button', { name: 'What to watch' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Season 2' }));
  expect(await screen.findByText('Offline')).toBeTruthy();
  expect(screen.getByText('Finish date pending')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry season' }));
  expect(await screen.findByText(inDays(0, long))).toBeTruthy();
  expect(screen.getByText('Season 2')).toBeTruthy();
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(api.get).toHaveBeenLastCalledWith('/shows/1/season/2/');
});

it('uses current release details and keeps watched progress from the watchlist', async () => {
  const first = ep(1, 1, '2020-01-01');
  const second = ep(1, 2, null);
  const show = makeShow([first, second]);
  const entry = { show: { ...show, episodes: [{ ...first, is_watched: true }, { ...second, air_date: '2020-01-08' }] } } as WatchlistEntry;
  const view = await render(<SeriesWatchCalculator show={show} entry={entry} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  expect(screen.getByText('Finish date pending')).toBeTruthy();
  expect(screen.getByText('1 episode · 45m total')).toBeTruthy();

  const updated = { ...show, episodes: [first, { ...second, air_date: '2020-01-08' }] };
  await view.rerender(<SeriesWatchCalculator show={updated} entry={entry} />);
  expect(screen.getByText(inDays(0, long))).toBeTruthy();
  expect(screen.getByText('1 episode · 45m total')).toBeTruthy();
});
