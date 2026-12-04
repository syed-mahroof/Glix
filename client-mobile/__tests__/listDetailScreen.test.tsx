jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn().mockResolvedValue({ data: {} }) } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({ id: '2' }) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/ArtworkWash', () => () => null);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/CopyToListSheet', () => () => null);
jest.mock('lucide-react-native', () => {
  const Icon = require('react-native').View;
  return { ArrowLeft: Icon, CheckCircle: Icon, Copy: Icon, Film: Icon, Trash2: Icon, Tv2: Icon, X: Icon };
});
jest.mock('../lib/theme', () => ({ ...jest.requireActual('../lib/theme'), useAppTheme: () => ({ theme: { colors: {
  bg: '#000', accentInk: '#e4fa1a', accentFill: '#e4fa1a', onAccent: '#000', accentDim: '#333', negative: '#f00',
  textPrimary: '#fff', textSecondary: '#aaa', textTertiary: '#888', glassFill: '#222', hairline: '#333',
} } }) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import ListDetailScreen from '../app/lists/[id]';
import { useListsStore } from '../store/listsStore';

const item = { id: 1, media_type: 'tv', tmdb_id: 10, title: 'Severance', poster_path: '/s.jpg', added_at: '' } as any;

// Store writes are debounced to disk; fake timers drop them at teardown.
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("never shows the previously opened list's name or posters while another list loads", async () => {
  useListsStore.setState({ activeListDetail: { id: 1, name: 'List A', items: [item] } as any, isLoadingListDetail: true });
  await render(<ListDetailScreen />);

  expect(screen.queryByText('List A')).toBeNull();
  expect(screen.queryByText('Severance')).toBeNull();
});

it('removing an item from the list screen lowers the hub count even with no membership cache', async () => {
  useListsStore.setState({ lists: [{ id: 2, name: 'B', item_count: 5, tv_count: 5, movie_count: 0 }] as any, membership: {} });

  await useListsStore.getState().toggleListItem(2, 'tv', 10, true);

  expect(useListsStore.getState().lists[0]).toMatchObject({ item_count: 4, tv_count: 4 });
  expect(useListsStore.getState().membership['tv:10'] ?? []).not.toContain(2);
});
