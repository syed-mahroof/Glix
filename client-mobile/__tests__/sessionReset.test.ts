jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() } }));
jest.mock('../lib/widgetStorage', () => ({ writeWidgetSnapshot: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), signOut: jest.fn().mockResolvedValue(null) },
  statusCodes: {},
}));
jest.mock('react-native-android-widget', () => ({ requestWidgetUpdate: jest.fn().mockResolvedValue(undefined) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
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
  useDiscoverStore.setState({ forYou: { tv: [{ id: 1 }] as any, movie: [] }, hasFetchedForYou: { tv: true, movie: false } });
  useListsStore.setState({ lists: [{ id: 9 }] as any });

  await resetAccountStores();

  expect(useWatchStore.getState().profile).toBeNull();
  expect(useWatchStore.getState().movieWatchlist).toEqual(useWatchStore.getInitialState().movieWatchlist);
  expect(useDiscoverStore.getState().hasFetchedForYou).toEqual({ tv: false, movie: false });
  expect(useDiscoverStore.getState().forYou.tv).toEqual([]);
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
