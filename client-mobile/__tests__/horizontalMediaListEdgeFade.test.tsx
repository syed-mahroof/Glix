// The For You rail sits over the Discover hero's colour wash; page-black side
// fades there read as black bars with a hard top edge (2026-12-05).
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('../components/QuickPeek', () => ({ usePeekWatchlist: jest.fn() }));
jest.mock('../components/EdgeFade', () => {
  const { View } = require('react-native');
  return () => <View testID="edge-fade" />;
});

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import HorizontalMediaList, { type MediaItem } from '../components/HorizontalMediaList';

const items: MediaItem[] = [{ tmdb_id: 1, media_type: 'tv', title: 'A', poster_path: null, vote_average: 7 }];

it('keeps side fades by default', async () => {
  await render(<HorizontalMediaList title="Trending" items={items} />);
  expect(screen.queryByTestId('edge-fade')).toBeTruthy();
});

it('drops them when edgeFade is off', async () => {
  await render(<HorizontalMediaList title="For You" items={items} edgeFade={false} />);
  expect(screen.queryByTestId('edge-fade')).toBeNull();
});
