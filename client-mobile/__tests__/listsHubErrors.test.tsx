// client-mobile/__tests__/listsHubErrors.test.tsx
// My Lists (2026-12-04 audit P2 #12): a failed load showed "No lists yet",
// and a failed create did nothing visible.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import ListsHubScreen from '../app/lists/index';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useListsStore } from '../store/listsStore';

afterEach(() => flushPersist());

beforeEach(() => {
  useListsStore.setState({ lists: [], listsFetchedAt: null, isLoadingLists: false, error: null });
});

it('shows an error with Retry, not "No lists yet", when the load fails', async () => {
  (api.get as jest.Mock).mockRejectedValue(new Error('Network Error'));
  await render(<ListsHubScreen />);
  expect(await screen.findByText('Retry')).toBeTruthy();
  expect(screen.queryByText('No lists yet')).toBeNull();
});

it('says so when creating a list fails', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: [] });
  (api.post as jest.Mock).mockRejectedValue(new Error('Network Error'));
  await render(<ListsHubScreen />);
  await screen.findByText('No lists yet');
  await fireEvent.changeText(screen.getByPlaceholderText(/list/i), 'Comfort shows');
  await fireEvent(screen.getByPlaceholderText(/list/i), 'submitEditing');
  expect(await screen.findByText(/couldn.t create/i)).toBeTruthy();
});
