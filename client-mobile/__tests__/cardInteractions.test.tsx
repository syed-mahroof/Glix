jest.mock('../store/watchStore', () => ({
  useWatchStore: require('zustand').create(() => ({ profile: { id: 7 } })),
}));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/QuickPeek', () => ({ useQuickPeek: () => ({}) }));
jest.mock('../lib/motion', () => ({ isReduceMotionEnabled: () => mockReducedMotion }));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: {
    accentInk: '#E4FA1A', accentFill: '#E4FA1A', onAccent: '#000', accentDim: '#202200',
    textPrimary: '#fff', textSecondary: '#aaa', bgElevated: '#111', glassFill: '#222', hairline: '#333', trackRing: '#444',
  } } }),
}));

import React from 'react';
import { act, fireEvent, render, renderHook, screen, userEvent } from '@testing-library/react-native';
import ShowRow from '../components/ShowRow';
import MovieRow from '../components/MovieRow';
import ShowPosterCard from '../components/ShowPosterCard';
import MoviePosterCard from '../components/MoviePosterCard';
import { useHighlightStore } from '../store/highlightStore';
import { useWatchStore } from '../store/watchStore';
import { useCardHighlight } from '../lib/useCardHighlight';

const mockPush = jest.fn();
let mockReducedMotion = false;
beforeEach(async () => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockReducedMotion = false;
  await useHighlightStore.persist.rehydrate();
  useHighlightStore.setState({ highlights: {} });
  useWatchStore.setState({ profile: { ...useWatchStore.getState().profile!, id: 7 } });
});
afterEach(() => jest.useRealTimers());

it.each(['show row', 'movie row', 'show grid', 'movie grid'])('%s supports hidden reversible highlights and normal navigation', async (kind) => {
  const check = jest.fn();
  const card = kind === 'show row'
    ? <ShowRow showId={42} showTitle="Title" posterPath={null} seasonNumber={1} episodeNumber={1} episodeTitle="Pilot" episodeId={5} airDate={null} isWatched={false} onCheckPress={check} highlightEnabled />
    : kind === 'movie row'
    ? <MovieRow movieId={42} title="Title" posterPath={null} runtimeMinutes={120} genresString="Drama" isWatched={false} onCheckPress={check} highlightEnabled />
    : kind === 'show grid'
    ? <ShowPosterCard showId={42} title="Title" posterPath={null} checkmark={{ isWatched: false, itemId: 5, onPress: check }} highlightEnabled />
    : <MoviePosterCard movieId={42} title="Title" posterPath={null} checkmark={{ isWatched: false, onPress: check }} highlightEnabled />;
  await render(card);
  const button = () => screen.getByRole('button', { name: kind === 'show row' ? 'Title — Season 1 Episode 1' : 'Title' });
  await fireEvent(button(), 'longPress');
  expect(button()).toBeSelected();
  expect(check).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent(button(), 'longPress');
  expect(button()).not.toBeSelected();
  await fireEvent.press(button());
  expect(mockPush).toHaveBeenCalledWith(kind.startsWith('show') ? '/show/42' : '/movie/42');
});

it('keeps grid highlights across recycling and exposes an accessible toggle', async () => {
  const { rerender } = await render(<MoviePosterCard movieId={42} title="First" posterPath={null} highlightEnabled />);
  await fireEvent(screen.getByRole('button', { name: 'First' }), 'accessibilityAction', { nativeEvent: { actionName: 'toggleHighlight' } });
  await rerender(<MoviePosterCard movieId={99} title="Second" posterPath={null} highlightEnabled />);
  expect(screen.getByRole('button', { name: 'Second' })).not.toBeSelected();
  await rerender(<MoviePosterCard movieId={42} title="First" posterPath={null} highlightEnabled />);
  expect(screen.getByRole('button', { name: 'First' })).toBeSelected();
});

it('leaves read-only cards without highlight actions', async () => {
  await render(<ShowPosterCard showId={42} title="Upcoming" posterPath={null} />);
  expect(screen.getByRole('button', { name: 'Upcoming' }).props.onLongPress).toBeUndefined();
});

it('does not navigate when a real long press is released', async () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await render(<MoviePosterCard movieId={42} title="Title" posterPath={null} highlightEnabled />);
  await user.longPress(screen.getByRole('button', { name: 'Title' }), { duration: 600 });
  expect(screen.getByRole('button', { name: 'Title' })).toBeSelected();
  expect(mockPush).not.toHaveBeenCalled();
});

it('highlights when holding a watch control without marking the movie watched', async () => {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const check = jest.fn();
  await render(<MovieRow movieId={42} title="Title" posterPath={null} runtimeMinutes={120} genresString="Drama" isWatched={false} onCheckPress={check} highlightEnabled />);
  await user.longPress(screen.getByRole('checkbox', { name: 'Mark as watched' }), { duration: 600 });
  expect(screen.getByRole('button', { name: 'Title' })).toBeSelected();
  expect(check).not.toHaveBeenCalled();
});

it('does not show another account’s saved highlights', async () => {
  await render(<MoviePosterCard movieId={42} title="Title" posterPath={null} highlightEnabled />);
  await fireEvent(screen.getByRole('button', { name: 'Title' }), 'longPress');
  await act(() => useWatchStore.setState({ profile: { ...useWatchStore.getState().profile!, id: 8 } }));
  expect(screen.getByRole('button', { name: 'Title' })).not.toBeSelected();
  await act(() => useWatchStore.setState({ profile: { ...useWatchStore.getState().profile!, id: 7 } }));
  expect(screen.getByRole('button', { name: 'Title' })).toBeSelected();
});

it('does not rerender unrelated cards when one highlight changes', async () => {
  let unrelatedRenders = 0;
  const { result } = await renderHook(() => {
    unrelatedRenders++;
    return useCardHighlight('movie', 99, true).highlighted;
  });
  const before = unrelatedRenders;
  await act(() => useHighlightStore.getState().toggle(7, 'movie', 42));
  expect(result.current).toBe(false);
  expect(unrelatedRenders).toBe(before);
});

it.each(['show', 'movie'])('commits %s grid check once even when unmounted during feedback', async (kind) => {
  const check = jest.fn();
  const { unmount } = await render(kind === 'show'
    ? <ShowPosterCard showId={42} title="Title" posterPath={null} checkmark={{ isWatched: false, itemId: 5, onPress: check }} />
    : <MoviePosterCard movieId={42} title="Title" posterPath={null} checkmark={{ isWatched: false, onPress: check }} />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark as watched' }), { stopPropagation: jest.fn() });
  await unmount();
  await act(() => jest.advanceTimersByTime(1000));
  expect(check).toHaveBeenCalledTimes(1);
  expect(mockPush).not.toHaveBeenCalled();
});

it('commits movie row immediately with reduced motion', async () => {
  mockReducedMotion = true;
  const complete = jest.fn();
  await render(<MovieRow movieId={42} title="Title" posterPath={null} runtimeMinutes={120} genresString="" isWatched={false} onCheckPress={jest.fn()} onAnimationComplete={complete} />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark as watched' }), { stopPropagation: jest.fn() });
  expect(complete).toHaveBeenCalledWith(42);
});

it('show row commits every tap instantly so a run of episodes can be marked back to back', async () => {
  const check = jest.fn();
  const row = (ep: number) => (
    <ShowRow showId={42} showTitle="Title" posterPath={null} seasonNumber={1} episodeNumber={ep} episodeTitle={`Ep ${ep}`} episodeId={ep} airDate={null} isWatched={false} onCheckPress={check} />
  );
  const { rerender } = await render(row(1));
  for (const ep of [1, 2, 3]) {
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark as watched' }), { stopPropagation: jest.fn() });
    expect(check).toHaveBeenLastCalledWith(ep); // no wait for the tick flash
    await rerender(row(ep + 1)); // row advances mid-flash
  }
  expect(check).toHaveBeenCalledTimes(3);
});

it('history tick unticks without opening the show, and stays inert when it cannot', async () => {
  const HistoryRow = require('../components/HistoryRow').default;
  const item = { id: 'h1', show_id: 42, show_title: 'Title', show_poster_path: null, watched_at: '2026-11-06T10:00:00Z',
    episode: { tmdb_id: 7, season_number: 8, episode_number: 2, title: 'Trash', air_date: '2013-01-01', runtime_minutes: 22, is_watched: true } };
  const untick = jest.fn();
  const { rerender } = await render(<HistoryRow item={item} onUntick={untick} />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark as unwatched' }), { stopPropagation: jest.fn() });
  expect(untick).toHaveBeenCalledWith(item);
  expect(mockPush).not.toHaveBeenCalled();

  await rerender(<HistoryRow item={item} />);
  expect(screen.getByRole('checkbox', { name: 'Mark as unwatched' })).toBeDisabled();
});
