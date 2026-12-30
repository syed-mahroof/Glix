// A list reuses a row that scrolled away for the next one. Without a
// recyclingKey the reused row keeps showing the last picture until the new one
// has loaded, so a poster or face stood next to the wrong name for a moment.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
const mockImage = jest.fn((_props: any) => null);
jest.mock('expo-image', () => ({ Image: (props: any) => mockImage(props) }));

import React from 'react';
import { render } from '@testing-library/react-native';

import ActivityRow from '../components/ActivityRow';
import { CommentCard } from '../components/CommentCard';
import HistoryRow from '../components/HistoryRow';
import UserRow from '../components/UserRow';

const history = (poster: string) => ({
  id: 'h', show_id: 1, show_title: 'Dark', show_poster_path: poster, watched_at: '2026-01-01T00:00:00Z',
  episode: { tmdb_id: 5, title: 'Secrets', season_number: 1, episode_number: 1, still_path: null },
});
const activity = (n: string) => ({
  id: 'a', username: `user${n}`, profile_picture: `https://x/${n}.jpg`, media_type: 'tv', tmdb_id: 1,
  title: 'Dark', poster_path: `/${n}.jpg`, rating: 4, note: '', updated_at: '2026-01-01T00:00:00Z',
});
const comment = (n: string) => ({
  id: n, body: 'Nice', user: { id: 1, username: `user${n}`, profile_picture: `https://x/${n}.jpg` }, is_spoiler: false, is_edited: false,
  is_deleted: false, like_count: 0, reply_count: 0, is_liked: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
});

it.each([
  ['Watch History', 1, (n: string) => <HistoryRow item={history(`/${n}.jpg`) as any} />],
  ['Activity', 2, (n: string) => <ActivityRow card={activity(n) as any} />],
  ['People', 1, (n: string) => <UserRow username={`user${n}`} profilePicture={`https://x/${n}.jpg`} isFollowing={false} />],
  ['Comments', 1, (n: string) => <CommentCard comment={comment(n) as any} />],
])('%s: a reused row drops the last picture', async (_name, pictures, row) => {
  const keys = async (n: string) => {
    mockImage.mockClear();
    const view = await render(row(n));
    const seen = [...new Set(mockImage.mock.calls.map(([p]) => p.recyclingKey))];
    await view.unmount();
    return seen;
  };
  const first = await keys('1');
  expect(first).toHaveLength(pictures);
  expect(first).not.toContain(undefined);
  for (const key of await keys('2')) expect(first).not.toContain(key);
});
