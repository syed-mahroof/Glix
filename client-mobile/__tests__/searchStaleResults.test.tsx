// client-mobile/__tests__/searchStaleResults.test.tsx
// Search races (2026-12-04 audit P2 #14): an older, slower response could
// land after a newer one (or after the box was cleared) and replace it.

jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));

import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useDiscoverStore } from '../store/discoverStore';
import { useSocialStore } from '../store/socialStore';

const deferred = () => { let resolve!: (v: unknown) => void; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const page = (title: string) => ({ data: { results: [{ tmdb_id: title.length, media_type: 'tv', title }], page: 1, total_pages: 1 } });

afterEach(() => flushPersist());

it('keeps the newest Discover results when an older search answers last', async () => {
  const older = deferred();
  const newer = deferred();
  (api.get as jest.Mock).mockReset().mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
  const first = useDiscoverStore.getState().runSearch('lost');
  const second = useDiscoverStore.getState().runSearch('lost girl');
  newer.resolve(page('Lost Girl'));
  await second;
  older.resolve(page('Lost'));
  await first;
  expect(useDiscoverStore.getState().searchResults.map((r) => r.title)).toEqual(['Lost Girl']);
});

it('drops a Discover answer that lands after the box was cleared', async () => {
  const late = deferred();
  (api.get as jest.Mock).mockReset().mockReturnValueOnce(late.promise);
  const search = useDiscoverStore.getState().runSearch('lost');
  await useDiscoverStore.getState().runSearch('');
  late.resolve(page('Lost'));
  await search;
  expect(useDiscoverStore.getState().searchResults).toEqual([]);
});

it('keeps the newest people results when an older search answers last', async () => {
  const older = deferred();
  const newer = deferred();
  (api.get as jest.Mock).mockReset().mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
  const first = useSocialStore.getState().searchUsers('sa');
  const second = useSocialStore.getState().searchUsers('sam');
  newer.resolve({ data: { results: [{ username: 'sam' }] } });
  await second;
  older.resolve({ data: { results: [{ username: 'sarah' }] } });
  await first;
  expect(useSocialStore.getState().searchResults.map((u) => u.username)).toEqual(['sam']);
});
