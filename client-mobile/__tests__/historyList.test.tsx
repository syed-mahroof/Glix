// Watch History: day headings, one card per show and day that opens to its
// episodes, and a quiet tick that still marks one as unwatched.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('../components/PressableScale', () => { const { Pressable } = require('react-native'); return (p: any) => <Pressable {...p} />; });
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import HistoryList from '../components/HistoryList';

const watched = (show: number, episode: number, minutesAgo: number): any => ({
  id: `h${show}-${episode}`, show_id: show, show_title: `Show ${show}`, show_poster_path: null,
  watched_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  episode: { tmdb_id: show * 1000 + episode, season_number: 1, episode_number: episode, title: `Name ${episode}` },
});
const event = { stopPropagation: jest.fn() };
const onUntick = jest.fn();
const list = (entries: any[], untickable = new Set(entries.map((e) => e.episode.tmdb_id))) =>
  <HistoryList entries={entries} complete untickable={untickable} onUntick={onUntick} live={false} />;

beforeEach(() => { jest.useFakeTimers({ now: new Date(2026, 11, 30, 20) }); jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());

it('folds the episodes of a show, opens and closes them, and opens an episode or the show', async () => {
  await render(list([watched(1, 4, 5), watched(1, 3, 50), watched(1, 2, 100), watched(2, 1, 200)]));
  expect(screen.getByRole('header', { name: 'Today, 4 episodes' })).toBeTruthy();
  expect(screen.getByText('S01 · E02–E04')).toBeTruthy();
  expect(screen.getByText('3 episodes')).toBeTruthy();
  expect(screen.queryByText('Name 4')).toBeNull();

  const head = screen.getByRole('button', { name: 'Show 1, 3 episodes, S01 · E02–E04' });
  expect(head.props.accessibilityState).toEqual({ expanded: false });
  await fireEvent.press(head);
  expect(screen.getAllByText(/^Name [234]$/).map((t) => t.props.children)).toEqual(['Name 4', 'Name 3', 'Name 2']);
  await fireEvent.press(screen.getByRole('button', { name: 'Episode 3, Name 3' }));
  expect(mockPush).toHaveBeenLastCalledWith('/episode/1003');
  await fireEvent.press(screen.getByRole('button', { name: 'Open Show 1' }));
  expect(mockPush).toHaveBeenLastCalledWith('/show/1');

  await fireEvent.press(screen.getByRole('button', { name: 'Show 1, 3 episodes, S01 · E02–E04' }));
  expect(screen.queryByText('Name 4')).toBeNull();
});

it('shows one episode as a plain card that opens the show', async () => {
  await render(list([watched(2, 1, 5)]));
  expect(screen.getByText('S01 E01 · Name 1')).toBeTruthy();
  expect(screen.queryByText(/Watched/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Show 2, S01 E01, Name 1' }));
  expect(mockPush).toHaveBeenCalledWith('/show/2');
});

it('unticks one episode of a card, and a card left with one episode becomes a plain one', async () => {
  const entries = [watched(1, 2, 5), watched(1, 1, 50)];
  const { rerender } = await render(list(entries));
  await fireEvent.press(screen.getByRole('button', { name: /^Show 1, 2 episodes/ }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark episode 1 as unwatched' }), event);
  expect(onUntick).toHaveBeenCalledWith(entries[1]);
  expect(mockPush).not.toHaveBeenCalled();

  await rerender(list(entries.slice(0, 1)));
  expect(screen.getByText('S01 E02 · Name 2')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Today, 1 episode' })).toBeTruthy();

  // Undo: the episode is back in its card.
  await rerender(list(entries));
  expect(screen.getByRole('button', { name: /^Show 1, 2 episodes/ })).toBeTruthy();
});

it('cannot untick an episode whose show is no longer on the watchlist', async () => {
  await render(list([watched(1, 2, 5), watched(1, 1, 50)], new Set([1002])));
  await fireEvent.press(screen.getByRole('button', { name: /^Show 1, 2 episodes/ }));
  expect(screen.getByRole('checkbox', { name: 'Mark episode 2 as unwatched' })).toBeEnabled();
  expect(screen.getByRole('checkbox', { name: 'Mark episode 1 as unwatched' })).toBeDisabled();
});

it('says a card may have more episodes while its day is still loading', async () => {
  const entries = [watched(2, 2, 5), watched(2, 1, 6), watched(1, 2, 60 * 24), watched(1, 1, 60 * 24 + 1)];
  const { rerender } = await render(<HistoryList entries={entries} complete={false} untickable={null} onUntick={onUntick} live={false} />);
  // The heading of the loaded day and its card.
  expect(screen.getAllByText('2 episodes')).toHaveLength(2);
  expect(screen.getByText('2+ episodes')).toBeTruthy();
  await rerender(list(entries));
  expect(screen.queryByText('2+ episodes')).toBeNull();
});

it('opens a long day 20 episodes at a time', async () => {
  await render(list(Array.from({ length: 47 }, (_, i) => watched(1, 47 - i, i))));
  await fireEvent.press(screen.getByRole('button', { name: /^Show 1, 47 episodes/ }));
  expect(screen.getAllByText(/^Name /)).toHaveLength(20);
  await fireEvent.press(screen.getByRole('button', { name: 'Show 20 more' }));
  expect(screen.getAllByText(/^Name /)).toHaveLength(40);
  await fireEvent.press(screen.getByRole('button', { name: 'Show 7 more' }));
  expect(screen.getAllByText(/^Name /)).toHaveLength(47);
  expect(screen.queryByText(/more$/)).toBeNull();
});
