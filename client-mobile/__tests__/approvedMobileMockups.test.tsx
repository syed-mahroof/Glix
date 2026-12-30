jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useRouter: () => ({ back: jest.fn() }) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/AddToListSheet', () => () => null);
jest.mock('../components/AmbientGlow', () => () => null);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/GlassBlur', () => require('react-native').View);
jest.mock('../lib/useScreenActive', () => ({ useAppForeground: () => true }));
jest.mock('react-native-gesture-handler', () => {
  const enabled = jest.fn();
  const pan = { enabled, minDistance: jest.fn(), onStart: jest.fn(), onUpdate: jest.fn(), onFinalize: jest.fn() };
  Object.values(pan).forEach((method) => method.mockReturnValue(pan));
  return { Gesture: { Pan: () => pan }, GestureDetector: ({ children }: any) => children, gestureEnabled: enabled };
});
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => {
  const actual = jest.requireActual('../lib/theme');
  return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) };
});
jest.mock('../lib/motion', () => ({ ...jest.requireActual('../lib/motion'), usePrefersReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import AchievementsScreen from '../app/achievements';
import MonthlyBarStrip from '../components/MonthlyBarStrip';
import QuickPeekHost, { openDiscoverPeek } from '../components/QuickPeek';
import { flushPersist } from '../lib/persistStorage';
import { useWatchStore } from '../store/watchStore';

afterEach(() => {
  useWatchStore.setState(useWatchStore.getInitialState(), true);
  flushPersist();
});

it('retries a failed watchlist add in Quick Peek, then opens the full title', async () => {
  const addMovieToWatchlist = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const onDetails = jest.fn();
  const onClose = jest.fn();
  useWatchStore.setState({ addMovieToWatchlist });
  await render(<QuickPeekHost />);
  await act(async () => {
    openDiscoverPeek({ kind: 'movie', tmdbId: 9, title: 'A title', posterPath: null, subtitle: 'Movie · 2026' },
      { overview: 'A short synopsis.', backdropPath: null, onDetails, onClose });
  });
  expect(screen.getByText('A short synopsis.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add to Watchlist' }));
  expect(await screen.findByText('Couldn’t add this title. Try again.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry add to watchlist' }));
  expect(await screen.findByRole('button', { name: 'On your watchlist', disabled: true })).toBeTruthy();
  expect(addMovieToWatchlist.mock.calls).toEqual([[9], [9]]);
  await fireEvent.press(screen.getByRole('button', { name: 'View details' }));
  expect(onDetails).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('A short synopsis.')).toBeNull();
});

it('runs the picture to the top edge of Quick Peek, behind the handle and the close button', async () => {
  await render(<QuickPeekHost />);
  await act(async () => {
    openDiscoverPeek({ kind: 'movie', tmdbId: 9, title: 'A title', posterPath: null },
      { overview: '', backdropPath: '/art.jpg', onDetails: jest.fn(), onClose: jest.fn() });
  });
  // A strip in the normal flow pushes the picture down by its own height.
  let bar = screen.getByRole('button', { name: 'Close quick peek' }).parent;
  while (bar && StyleSheet.flatten(bar.props.style)?.height !== 48) bar = bar.parent;
  expect(StyleSheet.flatten(bar!.props.style)).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0 });
  // The strip covers the picture, so it must let a drag through to the list.
  expect(bar!.props.pointerEvents).toBe('box-none');
});

it('opens movie analytics on the current month and reaches any month with bars or arrows', async () => {
  await render(<MonthlyBarStrip year={2026} initialMonth={6} data={[
    { month: 6, count: 1 }, { month: 7, count: 11 },
  ]} />);
  expect(screen.getByLabelText('June 2026, 1 movie')).toBeTruthy();
  expect(screen.getByText('12')).toBeTruthy();
  expect(screen.getByText('July · 11')).toBeTruthy();
  // 12 movies in the six months so far, not in twelve.
  expect(screen.getByText('2 movies')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  expect(screen.getByRole('button', { name: 'July, 11 movies', selected: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'December, 0 movies' }));
  expect(screen.getByLabelText('December 2026, 0 movies')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next month', disabled: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'January, 0 movies' }));
  expect(screen.getByRole('button', { name: 'Previous month', disabled: true })).toBeTruthy();
});

it('reopens an earned badge, leaves locked badges alone, and disables tilt with Reduce Motion', async () => {
  useWatchStore.setState({
    fetchAchievements: jest.fn().mockResolvedValue(undefined),
    achievements: [
      { slug: 'night_owl', label: 'Night Owl', description: 'Watched after dark.', icon: 'Award', category: 'time', earned: true, progress: 1, progress_label: '' },
      { slug: 'early_bird', label: 'Early Bird', description: 'The morning show.', icon: 'Award', category: 'time', earned: false, progress: 0, progress_label: '0 of 1' },
    ],
  });
  await render(<AchievementsScreen />);
  expect(screen.queryByRole('button', { name: 'View Early Bird badge' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'View Night Owl badge' }));
  expect(screen.getByRole('header', { name: 'Badge earned' })).toBeTruthy();
  expect(require('react-native-gesture-handler').gestureEnabled).toHaveBeenCalledWith(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Close achievement' }));
  expect(screen.queryByText('Badge earned')).toBeNull();
});
