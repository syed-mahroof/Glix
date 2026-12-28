// Episode page: the number strip moves between episodes in place, the Next
// card points on (into the next season too), and the lime moves from Mark
// watched to that card once the episode is watched.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: mockPush, canGoBack: () => true }), useLocalSearchParams: () => ({ id: '11' }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => { const { Pressable } = require('react-native'); return (p: any) => <Pressable accessibilityRole="button" {...p} />; });
jest.mock('../components/ArtworkWash', () => () => null);
jest.mock('../components/CascadeModal', () => () => null);
jest.mock('../components/Snackbar', () => () => null);
jest.mock('../components/ProviderBadge', () => ({ ProviderBadge: () => null }));

import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import EpisodeDetailScreen from '../app/episode/[id]';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { darkTheme } from '../lib/theme';
import { useWatchStore } from '../store/watchStore';

afterEach(() => flushPersist());

const LIME = darkTheme.colors.accentFill;
const ep = (season: number, number: number, extra = {}) => ({
  tmdb_id: season * 10 + number, season_number: season, episode_number: number, title: `S${season} Ep${number}`,
  overview: `Story ${season}${number}`, air_date: '2020-01-01', runtime_minutes: 40, still_path: null, is_watched: false, ...extra,
});
const seasons: Record<number, any[]> = { 1: [ep(1, 1), ep(1, 2)], 2: [ep(2, 1)] };
const person = { person_id: 5, name: 'Adam Scott', character: 'Mark', profile_path: null };

function serve(showExtra: object = { total_seasons: 2 }, overrides: Record<string, () => Promise<any>> = {}) {
  (api.get as jest.Mock).mockReset().mockImplementation((url: string) => {
    if (url in overrides) return overrides[url]();
    const season = url.match(/^\/shows\/7\/season\/(\d+)\/$/);
    if (season) return seasons[+season[1]] ? Promise.resolve({ data: seasons[+season[1]] }) : Promise.reject(new Error('404'));
    const one = url.match(/^\/episodes\/(\d+)\/$/);
    if (one) {
      const found = Object.values(seasons).flat().find((e) => e.tmdb_id === +one[1]);
      return Promise.resolve({ data: { ...found, interaction: null, show: { tmdb_id: 7, title: 'Severance', ...showExtra },
        credits: { cast: [person], guest_stars: [], directors: [], writers: [] } } });
    }
    return Promise.resolve({ data: [] });
  });
}

const bulk = jest.fn();
beforeEach(() => {
  mockPush.mockReset();
  bulk.mockReset().mockResolvedValue(true);
  (api.post as jest.Mock).mockReset().mockResolvedValue({ data: { has: false, ids: [] } });
  useWatchStore.setState({
    fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined), fetchShowRewatchDetail: jest.fn(),
    bulkToggleWatchState: bulk, showRewatchDetail: {},
    watchlist: { to_watch: { results: [] }, up_to_date: { results: [] }, archived: { results: [] } },
  } as any);
});

const fill = (label: RegExp) => StyleSheet.flatten(screen.getByRole('button', { name: label }).props.style).backgroundColor;
const press = async (label: string | RegExp) => { await act(async () => { fireEvent.press(screen.getByRole('button', { name: label })); }); };

it('jumps to an episode from the strip without leaving the page', async () => {
  serve();
  await render(<EpisodeDetailScreen />);
  await screen.findByRole('button', { name: 'Episode 2' });
  expect(screen.getByText(/Episode 1 of 2/)).toBeTruthy();
  await press('Episode 2');
  expect(screen.getByText('S1 Ep2')).toBeTruthy();
  expect(api.get).toHaveBeenCalledWith('/episodes/12/');
  expect(mockPush).not.toHaveBeenCalled();
});

it('moves the lime from Mark watched to the next episode', async () => {
  serve();
  await render(<EpisodeDetailScreen />);
  await screen.findByRole('button', { name: /^Next episode/ });
  expect(fill(/^Mark watched/)).toBe(LIME);
  expect(fill(/^Next episode/)).not.toBe(LIME);
  await press(/^Mark watched/);
  await waitFor(() => expect(bulk).toHaveBeenCalledWith([11], true));
  expect(fill(/^Watched/)).not.toBe(LIME);
  expect(fill(/^Next episode/)).toBe(LIME);
  expect(screen.getByRole('button', { name: 'Episode 1, watched' })).toBeTruthy();
});

it('points at the next season after the last episode, and nowhere after the end', async () => {
  serve();
  await render(<EpisodeDetailScreen />);
  await screen.findByRole('button', { name: 'Episode 2' });
  await press('Episode 2');
  await press(/^Next season, S02E01/);
  expect(screen.getByText('S2 Ep1')).toBeTruthy();
  await waitFor(() => expect(screen.getByText(/Episode 1 of 1/)).toBeTruthy());
  expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith('/shows/7/season/3/');
});

it('shows no Next card when an older server names no season count and the next season is missing', async () => {
  serve({}, { '/shows/7/season/2/': () => Promise.reject(new Error('404')) });
  await render(<EpisodeDetailScreen />);
  await screen.findByRole('button', { name: 'Episode 2' });
  await press('Episode 2');
  expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull();
  expect(screen.getByRole('button', { name: /^Mark watched/ })).toBeTruthy();
});

it('keeps a tick made before the page details arrive', async () => {
  let arrive!: (v: any) => void;
  serve(undefined, { '/episodes/12/': () => new Promise((resolve) => { arrive = resolve; }) });
  await render(<EpisodeDetailScreen />);
  await screen.findByRole('button', { name: 'Episode 2' });
  await press('Episode 2');
  await press(/^Mark watched/);
  await waitFor(() => expect(bulk).toHaveBeenCalledWith([12], true));
  await act(async () => { arrive({ data: { ...ep(1, 2), interaction: null, show: { tmdb_id: 7, title: 'Severance', total_seasons: 2 }, credits: { cast: [], guest_stars: [], directors: [], writers: [] } } }); });
  expect(screen.getByRole('button', { name: /^Watched/ })).toBeTruthy();
});

it('votes for the MVP by face', async () => {
  serve();
  await render(<EpisodeDetailScreen />);
  const face = () => screen.getByRole('button', { name: /^Adam Scott/ });
  await screen.findByRole('button', { name: /^Adam Scott/ });
  await press(/^Adam Scott/);
  expect(api.post).toHaveBeenCalledWith('/episode/interaction/', { episode_id: 11, mvp_character_id: 5, mvp_character_name: 'Mark' });
  expect(face().props.accessibilityState).toMatchObject({ selected: true });
});

it('opens the comments of this episode', async () => {
  serve();
  await render(<EpisodeDetailScreen />);
  await screen.findByRole('button', { name: /^Comments/ });
  await press(/^Comments/);
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/show/[id]/comments', params: { id: '7', episode: '11', label: 'S01E01', title: 'Severance' } });
});
