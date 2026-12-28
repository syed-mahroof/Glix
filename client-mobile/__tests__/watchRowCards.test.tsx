jest.mock('../store/watchStore', () => ({
  useWatchStore: require('zustand').create(() => ({ profile: { id: 7 } })),
}));
// The stock mock returns a new shared value on every render; the real one is
// stable, and the rows' reset effects depend on that.
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useState } = require('react');
  return { ...mock, __esModule: true, default: mock.default, useSharedValue: (init: unknown) => useState(() => mock.useSharedValue(init))[0] };
});
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/QuickPeek', () => ({ useQuickPeek: () => ({}) }));
let mockStill = false;
jest.mock('../lib/motion', () => ({ isReduceMotionEnabled: () => mockStill }));
jest.mock('../lib/theme', () => {
  const { darkTheme } = jest.requireActual('../lib/theme');
  return { useAppTheme: () => ({ theme: darkTheme }) };
});

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import MovieRow, { type MovieRowProps } from '../components/MovieRow';
import ShowRow, { type ShowRowProps } from '../components/ShowRow';

const press = { stopPropagation: jest.fn() };
beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 25, 12) }));
afterEach(() => { mockStill = false; jest.useRealTimers(); });

const show = (extra: Partial<ShowRowProps> = {}) => (
  <ShowRow showId={42} showTitle="It's Always Sunny in Philadelphia" posterPath={null} seasonNumber={10}
    episodeNumber={9} episodeTitle="Frank Retires" episodeId={9} airDate="2015-03-18" isWatched={false}
    reel="6w,7w,8w,9a,10a" reelIndex={8} onCheckPress={jest.fn()} {...extra} />
);
const movie = (extra: Partial<MovieRowProps> = {}) => (
  <MovieRow movieId={42} title="Dune: Part Two" posterPath={null} runtimeMinutes={167} releaseYear="2024"
    genresString="Science Fiction, Adventure" isWatched={false} onCheckPress={jest.fn()} {...extra} />
);

describe('episode reel row', () => {
  it('shows the season, the episodes around the next one, and a readable date', async () => {
    await render(show());
    expect(screen.getByText('S10')).toBeTruthy();
    for (const n of ['08', '09', '10']) expect(screen.getByText(n)).toBeTruthy();
    expect(screen.getByText('Frank Retires')).toBeTruthy();
    expect(screen.getByText('Mar 2015')).toBeTruthy();
    expect(screen.queryByText(/DAYS AGO/)).toBeNull();
  });

  it('lets a long title use two lines', async () => {
    await render(show());
    expect(screen.getByText("It's Always Sunny in Philadelphia").props.numberOfLines).toBe(2);
  });

  it('shows only the new show after its cell is recycled', async () => {
    const { rerender } = await render(show());
    await rerender(show({ showId: 7, showTitle: 'Stick', seasonNumber: 2, episodeNumber: 1, episodeId: 70, reel: '1a,2a,3u', reelIndex: 0 }));
    expect(screen.getByText('S02')).toBeTruthy();
    expect(screen.getByText('01')).toBeTruthy();
    expect(screen.queryByText('09')).toBeNull();
  });

  it('cannot tick an episode that has not aired', async () => {
    const check = jest.fn();
    await render(show({ airDate: '2027-01-01', isAired: false, onCheckPress: check }));
    expect(screen.getByText('Airs in 7 days')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: "Hasn't aired yet" })).toBeDisabled();
  });
});

describe('movie ticket', () => {
  it('has the year, running time and check on the stub', async () => {
    await render(movie());
    expect(screen.getByText('2024')).toBeTruthy();
    expect(screen.getByText('2h 47m')).toBeTruthy();
    expect(screen.getByText('Science Fiction · Adventure')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Mark as watched' })).toBeTruthy();
  });

  it('is a used ticket once watched: no stub, the date in the gap', async () => {
    await render(movie({ isWatched: true, watchedAt: new Date(2026, 11, 12, 20).toISOString() }));
    expect(screen.getByText('Dec 12')).toBeTruthy();
    expect(screen.getByText('2024 · 2h 47m')).toBeTruthy();
    expect(screen.queryByText('2h 47m')).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Mark as unwatched' })).toBeChecked();
  });

  it('stays whole when TMDB has no year, running time or genres', async () => {
    await render(movie({ releaseYear: undefined, runtimeMinutes: 0, genresString: '' }));
    expect(screen.getByRole('checkbox', { name: 'Mark as watched' })).toBeTruthy();
    expect(screen.queryByText(/undefined|NaN|0m/)).toBeNull();
  });

  it('cannot be torn before release', async () => {
    await render(movie({ isReleased: false }));
    expect(screen.getByRole('checkbox', { name: "Hasn't released yet" })).toBeDisabled();
  });

  it('saves once, after the stub is torn off', async () => {
    const done = jest.fn();
    await render(movie({ onAnimationComplete: done }));
    await fireEvent.press(screen.getByRole('checkbox'), press);
    await fireEvent.press(screen.getByRole('checkbox'), press);
    await act(() => jest.advanceTimersByTime(500));
    expect(done).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(200));
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(42);
  });

  it('undo saves once, even if the row leaves the screen first', async () => {
    const check = jest.fn();
    const { unmount } = await render(movie({ isWatched: true, onCheckPress: check }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark as unwatched' }), press);
    expect(check).not.toHaveBeenCalled();
    await unmount();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('with Reduce Motion on, saves a tick and an undo at once', async () => {
    mockStill = true;
    const done = jest.fn();
    const undo = jest.fn();
    const { rerender } = await render(movie({ onAnimationComplete: done }));
    await fireEvent.press(screen.getByRole('checkbox'), press);
    expect(done).toHaveBeenCalledTimes(1);
    await rerender(movie({ isWatched: true, onCheckPress: undo }));
    await fireEvent.press(screen.getByRole('checkbox'), press);
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('comes back usable when the server refuses the tick', async () => {
    const done = jest.fn(); // the movie stays in the list: nothing changed
    await render(movie({ onAnimationComplete: done }));
    await fireEvent.press(screen.getByRole('checkbox'), press);
    await act(() => jest.advanceTimersByTime(3000));
    await fireEvent.press(screen.getByRole('checkbox'), press);
    await act(() => jest.advanceTimersByTime(3000));
    expect(done).toHaveBeenCalledTimes(2);
  });
});
