// client-mobile/__tests__/followToggle.test.ts
// toggleFollow guessed "was I following?" from the profile/search caches.
// A row in a followers/following list with no cached profile guessed
// false, so the server (a flip) unfollowed while the row showed
// "Following" (2026-12-04 audit P1 #3).

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useSocialStore } from '../store/socialStore';

const row = () => useSocialStore.getState().followers.bob[0];

afterEach(() => flushPersist());

beforeEach(() => {
  useSocialStore.setState({
    profiles: {},
    searchResults: [],
    followers: { bob: [{ username: 'carol', is_following: true } as any] },
    following: {},
  });
  (api.post as jest.Mock).mockResolvedValue({ data: { username: 'carol', following: false, follower_count: 3 } });
});

it('uses the row state the button shows, so a tap on "Following" unfollows', async () => {
  const pending = useSocialStore.getState().toggleFollow('carol', true);
  expect(row().is_following).toBe(false); // optimistic flip from the real state
  await pending;
  expect(row().is_following).toBe(false);
});

it('ends on the server answer even when the cache guess was wrong (older callers)', async () => {
  await useSocialStore.getState().toggleFollow('carol');
  expect(row().is_following).toBe(false);
});
