jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() } }));
jest.mock('../lib/widgetStorage', () => ({ writeWidgetSnapshot: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), signOut: jest.fn().mockResolvedValue(null) },
  statusCodes: {},
}));
jest.mock('react-native-android-widget', () => ({ requestWidgetUpdate: jest.fn().mockResolvedValue(undefined) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { resetAccountStores } from '../lib/sessionReset';
import { useDiscoverStore } from '../store/discoverStore';
import { useListsStore } from '../store/listsStore';
import { useSocialStore } from '../store/socialStore';
import { useWatchStore } from '../store/watchStore';

afterEach(() => flushPersist());

it("wipes the previous account's data from memory and disk on logout", async () => {
  const clearWidgetData = jest.spyOn(useWatchStore.getState(), 'clearWidgetData').mockResolvedValue();
  useWatchStore.setState({ profile: { username: 'a' } as any, movieWatchlist: [{ id: 1 }] as any });
  useDiscoverStore.setState({ forYou: { tv: [{ id: 1 }] as any, movie: [] }, forYouWatchVersion: { tv: 1, movie: null } });
  useDiscoverStore.getState().rememberSearch('Severance');
  useListsStore.setState({ lists: [{ id: 9 }] as any });

  await resetAccountStores();

  expect(useWatchStore.getState().profile).toBeNull();
  expect(useWatchStore.getState().movieWatchlist).toEqual(useWatchStore.getInitialState().movieWatchlist);
  expect(useDiscoverStore.getState().forYouWatchVersion).toEqual({ tv: null, movie: null });
  expect(useDiscoverStore.getState().forYou.tv).toEqual([]);
  expect(useDiscoverStore.getState().recentSearches).toEqual([]);
  expect(useListsStore.getState().lists).toEqual([]);
  expect(typeof useWatchStore.getState().fetchWatchlist).toBe('function');
  expect(clearWidgetData).toHaveBeenCalled();
  for (const key of ['watchtracker-store', 'discover-store', 'social-store', 'lists-store']) {
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(key);
  }
  expect(useSocialStore.getState()).toBeDefined();
});

it('signs out of Google so the next person gets the account picker', async () => {
  jest.spyOn(useWatchStore.getState(), 'clearWidgetData').mockResolvedValue();
  await resetAccountStores();
  expect(GoogleSignin.signOut).toHaveBeenCalled();
});

it('still clears the stores when the Google sign-out fails', async () => {
  jest.spyOn(useWatchStore.getState(), 'clearWidgetData').mockResolvedValue();
  (GoogleSignin.signOut as jest.Mock).mockRejectedValueOnce(new Error('not signed in'));
  useListsStore.setState({ lists: [{ id: 9 }] as any });
  await expect(resetAccountStores()).resolves.toBeUndefined();
  expect(useListsStore.getState().lists).toEqual([]);
});

it('discards late Watchlist and For You reads and fetches again after logout', async () => {
  jest.spyOn(useWatchStore.getState(), 'clearWidgetData').mockResolvedValue();
  const get = api.get as jest.Mock;
  get.mockReset();
  const fresh = useWatchStore.getInitialState().watchlist;
  let finishOldWatchlist: (response: unknown) => void = () => {};
  let finishOldForYou: (response: unknown) => void = () => {};
  get.mockResolvedValueOnce({ data: fresh })
    .mockImplementationOnce(() => new Promise((resolve) => { finishOldWatchlist = resolve; }))
    .mockImplementationOnce(() => new Promise((resolve) => { finishOldForYou = resolve; }));
  await useWatchStore.getState().fetchWatchlist();
  const oldWatchlist = useWatchStore.getState().fetchWatchlist();
  const oldForYou = useDiscoverStore.getState().fetchForYou('tv');
  await resetAccountStores();

  finishOldWatchlist({ data: { ...fresh, archived: { ...fresh.archived, count: 1 } } });
  finishOldForYou({ data: [{ tmdb_id: 42 }] });
  await Promise.all([oldWatchlist, oldForYou]);
  expect(useWatchStore.getState().watchlist.archived.count).toBe(0);
  expect(useDiscoverStore.getState().forYou.tv).toEqual([]);

  get.mockResolvedValueOnce({ data: fresh }).mockResolvedValueOnce({ data: [{ tmdb_id: 43 }] });
  await useWatchStore.getState().fetchWatchlist({ reuseRecent: true });
  await useDiscoverStore.getState().fetchForYou('tv');
  expect(get.mock.calls.filter(([url]) => url === '/watchlist/?page_size=all')).toHaveLength(3);
  expect(useDiscoverStore.getState().forYou.tv).toEqual([{ tmdb_id: 43 }]);
});
