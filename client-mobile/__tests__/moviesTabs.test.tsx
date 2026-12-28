// client-mobile/__tests__/moviesTabs.test.tsx
// 2026-12-26: the Movies hub has two main tabs with list/grid beside them;
// Watched opens with the most recently watched movie first.

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ data, renderItem }: any) => data.map((item: any, index: number) => {
    const { Fragment, createElement } = require('react');
    return createElement(Fragment, { key: index }, renderItem({ item, index }));
  }),
}));
jest.mock('../lib/flashListLayout', () => ({ clearFlashListLayoutCacheOnChange: (_: string, next: string) => next }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/RowSkeleton', () => () => null);
jest.mock('../components/SwipeWatched', () => ({ useSwipeUndo: () => ({ swipe: jest.fn(), undoBar: null }) }));
jest.mock('../components/MovieRow', () => ({ title }: any) => require('react').createElement(require('react-native').Text, { testID: 'row' }, title));
jest.mock('../components/MoviePosterCard', () => ({ title }: any) => require('react').createElement(require('react-native').Text, { testID: 'poster' }, title));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../store/preferencesStore', () => {
  const store = require('zustand').create((set: any) => ({
    layouts: { movies: 'list', shows: 'list' },
    setLayoutForScope: (scope: string, layout: string) => set((s: any) => ({ layouts: { ...s.layouts, [scope]: layout } })),
  }));
  return { usePreferencesStore: store, useLayoutFor: (scope: string) => store((s: any) => s.layouts[scope]) };
});
jest.mock('../store/watchStore', () => {
  const movie = (tmdb_id: number, title: string, watched_at: string | null) => ({
    updated_at: '2026-12-01T00:00:00Z', watched_at,
    movie: { tmdb_id, title, poster_path: null, runtime_minutes: 100, genres_string: '', release_date: '2020-01-01', is_watched: !!watched_at },
  });
  return {
    useWatchStore: require('zustand').create(() => ({
      movieWatchlist: {
        watch_next: [movie(1, 'Saved', null)],
        watched: [movie(2, 'Seen in May', '2026-05-01T00:00:00Z'), movie(3, 'Seen in July', '2026-07-01T00:00:00Z'), movie(4, 'Seen in June', '2026-06-01T00:00:00Z')],
      },
      isLoadingMovies: false, error: null, clearError: jest.fn(), fetchMovieWatchlist: jest.fn().mockResolvedValue(undefined), toggleMovieWatchState: jest.fn(),
    })),
  };
});

import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import MoviesScreen from '../app/(tabs)/movies';
import { usePreferencesStore } from '../store/preferencesStore';

const titles = (id = 'row') => screen.getAllByTestId(id).map((row) => row.props.children);

beforeEach(() => { mockParams = {}; });

it('has two main tabs, 50 high, and opens on Watch next', async () => {
  await render(<MoviesScreen />);
  expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual(['Watch next', 'Watched']);
  expect(screen.getByRole('tab', { name: 'Watch next', selected: true })).toBeTruthy();
  expect(StyleSheet.flatten(screen.getByTestId('segmented-control').props.style).minHeight).toBe(50);
  expect(titles()).toEqual(['Saved']);
});

it('shows watched movies with the most recently watched first', async () => {
  await render(<MoviesScreen />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Watched' }));
  expect(titles()).toEqual(['Seen in July', 'Seen in June', 'Seen in May']);
});

it('switches the movies between list and grid with one button, and leaves shows alone', async () => {
  await render(<MoviesScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Switch to grid view' }));
  expect(titles('poster')).toEqual(['Saved']);
  expect((usePreferencesStore.getState() as any).layouts).toEqual({ movies: 'grid', shows: 'list' });
  await fireEvent.press(screen.getByRole('button', { name: 'Switch to list view' }));
  expect(titles()).toEqual(['Saved']);
});

it('opens the tab a link asks for', async () => {
  mockParams = { highlightFilter: 'WATCHED' };
  await render(<MoviesScreen />);
  expect(screen.getByRole('tab', { name: 'Watched', selected: true })).toBeTruthy();
});
