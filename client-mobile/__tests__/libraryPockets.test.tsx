const mockPush = jest.fn();
jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})) } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-image', () => ({ Image: (props: any) => { const { View } = require('react-native'); return <View testID={props.source?.uri} />; } }));
jest.mock('../components/PosterTint', () => ({ __esModule: true, default: () => null, TINT_QUIET: { dark: '#fff', light: '#000' } }));
jest.mock('../components/ToriiIcon', () => () => null);
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import LibraryPockets from '../components/LibraryPockets';
import { useListsStore } from '../store/listsStore';
import { useWatchStore } from '../store/watchStore';

const show = (id: number, anime = false) => ({
  show: { tmdb_id: id, title: `Show ${id}`, poster_path: `/s${id}.jpg`, genres: anime ? ['Animation'] : ['Drama'], original_language: anime ? 'ja' : 'en', episodes: [] },
}) as any;
const movie = (id: number) => ({ movie: { tmdb_id: id, title: `Movie ${id}`, poster_path: null, genres_string: 'Drama', original_language: 'en' } }) as any;
const pile = (results: any[]) => ({ count: results.length, results, next: null }) as any;
const posters = () => screen.queryAllByTestId(/image\.tmdb\.org/).map((node) => node.props.testID.split('w185')[1]);

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  useListsStore.setState({ lists: [], listsFetchedAt: 1 });
  useWatchStore.setState({ watchlistSyncedAt: 1, isLoadingWatchlist: false, isLoadingMovies: false,
    watchlist: { to_watch: pile([]), up_to_date: pile([]), archived: pile([]) } as any, movieWatchlist: { watch_next: [], watched: [] } as any });
});
afterEach(() => jest.useRealTimers());

it('says what waits, keeps anime apart, and opens each page', async () => {
  useWatchStore.setState({
    watchlist: { to_watch: pile([show(1), show(2), show(9, true)]), up_to_date: pile([show(3), show(4)]), archived: pile([]) } as any,
    movieWatchlist: { watch_next: [], watched: [movie(5)] } as any,
  });
  useListsStore.setState({ lists: [{ id: 1, name: 'A', cover_posters: ['/l1.jpg', '/l1.jpg'] }] as any });
  await render(<LibraryPockets />);
  for (const [name, href] of [
    ['My Shows, 2 to watch', '/profile/shows'], ['My Movies, 1 movie', '/profile/movies'],
    ['My Anime, 1 to watch', '/profile/anime'], ['My Lists, 1 list', '/lists'],
  ]) {
    await fireEvent.press(screen.getByLabelText(name));
    expect(mockPush).toHaveBeenLastCalledWith(href);
  }
  // Drawn back to front: shows (three, titles to watch first), anime, lists.
  expect(posters()).toEqual(['/s3.jpg', '/s2.jpg', '/s1.jpg', '/s9.jpg', '/l1.jpg']);
});

it('invites a new user in, but not before the library has been read', async () => {
  const view = await render(<LibraryPockets />);
  expect(screen.getAllByText('Add your first')).toHaveLength(3);
  expect(screen.getByText('Make a list')).toBeTruthy();
  await view.unmount();
  useWatchStore.setState({ watchlistSyncedAt: null });
  useListsStore.setState({ listsFetchedAt: null });
  await render(<LibraryPockets />);
  expect(screen.queryByText('Add your first')).toBeNull();
  expect(screen.queryByText('Make a list')).toBeNull();
});
