// client-mobile/__tests__/communityErrors.test.tsx
// Community Discussions (2026-12-04 audit P2 #12): a failed load showed the
// error banner AND "Add shows to your watchlist…", as if the feed were empty.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);

import React from 'react';
import { render, screen } from '@testing-library/react-native';

import CommunityScreen from '../app/community';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';

afterEach(() => flushPersist());

it('shows an error with Retry, not the empty-feed hint, when Discussions fail to load', async () => {
  (api.get as jest.Mock).mockRejectedValue(new Error('Network Error'));
  await render(<CommunityScreen />);
  expect(await screen.findByText('Retry')).toBeTruthy();
  expect(screen.queryByText(/Add shows to your watchlist/)).toBeNull();
});
