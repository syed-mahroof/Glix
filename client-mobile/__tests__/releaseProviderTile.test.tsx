jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/EdgeFade', () => () => null);
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
const mockAdd = jest.fn();
let mockState = { saving: false, failed: false, onWatchlist: false };
jest.mock('../components/QuickPeek', () => ({ usePeekWatchlist: () => ({ ...mockState, add: mockAdd }) }));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: { textPrimary: '#000', textSecondary: '#555', textTertiary: '#888', glassFill: '#fff', hairline: '#ddd' } } }),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import HorizontalMediaList, { type MediaItem } from '../components/HorizontalMediaList';

const p = (id: number, name: string, logo: string | null = `/${id}.jpg`) => ({ provider_id: id, provider_name: name, logo_path: logo });
const card = (title: string, providers?: MediaItem['providers']): MediaItem => ({
  tmdb_id: title.length, media_type: 'tv', title, poster_path: null, vote_average: 8.7, providers,
});

it('labels a card with its single platform', async () => {
  await render(<HorizontalMediaList look="wide" title="New on Streaming" items={[card('Arcane', [p(8, 'Netflix')])]} />);
  expect(screen.getByLabelText('Arcane, on Netflix')).toBeTruthy();
  expect(screen.queryByText(/^\+/, { includeHiddenElements: true })).toBeNull();
});

it('counts the other platforms after the first', async () => {
  await render(<HorizontalMediaList look="wide" title="New on Streaming" items={[card('Frieren', [p(283, 'Crunchyroll'), p(8, 'Netflix'), p(9, 'Prime Video')])]} />);
  expect(screen.getByLabelText('Frieren, on Crunchyroll and 2 more')).toBeTruthy();
  expect(screen.getByText(/\+2 more/, { includeHiddenElements: true })).toBeTruthy();
});

it('shows the platform name when it has no logo', async () => {
  await render(<HorizontalMediaList look="wide" title="New on Streaming" items={[card('Interstellar', [p(191, 'Kanopy', null)])]} />);
  expect(screen.getByText('Kanopy', { includeHiddenElements: true })).toBeTruthy();
});

it('leaves cards without platforms unchanged', async () => {
  await render(<HorizontalMediaList title="Trending" items={[card('Breaking Bad'), card('Chernobyl', [])]} />);
  expect(screen.queryByLabelText(/, on /)).toBeNull();
  expect(screen.queryByText(/^\+/, { includeHiddenElements: true })).toBeNull();
});

it('adds a title from its wide picture once, then shows it is on the list', async () => {
  const view = await render(<HorizontalMediaList look="wide" title="New on Streaming" items={[card('Arcane')]} />);
  await fireEvent.press(screen.getByLabelText('Add Arcane to your watchlist'), { stopPropagation: jest.fn() });
  expect(mockAdd).toHaveBeenCalledTimes(1);
  mockState = { saving: false, failed: false, onWatchlist: true };
  await view.rerender(<HorizontalMediaList look="wide" title="New on Streaming" items={[card('Arcane')]} edgeFade={false} />);
  await fireEvent.press(screen.getByLabelText('Arcane is on your watchlist'), { stopPropagation: jest.fn() });
  expect(mockAdd).toHaveBeenCalledTimes(1);
});

it('ranks ten at most and names each place', async () => {
  const many = Array.from({ length: 15 }, (_, i) => ({ ...card(`Show ${i + 1}`), tmdb_id: i + 1 }));
  await render(<HorizontalMediaList look="rank" title="Top 10 this week" items={many} />);
  expect(screen.getByLabelText('Number 1, Show 1')).toBeTruthy();
  expect(screen.queryByLabelText(/^Number 11/)).toBeNull();
});

it('writes rating and year under a poster, and no zero rating', async () => {
  await render(<HorizontalMediaList title="Popular" items={[{ ...card('Dark'), release_date: '2017-12-01' }, { ...card('Later'), vote_average: 0 }]} />);
  expect(screen.getByText('★ 8.7 · 2017')).toBeTruthy();
  expect(screen.queryByText(/0\.0/)).toBeNull();
});
