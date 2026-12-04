// client-mobile/__tests__/searchStaleResults.test.tsx
// Search races (2026-12-04 audit P2 #14): an older, slower response could
// land after a newer one (or after the box was cleared) and replace it.

// search.tsx uses the default export, socialStore the named one: same object.
jest.mock('../lib/api', () => { const api = { get: jest.fn() }; return { __esModule: true, api, default: api }; });
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import SearchScreen from '../app/search';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useSocialStore } from '../store/socialStore';

const deferred = () => { let resolve!: (v: unknown) => void; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const show = (title: string) => ({ tmdb_id: title.length, title, poster_path: null, first_air_date: '2020-01-01', overview: '', vote_average: 0 });

afterEach(() => flushPersist());
// Past the screen's 400 ms debounce.
const debounce = () => act(() => new Promise<void>((r) => setTimeout(r, 500)));

it('keeps the newest show results when an older search answers last', async () => {
  const older = deferred();
  const newer = deferred();
  (api.get as jest.Mock).mockImplementation((url: string, config?: any) =>
    url !== '/search/shows/' ? new Promise(() => {}) : config.params.query === 'lost' ? older.promise : newer.promise);
  await render(<SearchScreen />);
  const input = screen.getByLabelText('Search shows');

  await fireEvent.changeText(input, 'lost');
  await debounce();
  await fireEvent.changeText(input, 'lost girl');
  await debounce();

  await act(async () => { newer.resolve({ data: { results: [show('Lost Girl')] } }); });
  await act(async () => { older.resolve({ data: { results: [show('Lost')] } }); });
  expect(screen.getByText('Lost Girl')).toBeTruthy();
  expect(screen.queryByText('Lost')).toBeNull();
});

it('keeps the newest people results when an older search answers last', async () => {
  const older = deferred();
  const newer = deferred();
  (api.get as jest.Mock).mockReset().mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
  const first = useSocialStore.getState().searchUsers('sa');
  const second = useSocialStore.getState().searchUsers('sam');
  newer.resolve({ data: { results: [{ username: 'sam' }] } });
  await second;
  older.resolve({ data: { results: [{ username: 'sarah' }] } });
  await first;
  expect(useSocialStore.getState().searchResults.map((u) => u.username)).toEqual(['sam']);
});
