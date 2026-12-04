// client-mobile/__tests__/reviewsErrors.test.tsx
// My Reviews (2026-12-04 audit P2 #12): a failed first load left a
// dismissible banner over a blank list, with no way to retry.

jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import ReviewsScreen from '../app/profile/reviews';
import { api } from '../lib/api';

it('shows an error with Retry when the reviews fail to load, and Retry loads them', async () => {
  (api.get as jest.Mock).mockRejectedValueOnce(new Error('Network Error'));
  await render(<ReviewsScreen />);
  expect(await screen.findByText('Retry')).toBeTruthy();

  (api.get as jest.Mock).mockResolvedValue({ data: { count: 0, next: null, previous: null, results: [] } });
  await fireEvent.press(screen.getByText('Retry'));
  expect(await screen.findByText('No show reviews yet')).toBeTruthy();
});
