// Discover's length filter: quick choices in the sheet, minutes in the request.

jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('../components/PressableScale', () => { const { Pressable } = require('react-native'); return (p: any) => <Pressable {...p} />; });

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import DiscoverFilterSheet from '../components/DiscoverFilterSheet';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { getDiscoverSort, useDiscoverStore } from '../store/discoverStore';

const get = api.get as jest.Mock;
beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: { results: [], page: 1, total_pages: 2, providers: [], regions: [] } });
  useDiscoverStore.setState({ ...useDiscoverStore.getInitialState(), activeSegment: 'movie', filterSheetVisible: true });
});
afterEach(() => flushPersist());

const press = async (name: string) => { await act(async () => { fireEvent.press(screen.getByRole('button', { name })); }); };
const lastFilter = () => get.mock.calls.filter(([url]) => url === '/discover/filter/').at(-1)?.[1].params;

it('movies: a tap on a length sends minutes, on every page', async () => {
  await render(<DiscoverFilterSheet activeSegment="movie" />);
  await press('1h 30m – 2h');
  await press('Show matches');
  expect(lastFilter()).toMatchObject({ type: 'movie', runtime_min: '90', runtime_max: '120', sort: 'popular', page: '1' });
  await act(async () => { await useDiscoverStore.getState().loadMoreFilteredResults(); });
  expect(lastFilter()).toMatchObject({ runtime_min: '90', runtime_max: '120', page: '2' });
});

it('the longest choice has no upper limit', async () => {
  await render(<DiscoverFilterSheet activeSegment="movie" />);
  await press('Over 2h 30m');
  await press('Show matches');
  expect(lastFilter()).toMatchObject({ runtime_min: '151' });
  expect(lastFilter()).not.toHaveProperty('runtime_max');
});

it('shows: offers episode lengths instead, and Any length clears the choice', async () => {
  useDiscoverStore.setState({ activeSegment: 'tv', selectedRuntime: '30-45' });
  await render(<DiscoverFilterSheet activeSegment="tv" />);
  expect(screen.getByText('Episode length')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '1h 30m – 2h' })).toBeNull();
  expect(screen.getByRole('button', { name: '30 – 45m' }).props.accessibilityState).toMatchObject({ selected: true });
  await press('Any length');
  await press('Show matches');
  expect(useDiscoverStore.getState().selectedRuntime).toBeNull();
  expect(useDiscoverStore.getState().isFilterActive()).toBe(false);
});

it('hides Trending while a length is picked, because TMDB cannot combine them', async () => {
  await render(<DiscoverFilterSheet activeSegment="movie" />);
  expect(screen.getByRole('button', { name: 'Trending' })).toBeTruthy();
  await press('Under 1h 30m');
  expect(screen.queryByRole('button', { name: 'Trending' })).toBeNull();
  expect(getDiscoverSort({ ...useDiscoverStore.getState(), selectedRuntime: '1-89' })).toBe('popular');
});

it('switching between movies and shows drops a length the other side does not offer', () => {
  useDiscoverStore.setState({ selectedRuntime: '90-120', selectedLanguage: 'ja' });
  useDiscoverStore.getState().setActiveSegment('tv');
  expect(useDiscoverStore.getState()).toMatchObject({ selectedRuntime: null, selectedLanguage: 'ja' });
  expect(lastFilter()).not.toHaveProperty('runtime_min');
});

it('Clear all clears the length', () => {
  useDiscoverStore.setState({ selectedRuntime: '90-120' });
  expect(useDiscoverStore.getState().isFilterActive()).toBe(true);
  useDiscoverStore.getState().resetFilters();
  expect(useDiscoverStore.getState().selectedRuntime).toBeNull();
});
