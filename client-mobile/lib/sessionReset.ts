import { signOutGoogle } from './socialAuth';
import { cancelForYouRequest, useDiscoverStore } from '../store/discoverStore';
import { useListsStore } from '../store/listsStore';
import { useSocialStore } from '../store/socialStore';
import { invalidateWatchlistReads, useWatchStore } from '../store/watchStore';

type ResettableStore<S> = {
  setState: (state: S, replace: true) => void;
  getInitialState: () => S;
  persist: { clearStorage: () => void };
};

function reset<S>(store: ResettableStore<S>): void {
  // In memory first: clearStorage() alone only drops the disk copy, and the
  // next set() would write the old account's in-memory state straight back.
  store.setState(store.getInitialState(), true);
  store.persist.clearStorage();
}

/** Wipes every account-scoped store, in memory and on disk, plus the
 *  home-screen widgets, so whoever signs in next on this device never sees
 *  (or ticks into) the previous account's data. Device-wide settings
 *  (themeStore, preferencesStore) and the per-account highlightStore stay. */
export async function resetAccountStores(): Promise<void> {
  await signOutGoogle();
  await useWatchStore.getState().clearWidgetData();
  invalidateWatchlistReads();
  cancelForYouRequest();
  reset(useWatchStore);
  reset(useDiscoverStore);
  reset(useSocialStore);
  reset(useListsStore);
}
