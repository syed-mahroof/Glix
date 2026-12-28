// Community, comments and followers (2026-12-28): each comment says what it is
// about, a spoiler is not on the screen until opened, and people show how many
// shows you share.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() } }));
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: mockPush }), useLocalSearchParams: () => mockParams }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/ArtworkWash', () => () => null);

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import CommunityScreen from '../app/community';
import ShowCommentsScreen from '../app/show/[id]/comments';
import ConnectionsScreen from '../app/user/[username]/connections';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';

const comment = (over: object = {}) => ({
  id: 'a', body: 'The door opens', is_spoiler: false, is_deleted: false, is_edited: false, is_owner: false, is_liked_by_user: false,
  like_count: 0, reply_count: 0, show: null, episode: 80046, parent: null, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
  user: { id: 1, username: 'sam', profile_picture: null },
  about: { show: 8004, title: 'Silo', poster_path: '/silo.jpg', season: 3, episode: 6 },
  ...over,
});
const serve = (results: object[]) => (api.get as jest.Mock).mockResolvedValue({ data: { count: results.length, results, next: null } });

beforeEach(() => { mockPush.mockClear(); mockParams = {}; });
afterEach(() => flushPersist());

it('says which show and episode a comment is about, and opens the show', async () => {
  serve([comment()]);
  await render(<CommunityScreen />);
  await fireEvent.press(await screen.findByLabelText('Silo, S03 E06. Open the show'));
  expect(mockPush).toHaveBeenLastCalledWith('/show/8004');
});

it('opens the thread of the episode the comment is on', async () => {
  serve([comment()]);
  await render(<CommunityScreen />);
  await fireEvent.press(await screen.findByText('The door opens'));
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: '/show/[id]/comments',
    params: { id: '8004', title: 'Silo', art: '/silo.jpg', episode: '80046', label: 'S03 E06' },
  });
});

it('still opens the thread when an older server sends no names', async () => {
  serve([comment({ about: undefined, show: 8004, episode: null })]);
  await render(<CommunityScreen />);
  await fireEvent.press(await screen.findByText('The door opens'));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/show/[id]/comments', params: { id: '8004' } });
});

it('keeps a spoiler off the screen until it is opened, and says what it spoils', async () => {
  serve([comment({ is_spoiler: true })]);
  await render(<CommunityScreen />);
  expect(await screen.findByText('Spoiler for S03 E06')).toBeTruthy();
  expect(screen.queryByText('The door opens', { includeHiddenElements: true })).toBeNull();
  await fireEvent.press(screen.getByLabelText('Spoiler for S03 E06. Show it'));
  expect(screen.getByText('The door opens')).toBeTruthy();
});

it.each([[1, 'View 1 reply'], [2, 'View 2 replies']])('counts %i in words', async (reply_count, text) => {
  serve([comment({ reply_count })]);
  await render(<CommunityScreen />);
  expect(await screen.findByText(text)).toBeTruthy();
});

it('names the show on its comments page', async () => {
  mockParams = { id: '8004', title: 'Silo', episode: '80046', label: 'S03 E06' };
  serve([comment({ about: undefined, is_spoiler: true })]);
  await render(<ShowCommentsScreen />);
  expect(await screen.findByText('Silo · S03 E06 · 1 comment')).toBeTruthy();
  expect(screen.getByText('Spoiler for S03 E06')).toBeTruthy();
});

it('says how many shows you share with a follower', async () => {
  mockParams = { username: 'jonas' };
  const person = (id: number, username: string, shows_in_common: number | null) =>
    ({ id, username, profile_picture: null, is_following: false, followed_at: '', shows_in_common });
  serve([person(1, 'theo', 18), person(2, 'priya', 1), person(3, 'lena', null)]);
  await render(<ConnectionsScreen />);
  expect(await screen.findByText('18 shows in common')).toBeTruthy();
  expect(screen.getByText('1 show in common')).toBeTruthy();
  expect(screen.getAllByText(/in common/)).toHaveLength(2);
});
