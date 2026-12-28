jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useState } = require('react');
  return { ...mock, __esModule: true, default: mock.default, useSharedValue: (init: unknown) => useState(() => mock.useSharedValue(init))[0] };
});
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => null) }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/QuickPeek', () => ({ useQuickPeek: () => ({}) }));
jest.mock('../components/WatchlistFilterSheet', () => () => null);
jest.mock('../components/LanguageFilterModal', () => ({ __esModule: true, default: () => null, languageDisplayName: (l: string) => l }));
let mockStill = false;
jest.mock('../lib/motion', () => ({
  isReduceMotionEnabled: () => mockStill, prefersStill: () => mockStill, usePrefersReducedMotion: () => mockStill, SNAP_SPRING: {},
}));
let mockLayout = 'list';
jest.mock('../store/preferencesStore', () => ({
  useLayoutFor: () => mockLayout,
  usePreferencesStore: (pick: (s: object) => unknown) => pick({ setLayoutForScope: jest.fn() }),
}));
jest.mock('../store/watchStore', () => ({
  ...jest.requireActual('../store/watchStore'),
  useWatchStore: require('zustand').create(() => ({})),
}));

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AnimeScreen from '../app/profile/anime';
import MoviesScreen from '../app/profile/movies';
import ShowsScreen from '../app/profile/shows';
import { useWatchStore } from '../store/watchStore';

const press = { stopPropagation: jest.fn() };
const toggle = jest.fn();
let id = 0;
const show = (title: string, total: number, watched: number, extra: object = {}, showExtra: object = {}) => ({
  id: ++id, status: 'TO_WATCH', watched_episode_count: watched, aired_episode_count: total, progress_percentage: total ? (watched / total) * 100 : 0,
  seasons_cached: 1, last_watched_at: null, active_rewatch: null, ...extra,
  show: {
    tmdb_id: id, title, poster_path: '/p.jpg', status: 'RETURNING', genres: ['Drama'], original_language: 'en', first_air_date: '2020-01-01', total_seasons: 1,
    episodes: Array.from({ length: total }, (_, i) => ({ tmdb_id: id * 100 + i, season_number: 1, episode_number: i + 1, title: 'E', air_date: '2020-01-01', runtime_minutes: 60, is_watched: i < watched })),
    ...showExtra,
  },
});
const movie = (title: string, seen: boolean, extra: object = {}, movieExtra: object = {}) => ({
  id: ++id, watched_at: seen ? '2026-08-15T12:00:00' : null, updated_at: '', added_at: '', rewatch_count: 0, ...extra,
  movie: { tmdb_id: id, title, poster_path: null, release_date: '2020-01-01', runtime_minutes: 106, genres_string: 'Drama, Romance, War', vote_average: 7, original_language: 'en', is_watched: seen, ...movieExtra },
});
function fill(shows: object[], next: object[] = [], seen: object[] = []) {
  useWatchStore.setState({
    watchlist: { to_watch: { results: shows }, up_to_date: { results: [] }, archived: { results: [] } },
    movieWatchlist: { watch_next: next, watched: seen },
    isLoadingWatchlist: false, isLoadingMovies: false, fetchWatchlist: jest.fn(), fetchMovieWatchlist: jest.fn(),
    toggleMovieWatchState: toggle, selectedLanguage: null, setLanguageFilter: jest.fn(),
  } as never, true);
}

beforeEach(() => { jest.useFakeTimers({ now: new Date(2026, 11, 28, 12) }); mockLayout = 'list'; mockStill = false; jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());

it('My Shows: names the next episode, opens it, and seals a finished show with stars and hours', async () => {
  fill([show('Silo', 30, 26), show('Succession', 39, 39, { my_rating: 5 }, { status: 'ENDED' }), show('Naruto', 5, 1, {}, { genres: ['Animation'], original_language: 'ja' })]);
  await render(<ShowsScreen />);
  expect(screen.getByPlaceholderText('Search 2 shows')).toBeTruthy();
  expect(screen.queryByText('Naruto')).toBeNull();
  expect(screen.getByText('1 season · 4 left')).toBeTruthy();
  expect(screen.getByText('Finished · 39h with this show')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Succession, .*rated 5 out of 5/ })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Open next episode, S01 E27' }), press);
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/episode\/\d+26$/));
});

it('My Shows works with an older server that sends no rating', async () => {
  fill([show('Succession', 3, 3, {}, { status: 'ENDED' })]);
  await render(<ShowsScreen />);
  expect(screen.getByText('3 episodes')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /rated/ })).toBeNull();
});

it('My Shows grid: shelves by progress, and one shelf for Last watched', async () => {
  mockLayout = 'grid';
  fill([show('Unforgotten', 4, 4), show('Silo', 30, 26), show('Bear', 3, 1, { last_watched_at: '2026-12-01' })]);
  await render(<ShowsScreen />);
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['My Shows', 'Watching', 'Caught up']);
  expect(screen.getByText('4 left')).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'Last watched' }));
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['My Shows', 'Last watched']);
});

it('My Movies: keeps a lime stub with the rating, date and theater, and ticks the others', async () => {
  fill([], [movie('Past Lives', false), movie('Later', false, {}, { release_date: '2027-05-01' })],
    [movie('Dune', true, { my_rating: 4.5, theater_format: 'IMAX', rewatch_count: 1 }), movie('Old', true)]);
  await render(<MoviesScreen />);
  expect(screen.getByText('4.5')).toBeTruthy();
  expect(screen.getByText('IMAX · seen twice')).toBeTruthy();
  expect(screen.getAllByText('Aug 15')).toHaveLength(2);
  expect(screen.getByRole('checkbox', { name: "Hasn't released yet" })).toBeDisabled();
  const tick = screen.getByRole('checkbox', { name: 'Mark as watched' });
  await fireEvent.press(tick, press);
  await fireEvent.press(tick, press);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(toggle).toHaveBeenCalledTimes(1);
});

it('marks a movie at once when motion is reduced', async () => {
  mockStill = true;
  fill([], [movie('Past Lives', false)]);
  await render(<MoviesScreen />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mark as watched' }), press);
  expect(toggle).toHaveBeenCalledTimes(1);
});

it('My Movies grid: Watch next and Watched', async () => {
  mockLayout = 'grid';
  fill([], [movie('Past Lives', false)], [movie('Dune', true, { my_rating: 4.5 })]);
  await render(<MoviesScreen />);
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['My Movies', 'Watch next', 'Watched']);
  expect(screen.getByText('★ 4.5')).toBeTruthy();
});

it('My Anime: holds only anime, and each side keeps its own tab', async () => {
  const ja = { original_language: 'ja' };
  fill([show('Naruto', 5, 1, {}, { ...ja, genres: ['Animation'] }), show('Silo', 30, 26)],
    [movie('Spirited Away', false, {}, { ...ja, genres_string: 'Animation, Family' }), movie('Past Lives', false)]);
  await render(<AnimeScreen />);
  expect(screen.getByText('Naruto')).toBeTruthy();
  expect(screen.queryByText('Silo')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Ended' }));
  expect(screen.getByText('No anime shows match this filter.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Movies'));
  expect(screen.getByText('Spirited Away')).toBeTruthy();
  expect(screen.queryByText('Past Lives')).toBeNull();
});

it.each([['My Shows', ShowsScreen, 'No shows here yet'], ['My Movies', MoviesScreen, 'No movies here yet'], ['My Anime', AnimeScreen, 'No anime shows tracked yet']])(
  '%s: a first load shows loading, a failed one a retry, and only an answer says it is empty', async (_name, Page, empty) => {
    fill([]);
    await act(() => useWatchStore.setState({ isLoadingWatchlist: true, isLoadingMovies: true, error: null }));
    await render(<Page />);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByText(empty)).toBeNull();
    await act(() => useWatchStore.setState({ isLoadingWatchlist: false, isLoadingMovies: false, error: 'No connection.' }));
    expect(screen.getByText('No connection.')).toBeTruthy();
    expect(screen.queryByText(empty)).toBeNull();
    const { fetchWatchlist, fetchMovieWatchlist } = useWatchStore.getState();
    const loads = () => (fetchWatchlist as jest.Mock).mock.calls.length + (fetchMovieWatchlist as jest.Mock).mock.calls.length;
    const before = loads();
    await fireEvent.press(screen.getByText('Retry'));
    expect(loads()).toBe(before + 1);
    await act(() => useWatchStore.setState({ error: null }));
    expect(screen.getByText(empty)).toBeTruthy();
  });

it('keeps "No matches" while a library with titles refreshes', async () => {
  fill([show('Silo', 30, 26)]);
  await render(<ShowsScreen />);
  await act(() => useWatchStore.setState({ isLoadingWatchlist: true }));
  await fireEvent.changeText(screen.getByLabelText('Search 1 show'), 'zzz');
  expect(screen.getByText('No matches')).toBeTruthy();
});
