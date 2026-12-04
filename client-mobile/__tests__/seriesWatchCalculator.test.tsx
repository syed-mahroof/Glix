jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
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
import { usePreferencesStore } from '../store/preferencesStore';
import type { Episode, Show } from '../store/watchStore';

const ep = (season: number, number: number, air: string, watched = false): Episode => ({
  tmdb_id: season * 100 + number, season_number: season, episode_number: number, title: 'Episode', air_date: air, runtime_minutes: 45, is_watched: watched,
});
const makeShow = (episodes: Episode[]): Show => ({
  tmdb_id: 1, title: 'Series', overview: '', poster_path: null, backdrop_path: null, first_air_date: null,
  status: 'RETURNING', vote_average: 8, total_seasons: 2, total_episodes: episodes.length, original_language: 'en', genres: [],
  next_episode_air_date: null, next_episode_season_number: null, next_episode_number: null, next_episode_name: null, episodes,
});
const inDays = (n: number, options: Intl.DateTimeFormatOptions) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? options : { ...options, year: 'numeric' });
};
const long = { weekday: 'short', day: 'numeric', month: 'short' } as const;

beforeEach(() => usePreferencesStore.setState({ watchPace: { minutes: 60, days: Array(7).fill(true) } }));

it('answers when you finish, closed and open, and the pace stepper moves the date', async () => {
  const show = makeShow([1, 2, 3].map((n) => ep(1, n, '2020-01-01')));
  await render(<SeriesWatchCalculator show={show} entry={null} />);
  expect(screen.getByText(inDays(2, { day: 'numeric', month: 'short' }))).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  expect(screen.getByText(inDays(2, long))).toBeTruthy();
  expect(screen.getByText('3 episodes · about 45 min each · 2h 15m total')).toBeTruthy();
  expect(screen.getByText('Watching 1h every day')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'More time per day' }));
  await fireEvent.press(screen.getByRole('button', { name: 'More time per day' }));
  expect(screen.getByText(inDays(1, long))).toBeTruthy();
  expect(usePreferencesStore.getState().watchPace.minutes).toBe(90);
});

it('offers only useful choices, switches between them and explains unaired episodes', async () => {
  const future = new Date();
  future.setDate(future.getDate() + 20);
  const iso = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
  const show = makeShow([ep(1, 1, '2020-01-01', true), ep(2, 1, '2021-01-01'), ep(2, 2, iso)]);
  await render(<SeriesWatchCalculator show={show} entry={null} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel.split(',')[0])).toEqual(['Up next', 'Whole series', 'One season']);
  expect(screen.getByText("You'll finish season 2")).toBeTruthy();
  expect(screen.getByText(/1 out now — you're caught up by/)).toBeTruthy();
  expect(screen.getByText(/1 more arrives when it airs/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: /^Whole series/ }));
  expect(screen.getByText("You'll finish the series")).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: /^One season/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Season 1, watched' }));
  expect(screen.getByText("You'll finish season 1")).toBeTruthy();
});

it('keeps at least one watch day on', async () => {
  usePreferencesStore.setState({ watchPace: { minutes: 60, days: [true, false, false, false, false, false, false] } });
  await render(<SeriesWatchCalculator show={makeShow([ep(1, 1, '2020-01-01')])} entry={null} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Plan your watch' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Monday' }));
  expect(usePreferencesStore.getState().watchPace.days[0]).toBe(true);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Friday' }));
  expect(screen.getByText('Watching 1h on 2 days a week')).toBeTruthy();
});
