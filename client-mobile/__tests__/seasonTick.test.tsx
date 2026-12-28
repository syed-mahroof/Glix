// client-mobile/__tests__/seasonTick.test.tsx
// Season screen: ticking an episode shows the check at once, before the
// catch-up check or the toggle request answer (no spinner on the circle),
// and a second tap on the same episode while its request is on the wire is
// ignored so the server-side toggle can't flip it back.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({ id: '7', season: '1' }) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => { const Icon = require('react-native').View; return { ArrowLeft: Icon, CheckCheck: Icon, ChevronRight: Icon, X: Icon }; });
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/ArtworkWash', () => () => null);
jest.mock('../components/CascadeModal', () => {
  const { Pressable } = require('react-native');
  return ({ visible, onDismiss }: any) => (visible ? <Pressable accessibilityRole="button" accessibilityLabel="dismiss prompt" onPress={onDismiss} /> : null);
});
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/ProgressRing', () => ({ ProgressRing: () => null }));
jest.mock('../components/Snackbar', () => () => null);
jest.mock('../components/EpisodeRow', () => {
  const { Pressable, Text } = require('react-native');
  return {
    EpisodeRow: ({ episode, onToggleWatched, isToggling }: any) => (
      <Pressable accessibilityRole="button" accessibilityLabel={`tick ${episode.title}`} onPress={() => { onToggleWatched(episode.tmdb_id); }}>
        <Text>{`${episode.title}: ${isToggling ? 'spinner' : episode.is_watched ? 'watched' : 'unwatched'}`}</Text>
      </Pressable>
    ),
  };
});

import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SeasonScreen from '../app/show/[id]/season/[season]';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useWatchStore } from '../store/watchStore';

// Write the debounced store save now, so its timer can't fire after this file tears down.
afterEach(() => flushPersist());

const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; };
const page = { count: 0, next: null, previous: null, results: [] };

it('ticks instantly, sends the watch after the check, and ignores a re-tap mid-request', async () => {
  const episodes = [1, 2].map((n) => ({ tmdb_id: n, season_number: 1, episode_number: n, title: `Ep${n}`, air_date: '2026-01-01', is_watched: false }));
  (api.get as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({ data: url.startsWith('/shows/7/season') ? episodes : url === '/shows/7/' ? { tmdb_id: 7, title: 'Campus Drivers' } : [] }));
  const check = deferred<any>();
  const toggle = deferred<any>();
  (api.post as jest.Mock).mockImplementation((url: string) => (url === '/watch-state/catchup-check/' ? check.promise : toggle.promise));
  useWatchStore.setState({
    fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined), fetchShowRewatchDetail: jest.fn(),
    showRewatchDetail: {}, watchlist: { to_watch: page, up_to_date: page, archived: page },
  } as any);

  await render(<SeasonScreen />);
  await screen.findByText('Ep1: unwatched');

  await fireEvent.press(screen.getByRole('button', { name: 'tick Ep1' }));
  // Checked before the server has answered anything.
  expect(screen.getByText('Ep1: watched')).toBeTruthy();
  expect(api.post).toHaveBeenCalledTimes(1);

  // Re-tap while the request is on the wire: ignored, still watched.
  await fireEvent.press(screen.getByRole('button', { name: 'tick Ep1' }));
  expect(screen.getByText('Ep1: watched')).toBeTruthy();

  await act(async () => { check.resolve({ data: { has: false, ids: [] } }); });
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/watch-state/toggle/', { episode_id: 1 }));
  expect(screen.getByText('Ep1: watched')).toBeTruthy();
  await act(async () => { toggle.resolve({ data: {} }); });
  expect(screen.getByText('Ep1: watched')).toBeTruthy();
  expect((api.post as jest.Mock).mock.calls.filter(([u]) => u === '/watch-state/toggle/')).toHaveLength(1);
}, 30_000);

it('does not tick the original watch-through while an active rewatch is still loading (audit P2 #14)', async () => {
  const episodes = [{ tmdb_id: 1, season_number: 1, episode_number: 1, title: 'Ep1', air_date: '2026-01-01', is_watched: false }];
  (api.get as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({ data: url.startsWith('/shows/7/season') ? episodes : url === '/shows/7/' ? { tmdb_id: 7, title: 'Campus Drivers' } : [] }));
  (api.post as jest.Mock).mockReset().mockResolvedValue({ data: { has: false, ids: [] } });
  const fetchShowRewatchDetail = jest.fn();
  useWatchStore.setState({
    fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined), fetchShowRewatchDetail,
    showRewatchDetail: {},
    watchlist: { to_watch: { ...page, results: [{ show: { tmdb_id: 7 }, active_rewatch: { round_number: 2 } }] }, up_to_date: page, archived: page },
  } as any);

  await render(<SeasonScreen />);
  await screen.findByText('Ep1: unwatched');
  fetchShowRewatchDetail.mockClear();
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'tick Ep1' })); });

  expect(api.post).not.toHaveBeenCalled();
  expect(fetchShowRewatchDetail).toHaveBeenCalledWith(7);
}, 30_000);

it('shares the refresh requests across a burst of ticks', async () => {
  const episodes = [1, 2].map((n) => ({
    tmdb_id: n, season_number: 1, episode_number: n, title: `Ep${n}`, air_date: '2020-01-01', is_watched: false,
  }));
  (api.get as jest.Mock).mockReset().mockImplementation(async (url: string) => ({
    data: url.startsWith('/shows/7/season') ? episodes : url === '/shows/7/' ? { tmdb_id: 7, title: 'Show' } : [],
  }));
  (api.post as jest.Mock).mockReset().mockResolvedValue({ data: { has: false, ids: [] } });
  const fetchProfile = jest.fn().mockResolvedValue(undefined);
  const fetchWatchlist = jest.fn().mockResolvedValue(undefined);
  useWatchStore.setState({
    fetchProfile, fetchWatchlist, fetchShowRewatchDetail: jest.fn(), showRewatchDetail: {},
    watchlist: { to_watch: page, up_to_date: page, archived: page },
  } as any);
  await render(<SeasonScreen />);
  await screen.findByText('Ep2: unwatched');
  fetchWatchlist.mockClear();
  (api.get as jest.Mock).mockClear();

  await act(async () => { await fireEvent.press(screen.getByRole('button', { name: 'tick Ep1' })); });
  await act(async () => { await fireEvent.press(screen.getByRole('button', { name: 'tick Ep2' })); });
  expect(screen.getByText('Ep2: watched')).toBeTruthy();
  expect(api.post).toHaveBeenCalledTimes(4);

  await waitFor(() => expect(fetchWatchlist).toHaveBeenCalledTimes(1), { timeout: 3000 });
  expect(fetchProfile).toHaveBeenCalledTimes(1);
  expect(api.get).not.toHaveBeenCalled();
}, 30_000);

it('names the next episode on the progress card, then the next one to air', async () => {
  const episodes = [
    { tmdb_id: 1, season_number: 1, episode_number: 1, title: 'Ep1', air_date: '2020-01-01', is_watched: true },
    { tmdb_id: 2, season_number: 1, episode_number: 2, title: 'Ep2', air_date: '2020-01-08', is_watched: false },
    { tmdb_id: 3, season_number: 1, episode_number: 3, title: 'Ep3', air_date: '2999-01-03', is_watched: false },
  ];
  (api.get as jest.Mock).mockReset().mockImplementation(async (url: string) => ({
    data: url.startsWith('/shows/7/season') ? episodes : url === '/shows/7/' ? { tmdb_id: 7, title: 'Show' } : [],
  }));
  (api.post as jest.Mock).mockReset().mockResolvedValue({ data: { has: false, ids: [] } });
  useWatchStore.setState({
    fetchProfile: jest.fn().mockResolvedValue(undefined), fetchWatchlist: jest.fn().mockResolvedValue(undefined),
    fetchShowRewatchDetail: jest.fn(), showRewatchDetail: {}, watchlist: { to_watch: page, up_to_date: page, archived: page },
  } as any);
  await render(<SeasonScreen />);
  expect(await screen.findByText('Next: E02 · Ep2')).toBeTruthy();
  expect(screen.getByText('1 of 2 watched · 1 to come')).toBeTruthy();
  await act(async () => { await fireEvent.press(screen.getByRole('button', { name: 'tick Ep2' })); });
  expect(screen.getByText(/^E03 airs /)).toBeTruthy();
}, 30_000);

it('marks nothing when the catch-up prompt is dismissed (audit P2 #10)', async () => {
  const episodes = [{ tmdb_id: 1, season_number: 1, episode_number: 1, title: 'Ep1', air_date: '2026-01-01', is_watched: false }];
  (api.get as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({ data: url.startsWith('/shows/7/season') ? episodes : url === '/shows/7/' ? { tmdb_id: 7, title: 'Campus Drivers' } : [] }));
  (api.post as jest.Mock).mockReset().mockResolvedValue({ data: { has: true, ids: [99], count: 1 } });
  useWatchStore.setState({
    fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined), fetchShowRewatchDetail: jest.fn(),
    showRewatchDetail: {}, watchlist: { to_watch: page, up_to_date: page, archived: page },
  } as any);

  await render(<SeasonScreen />);
  await screen.findByText('Ep1: unwatched');
  await act(async () => { await fireEvent.press(screen.getByRole('button', { name: 'tick Ep1' })); });
  await act(async () => { await fireEvent.press(screen.getByRole('button', { name: 'dismiss prompt' })); });

  expect(screen.getByText('Ep1: unwatched')).toBeTruthy();
  expect((api.post as jest.Mock).mock.calls.map(([url]) => url)).toEqual(['/watch-state/catchup-check/']);
});
