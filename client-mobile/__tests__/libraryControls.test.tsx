import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../lib/api';
import { useWatchStore } from '../store/watchStore';
import { useCovers, coverKey } from '../store/libraryPosters';
import EditablePoster from '../components/EditablePoster';
import TasteComparison from '../components/TasteComparison';

const mockPush = jest.fn();
jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('../store/watchStore', () => ({ useWatchStore: require('zustand').create(() => ({ profile: { id: 7 } })) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/ProgressRing', () => ({ ProgressRing: require('react-native').View }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('lucide-react-native', () => {
  const Icon = require('react-native').View;
  return { Pencil: Icon, X: Icon, Check: Icon, Sparkles: Icon, ChevronDown: Icon };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => true }));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: {} } }), darkTheme: { colors: {} }, withAlpha: () => '#000',
}));

beforeEach(() => {
  jest.clearAllMocks();
  useWatchStore.setState({ profile: { id: 7, share_taste: false, is_private: false } as any });
  useCovers.setState({ covers: {} });
});

it('scopes the chosen poster to account and kind and restores the original', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: { posters: ['/old.jpg', '/new.jpg'] } });
  await render(<EditablePoster kind="show" id={3} original="/old.jpg" saved style={{}} />);
  const choose = async (poster: string) => {
    await fireEvent.press(await screen.findByLabelText('Change library poster'));
    await fireEvent.press(await screen.findByLabelText(poster));
  };
  await choose('Poster 2');
  expect(useCovers.getState().covers).toEqual({ [coverKey(7, 'show', 3)]: '/new.jpg' });
  await fireEvent.press(screen.getByLabelText('Undo poster change'));
  expect(useCovers.getState().covers).toEqual({});
  await choose('Poster 2');
  await choose('Original poster');
  expect(useCovers.getState().covers).toEqual({});
});

it('does not load alternatives for an unsaved title', async () => {
  await render(<EditablePoster kind="movie" id={3} original="/old.jpg" saved={false} style={{}} />);
  expect(api.get).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Change library poster')).toBeNull();
});

it('waits for consent and handles no common ratings without a misleading zero score', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: { shared: 0, agreed: 0, favourites: [] } });
  await render(<TasteComparison username="friend" />);
  await fireEvent.press(screen.getByText('Compare taste'));
  expect(api.get).not.toHaveBeenCalled();
  await act(async () => useWatchStore.setState({ profile: { ...useWatchStore.getState().profile!, share_taste: true } }));
  await waitFor(() => expect(screen.getByText(/No ratings in common/)).toBeTruthy());
  expect(api.get).toHaveBeenCalledWith('/users/friend/taste/');
});

it('reveals shared favourites and opens the correct title', async () => {
  useWatchStore.setState({ profile: { ...useWatchStore.getState().profile!, share_taste: true } });
  (api.get as jest.Mock).mockResolvedValue({ data: { shared: 3, agreed: 2,
    favourites: [{ tmdb_id: 42, kind: 'movie', title: 'Umbra', poster_path: null }] } });
  await render(<TasteComparison username="friend" />);
  await fireEvent.press(screen.getByText('Compare taste'));
  expect(await screen.findByText('2 of 3 agree')).toBeTruthy();
  await fireEvent.press(screen.getByText('Shared favourites'));
  await fireEvent.press(screen.getByLabelText('Umbra'));
  expect(mockPush).toHaveBeenCalledWith('/movie/42');
});
