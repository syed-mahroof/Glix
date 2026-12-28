jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})) } }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => false }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../lib/motion', () => ({ ...jest.requireActual('../lib/motion'), usePrefersReducedMotion: () => true }));
jest.mock('../components/DiscoverFilterSheet', () => ({ ...jest.requireActual('../components/DiscoverFilterSheet'), __esModule: true, default: () => null }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('../components/GenreGrid', () => () => null);
jest.mock('../components/EdgeFade', () => () => null);
jest.mock('../components/GlassBlur', () => require('react-native').View);
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/HeroCarousel', () => () => null);
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import HorizontalMediaList from '../components/HorizontalMediaList';
import DiscoverScreen from '../app/(tabs)/discover';
import QuickPeekHost, { useQuickPeek } from '../components/QuickPeek';
import TitlePeekPressable from '../components/TitlePeekPressable';
import { useDiscoverStore } from '../store/discoverStore';
import { useWatchStore } from '../store/watchStore';
import { flushPersist } from '../lib/persistStorage';

const mockPush = jest.fn();
beforeEach(() => {
  jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation((cb: any) => cb(30, 172, 130, 195));
});

it.each(['tv', 'movie'] as const)('previews %s search results and keeps the normal details route', async (type) => {
  const item = { tmdb_id: 4, title: 'Find me', media_type: type, poster_path: null, backdrop_path: null,
    release_date: '2024-01-01', vote_average: 8, overview: 'Search preview' };
  useDiscoverStore.setState({ ...useDiscoverStore.getInitialState(), runSearch: jest.fn(), searchQuery: 'Find', searchResults: [item] });
  mockPush.mockClear();
  await render(<DiscoverScreen />);
  await fireEvent(screen.getByText('Find me'), 'longPress', { nativeEvent: { pageX: 46, pageY: 230 } });
  expect(screen.getByText('Search preview')).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Details'));
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: type === 'movie' ? '/movie/4' : '/show/4' }));
});

it.each(['tv', 'movie'] as const)('keeps the %s recommendation tap and Details action identical', async (type) => {
  const onPress = jest.fn();
  const item = { tmdb_id: 5, title: 'Recommended', media_type: type, poster_path: null,
    release_date: '2025-05-01', vote_average: 7.5, overview: 'A related title' };
  await render(<TitlePeekPressable item={item} onPress={onPress}><Text>Poster</Text></TitlePeekPressable>);
  await fireEvent.press(screen.getByText('Poster'));
  expect(onPress).toHaveBeenCalledTimes(1);
  await fireEvent(screen.getByText('Poster'), 'longPress', { nativeEvent: { pageX: 80, pageY: 270 } });
  expect(screen.getByText('A related title')).toBeTruthy();
  expect(onPress).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByLabelText('Details'));
  expect(onPress).toHaveBeenCalledTimes(2);
});

it.each(['tv', 'movie'] as const)('opens filtered %s matches without clearing filters', async (type) => {
  const item = { tmdb_id: 6, title: 'Match', media_type: type, poster_path: null, backdrop_path: null,
    release_date: null, vote_average: 8, overview: 'Filtered preview' };
  useDiscoverStore.setState({ ...useDiscoverStore.getInitialState(), activeSegment: type, selectedLanguage: 'fr', filteredResults: [item] });
  await render(<DiscoverScreen />);
  await fireEvent(screen.getByText('Match'), 'longPress', { nativeEvent: { pageX: 60, pageY: 140 } });
  expect(screen.getByText('Filtered preview')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Close quick peek'));
  expect(useDiscoverStore.getState().selectedLanguage).toBe('fr');
});

it.each(['movie', 'show'] as const)('keeps %s library actions in the floating preview', async (kind) => {
  const run = jest.fn();
  function Card() {
    const props = useQuickPeek(() => ({ kind, tmdbId: 7, title: 'Title', posterPath: null,
      action: { label: 'Mark watched', run } }), false);
    return <Pressable {...props}><Text>Hold</Text></Pressable>;
  }
  await render(<><Card /><QuickPeekHost /></>);
  await fireEvent(screen.getByText('Hold'), 'longPress', { nativeEvent: { pageX: 80, pageY: 270 } });
  expect(screen.getByLabelText('Dismiss quick peek')).toBeTruthy();
  expect(screen.getByLabelText('Add to list')).toBeTruthy();
  expect(screen.getByLabelText('Open Title')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Mark watched'));
  expect(run).toHaveBeenCalledTimes(1);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  return flushPersist();
});

it('cancels when scrolling takes the responder and suppresses the ordinary tap after a hold', async () => {
  jest.useFakeTimers();
  mockPush.mockClear();
  const peek = jest.fn();
  const items = [{ title: 'Poster', media_type: 'tv' as const, tmdb_id: 1, poster_path: null, vote_average: 8 }];
  await render(<HorizontalMediaList title="Trending" items={items} onPeek={peek} />);
  const card = screen.getByText('Poster');
  const event = { persist: jest.fn(), currentTarget: 1, nativeEvent: { pageX: 80, pageY: 200 } };
  await fireEvent(card, 'responderGrant', event);
  await fireEvent(card, 'responderTerminate', event);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(peek).not.toHaveBeenCalled();
  await fireEvent(card, 'responderGrant', event);
  await act(async () => { jest.advanceTimersByTime(379); });
  expect(peek).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(1); });
  await fireEvent(card, 'responderRelease', event);
  expect(peek).toHaveBeenCalledWith(expect.objectContaining({ x: 95, y: 269.5 }));
  expect(mockPush).not.toHaveBeenCalled();
});

it.each(['tv', 'movie'] as const)('previews %s posters from every Discover row without navigating on hold', async (type) => {
  const item = { tmdb_id: 81, media_type: type, vote_average: 7.9, poster_path: null, backdrop_path: null,
    overview: 'Something happens.', release_date: '2023-05-01', title: 'Trending pick' };
  const feed = { type, hero: [], sections: [{ id: 'trending', title: 'Trending', items: [item] }] };
  const releases = { id: 'new', title: 'New releases', subtitle: 'Local', items: [{ ...item, title: 'Release pick' }] };
  useDiscoverStore.setState({ ...useDiscoverStore.getInitialState(), activeSegment: type,
    feedData: { tv: feed, movie: feed }, releases: { tv: releases, movie: releases },
    forYou: { tv: [], movie: [], [type]: [{ ...item, title: 'Personal pick', reason: 'For you' }] },
  });
  const add = jest.fn().mockResolvedValue(true);
  useWatchStore.setState(type === 'movie' ? { addMovieToWatchlist: add } : { addShowToWatchlist: add });
  mockPush.mockClear();
  await render(<DiscoverScreen />);
  for (const title of ['Personal pick', 'Release pick', 'Trending pick']) {
    await fireEvent(screen.getByText(title), 'longPress', { nativeEvent: { pageX: 95, pageY: 270 } });
    expect(screen.getByText('Something happens.')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    if (title === 'Personal pick') {
      await fireEvent.press(screen.getByRole('button', { name: 'Watchlist' }));
      expect(add).toHaveBeenCalledWith(81);
      expect(await screen.findByText('On watchlist')).toBeTruthy();
    }
    if (title === 'Trending pick') {
      await fireEvent.press(screen.getByRole('button', { name: 'Details' }));
      expect(mockPush).toHaveBeenCalledTimes(1);
    } else {
      await fireEvent.press(screen.getByLabelText(title === 'Release pick' ? 'Dismiss quick peek' : 'Close quick peek'));
    }
    expect(screen.queryByText('Something happens.')).toBeNull();
  }
  await fireEvent.press(screen.getByText('Trending pick'));
  expect(mockPush).toHaveBeenCalledTimes(2);
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: type === 'tv' ? '/show/81' : '/movie/81' }));
});
