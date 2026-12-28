// client-mobile/__tests__/discoverErrors.test.tsx
// Discover (2026-12-04 audit P2 #12): a failed For You load just left the
// row out, and a failed refresh over a cached feed showed nothing at all.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn() } }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: jest.fn(() => false) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/DiscoverFilterSheet', () => ({ ...jest.requireActual('../components/DiscoverFilterSheet'), __esModule: true, default: () => null }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('../components/GenreGrid', () => () => null);
jest.mock('../components/GlassBlur', () => require('react-native').View);
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/HeroCarousel', () => () => null);
jest.mock('../components/HorizontalMediaList', () => ({ title, items }: { title: string; items: unknown[] }) => {
  const { Text } = require('react-native');
  return items.length ? <Text>{title}</Text> : null;
});
jest.mock('../components/MediaSkeleton', () => () => null);

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import DiscoverScreen from '../app/(tabs)/discover';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useScreenActive } from '../lib/useScreenActive';
import { type DiscoverMediaItem, useDiscoverStore } from '../store/discoverStore';
import { useWatchStore } from '../store/watchStore';

beforeEach(() => {
  useDiscoverStore.setState(useDiscoverStore.getInitialState(), true);
  (useScreenActive as jest.Mock).mockReturnValue(false);
  (api.get as jest.Mock).mockReset().mockImplementation(() => new Promise(() => {}));
});
afterEach(() => flushPersist());

const feed = { hero: [], sections: [] } as any;

it('lifts For You only when it follows a hero', async () => {
  const featured = { ...feed, hero: [{ title: 'Dune' }] };
  useDiscoverStore.setState({
    feedData: { tv: featured, movie: feed },
    forYou: { tv: [{ title: 'Arcane' }], movie: [{ title: 'Arrival' }] },
  } as any);
  await render(<DiscoverScreen />);
  expect(screen.getByText('For You').parent).toHaveStyle({ marginTop: -38 });
  await act(async () => { useDiscoverStore.getState().setActiveSegment('movie'); });
  expect(screen.getByText('For You').parent).not.toHaveStyle({ marginTop: -38 });
});

it('loads recommendations once per segment and refreshes them after watch progress changes', async () => {
  (useScreenActive as jest.Mock).mockReturnValue(true);
  const get = api.get as jest.Mock;
  get.mockImplementation((url: string) => {
    if (url.startsWith('/discover/feed/')) return Promise.resolve({ data: feed });
    if (url === '/discover/releases/') return Promise.resolve({ data: { title: 'Releases', subtitle: '', items: [] } });
    return Promise.resolve({ data: [] });
  });
  useWatchStore.setState({ analyticsDirtyAt: 1 });
  const count = (type: string) => get.mock.calls.filter(([url, config]) =>
    url === '/recommendations/for-you/' && config.params.type === type,
  ).length;

  await render(<DiscoverScreen />);
  expect(count('tv')).toBe(1);
  await act(async () => { useDiscoverStore.getState().setActiveSegment('movie'); });
  expect(count('movie')).toBe(1);
  await act(async () => { useDiscoverStore.getState().setActiveSegment('tv'); });
  expect(count('tv')).toBe(1);
  await act(async () => { useWatchStore.setState({ analyticsDirtyAt: Date.now() }); });
  expect(count('tv')).toBe(2);
  await act(async () => { useDiscoverStore.getState().setActiveSegment('movie'); });
  expect(count('movie')).toBe(2);
});

it('says when For You failed and offers a retry', async () => {
  useDiscoverStore.setState({
    feedData: { tv: feed, movie: feed }, feedError: null,
    forYou: { tv: [], movie: [] }, forYouError: 'Network Error',
  } as any);
  await render(<DiscoverScreen />);
  expect(screen.getByText(/Recommendations unavailable/)).toBeTruthy();
});

it('says when a refresh failed even though a cached feed is showing', async () => {
  (api.get as jest.Mock).mockRejectedValue(new Error('Network Error'));
  useDiscoverStore.setState({ feedData: { tv: feed, movie: feed }, feedError: null, forYouError: null } as any);
  await render(<DiscoverScreen />);
  expect(await screen.findByText(/Couldn.t refresh/)).toBeTruthy();
});

it('reuses a recent query, clears the input separately from history, and returns to the filters', async () => {
  useDiscoverStore.setState({ recentSearches: ['Arcane'], selectedGenreId: 10759, selectedLanguage: 'ja' });
  await render(<DiscoverScreen />);
  const input = screen.getByLabelText('Search shows and movies');
  await fireEvent(input, 'focus');
  await fireEvent.press(screen.getByText('Arcane'));
  expect(screen.getByDisplayValue('Arcane')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Clear search input'));
  expect(screen.getByText('Arcane')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Clear recent searches'));
  expect(screen.queryByText('Arcane')).toBeNull();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByLabelText('Remove Japanese filter')).toBeTruthy();
});

it('uses a featured title as a suggestion and renders the actual search result as a labeled row', async () => {
  const title: DiscoverMediaItem = {
    tmdb_id: 1, title: 'Severance', media_type: 'tv', release_date: '2022-02-18',
    poster_path: null, backdrop_path: null, vote_average: 8, overview: '',
  };
  useDiscoverStore.setState({ feedData: { tv: { ...feed, hero: [title] }, movie: null } });
  (api.get as jest.Mock).mockImplementation((url: string) => url.startsWith('/search/universal/')
    ? Promise.resolve({ data: { results: [title], page: 1, total_pages: 1 } })
    : new Promise(() => {}));
  await render(<DiscoverScreen />);
  await fireEvent(screen.getByLabelText('Search shows and movies'), 'focus');
  await fireEvent.press(screen.getByRole('button', { name: 'Search for Severance' }));
  expect(await screen.findByRole('button', { name: 'Severance, Series · 2022' })).toBeTruthy();
  expect(useDiscoverStore.getState().recentSearches).toEqual(['Severance']);
});

it('keeps the current page visible and retries only the failed search page', async () => {
  const title: DiscoverMediaItem = {
    tmdb_id: 1, title: 'Severance', media_type: 'tv', release_date: '2022-02-18',
    poster_path: null, backdrop_path: null, vote_average: 8, overview: '',
  };
  let nextPageRequests = 0;
  useDiscoverStore.setState({ feedData: { tv: { ...feed, hero: [title] }, movie: null } });
  (api.get as jest.Mock).mockImplementation((url: string) => {
    if (url.includes('&page=2')) {
      nextPageRequests += 1;
      if (nextPageRequests === 1) return Promise.reject(new Error('Temporary error'));
      return Promise.resolve({ data: { results: [{ ...title, tmdb_id: 2, title: 'Second title' }], page: 2, total_pages: 2 } });
    }
    if (url.startsWith('/search/universal/')) {
      return Promise.resolve({ data: { results: [title], page: 1, total_pages: 2 } });
    }
    return new Promise(() => {});
  });
  await render(<DiscoverScreen />);
  await fireEvent(screen.getByLabelText('Search shows and movies'), 'focus');
  await fireEvent.press(screen.getByRole('button', { name: 'Search for Severance' }));
  expect(await screen.findByRole('button', { name: 'Severance, Series · 2022' })).toBeTruthy();

  await act(async () => { await useDiscoverStore.getState().loadMoreSearchResults(); });
  const retry = await screen.findByRole('button', { name: 'Retry loading more' });
  expect(screen.getByRole('button', { name: 'Severance, Series · 2022' })).toBeTruthy();
  await fireEvent.press(retry);
  expect(await screen.findByRole('button', { name: 'Second title, Series · 2022' })).toBeTruthy();
  expect(nextPageRequests).toBe(2);
});

it('removes a provider and its implicit sort without clearing other filters or the country', async () => {
  const store = useDiscoverStore.getState();
  useDiscoverStore.setState({ watchRegion: 'GB', providerOptions: [{ provider_id: 8, provider_name: 'Netflix', logo_path: null }] });
  store.applyFilters({ selectedProviderIds: [8], selectedLanguage: 'ja' });
  expect(api.get).toHaveBeenCalledWith('/discover/filter/', expect.objectContaining({
    params: expect.objectContaining({ providers: '8', sort: 'popular', region: 'GB' }),
  }));
  await render(<DiscoverScreen />);
  await fireEvent.press(screen.getByLabelText('Remove Netflix filter'));
  expect(useDiscoverStore.getState()).toMatchObject({ selectedProviderIds: [], selectedLanguage: 'ja', watchRegion: 'GB', sortOrder: 'trending' });
  expect(api.get).toHaveBeenCalledWith('/discover/filter/', expect.objectContaining({
    params: expect.objectContaining({ language: 'ja', sort: 'trending' }),
  }));
  expect(screen.getByLabelText('Remove Japanese filter')).toBeTruthy();
});

it('shows the length as a chip that can be removed on its own', async () => {
  useDiscoverStore.setState({ activeSegment: 'movie' });
  useDiscoverStore.getState().applyFilters({ selectedRuntime: '90-120', selectedLanguage: 'ja' });
  await render(<DiscoverScreen />);
  await fireEvent.press(screen.getByLabelText('Remove 1h 30m – 2h filter'));
  expect(useDiscoverStore.getState()).toMatchObject({ selectedRuntime: null, selectedLanguage: 'ja' });
});

it('has no glass strip behind the header, only glass on the controls themselves', async () => {
  await render(<DiscoverScreen />);
  const glass = screen.container.queryAll((node) => node.props.intensity !== undefined);
  expect(glass.length).toBeGreaterThan(0);
  expect(glass.map((node) => node.props.intensity)).not.toContain(80);
});
