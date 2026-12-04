// client-mobile/__tests__/seasonLoadError.test.tsx
// Season screen (2026-12-04 audit P2 #12): a failed load drew "0 of 0
// aired episodes watched" under a small banner instead of an error + Retry.


jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({ id: '7', season: '1' }) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => { const Icon = require('react-native').View; return { ArrowLeft: Icon, CheckCheck: Icon, X: Icon }; });
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/ArtworkWash', () => () => null);
jest.mock('../components/CascadeModal', () => () => null);
jest.mock('../components/ContinueWatchingCard', () => ({ ContinueWatchingCard: () => null }));
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/ProgressRing', () => ({ ProgressRing: () => null }));
jest.mock('../components/Snackbar', () => () => null);
jest.mock('../components/ErrorState', () => {
  const { Pressable, Text } = require('react-native');
  return ({ message, onRetry }: any) => (<Pressable onPress={onRetry}><Text>{message}</Text><Text>Retry</Text></Pressable>);
});

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import SeasonScreen from '../app/show/[id]/season/[season]';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useWatchStore } from '../store/watchStore';

afterEach(() => flushPersist());

it('shows an error with Retry instead of "0 of 0" when the season fails to load', async () => {
  const page = { count: 0, next: null, previous: null, results: [] };
  useWatchStore.setState({
    fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined), fetchShowRewatchDetail: jest.fn(),
    showRewatchDetail: {}, watchlist: { to_watch: page, up_to_date: page, archived: page },
  } as any);
  (api.get as jest.Mock).mockRejectedValue(new Error('Network Error'));

  await render(<SeasonScreen />);
  expect(await screen.findByText('Retry')).toBeTruthy();
  expect(screen.queryByText(/of 0 aired episodes/)).toBeNull();

  (api.get as jest.Mock).mockResolvedValue({ data: [] });
  await fireEvent.press(screen.getByText('Retry'));
  const seasonCalls = (api.get as jest.Mock).mock.calls.filter(([url]) => url === '/shows/7/season/1/');
  expect(seasonCalls).toHaveLength(2); // first load + Retry
});
