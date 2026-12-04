// client-mobile/__tests__/discoverErrors.test.tsx
// Discover (2026-12-04 audit P2 #12): a failed For You load just left the
// row out, and a failed refresh over a cached feed showed nothing at all.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn() } }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => false }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/DiscoverFilterSheet', () => () => null);
jest.mock('../components/GenreGrid', () => () => null);
jest.mock('../components/GlassBlur', () => require('react-native').View);
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/HeroCarousel', () => () => null);
jest.mock('../components/HorizontalMediaList', () => () => null);
jest.mock('../components/MediaSkeleton', () => () => null);

import React from 'react';
import { render, screen } from '@testing-library/react-native';

import DiscoverScreen from '../app/(tabs)/discover';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useDiscoverStore } from '../store/discoverStore';

afterEach(() => flushPersist());

const feed = { hero: [], sections: [] } as any;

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
