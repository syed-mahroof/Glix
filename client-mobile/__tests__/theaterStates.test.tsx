// client-mobile/__tests__/theaterStates.test.tsx
// Theater (2026-12-04 audit P2 #12): the empty state flashed before the
// first fetch (and on year switches), and a failed load looked empty.

jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/ArtworkWash', () => () => null);
jest.mock('../components/TheaterVisitSheet', () => () => null);

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TheaterScreen from '../app/lists/theater';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useListsStore } from '../store/listsStore';

afterEach(() => flushPersist());
beforeEach(() => useListsStore.setState({ theaterByYear: {}, isLoadingTheater: false, error: null }));

it('does not flash the empty state when another year request finishes first', async () => {
  let finishCurrentYear!: (v: unknown) => void;
  (api.get as jest.Mock).mockImplementation((_url: string, { params }: any) =>
    params.year === 'all' ? new Promise(() => {}) : new Promise((r) => { finishCurrentYear = r; }));
  const year = String(new Date().getFullYear());
  useListsStore.setState({ theaterByYear: { [year]: { visits: [], available_years: [Number(year)], stats: { visits: 0 } } as any } });
  await render(<TheaterScreen />);
  await fireEvent.press(screen.getByText('All time'));
  await act(async () => {
    finishCurrentYear({ data: { visits: [], available_years: [2026], stats: { visits: 0 } } });
  });
  // "All time" is still loading: no empty state yet.
  expect(screen.queryByText('Your big screen diary starts here')).toBeNull();
});

it('shows an error with Retry, not the empty state, when the load fails', async () => {
  (api.get as jest.Mock).mockRejectedValue(new Error('Network Error'));
  await render(<TheaterScreen />);
  expect(await screen.findByText('Retry')).toBeTruthy();
  expect(screen.queryByText(/No theater visits/)).toBeNull();
});
