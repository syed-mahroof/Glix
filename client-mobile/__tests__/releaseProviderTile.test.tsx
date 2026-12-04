jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/EdgeFade', () => () => null);
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: { textPrimary: '#000', textSecondary: '#555', textTertiary: '#888', glassFill: '#fff', hairline: '#ddd' } } }),
}));

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import HorizontalMediaList, { type MediaItem } from '../components/HorizontalMediaList';

const p = (id: number, name: string, logo: string | null = `/${id}.jpg`) => ({ provider_id: id, provider_name: name, logo_path: logo });
const card = (title: string, providers?: MediaItem['providers']): MediaItem => ({
  tmdb_id: title.length, media_type: 'tv', title, poster_path: null, vote_average: 8.7, providers,
});

it('labels a card with its single platform', async () => {
  await render(<HorizontalMediaList title="New on Streaming" items={[card('Arcane', [p(8, 'Netflix')])]} />);
  expect(screen.getByLabelText('Arcane, on Netflix')).toBeTruthy();
  expect(screen.queryByText(/^\+/, { includeHiddenElements: true })).toBeNull();
});

it('shows two tiles and a +N pill for three platforms', async () => {
  await render(<HorizontalMediaList title="New on Streaming" items={[card('Frieren', [p(283, 'Crunchyroll'), p(8, 'Netflix'), p(9, 'Prime Video')])]} />);
  expect(screen.getByLabelText('Frieren, on Crunchyroll and 2 more')).toBeTruthy();
  expect(screen.getByText('+1', { includeHiddenElements: true })).toBeTruthy();
});

it('shows the platform name when it has no logo', async () => {
  await render(<HorizontalMediaList title="New on Streaming" items={[card('Interstellar', [p(191, 'Kanopy', null)])]} />);
  expect(screen.getByText('Kanopy', { includeHiddenElements: true })).toBeTruthy();
});

it('leaves cards without platforms unchanged', async () => {
  await render(<HorizontalMediaList title="Trending" items={[card('Breaking Bad'), card('Chernobyl', [])]} />);
  expect(screen.queryByLabelText(/, on /)).toBeNull();
  expect(screen.queryByText(/^\+/, { includeHiddenElements: true })).toBeNull();
});
