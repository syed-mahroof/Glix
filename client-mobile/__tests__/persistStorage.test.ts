import AsyncStorage from '@react-native-async-storage/async-storage';
import { InteractionManager } from 'react-native';

import { CHUNK_CHARS, createDebouncedStorage, flushPersist, markStorageHydrated, readPersistedString, writePersisted } from '../lib/persistStorage';

describe('persistStorage', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (AsyncStorage.setItem as jest.Mock).mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  // Bug fix (2026-08-07, "Default layout resets on relaunch"): setItem() is
  // a no-op until markStorageHydrated(storage) has been called — see
  // persistStorage.ts's bug-fix note for the full pre-hydration-write-
  // clobbers-real-data writeup. Every other test in this file calls it up
  // front to exercise the steady-state (post-hydration) behavior the rest
  // of the suite already covered; this one is the regression test for the
  // gate itself.
  it('drops writes made before markStorageHydrated() is called, instead of queuing them', async () => {
    const storage = createDebouncedStorage<{ count: number }>();

    storage.setItem('watchtracker-store', { state: { count: 1 }, version: 1 });
    jest.advanceTimersByTime(600);
    await jest.runOnlyPendingTimersAsync();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();

    // Once hydration is reported done, writes flow through normally.
    markStorageHydrated(storage);
    storage.setItem('watchtracker-store', { state: { count: 2 }, version: 1 });
    jest.advanceTimersByTime(600);
    await jest.runOnlyPendingTimersAsync();
    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
    const [, written] = (AsyncStorage.setItem as jest.Mock).mock.calls[0];
    expect(JSON.parse(written)).toEqual({ state: { count: 2 }, version: 1 });
  });

  it('collapses rapid mutations into a single AsyncStorage write', async () => {
    const storage = createDebouncedStorage<{ count: number }>();
    markStorageHydrated(storage);

    for (let i = 0; i < 10; i++) {
      storage.setItem('watchtracker-store', { state: { count: i }, version: 1 });
    }

    jest.advanceTimersByTime(600);
    // InteractionManager.runAfterInteractions schedules via setImmediate.
    await jest.runOnlyPendingTimersAsync();

    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
    const [, written] = (AsyncStorage.setItem as jest.Mock).mock.calls[0];
    expect(JSON.parse(written)).toEqual({ state: { count: 9 }, version: 1 });
  });

  it('flushPersist forces a pending write out immediately', async () => {
    const storage = createDebouncedStorage<{ count: number }>();
    markStorageHydrated(storage);
    storage.setItem('watchtracker-store', { state: { count: 1 }, version: 1 });

    flushPersist();
    await jest.runOnlyPendingTimersAsync();

    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
  });

  it('removeItem cancels a pending write instead of letting it resurrect the data', async () => {
    const storage = createDebouncedStorage<{ count: number }>();
    markStorageHydrated(storage);
    storage.setItem('watchtracker-store', { state: { count: 1 }, version: 1 });

    storage.removeItem('watchtracker-store');
    jest.advanceTimersByTime(600);
    await jest.runOnlyPendingTimersAsync();

    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('watchtracker-store');
  });

  // C13: watchStore was the only createDebouncedStorage() consumer until
  // discoverStore/socialStore/listsStore also started using it for
  // stale-while-revalidate persistence — the original implementation
  // tracked its pending write in module-level (not per-call) variables, so
  // a second store's setItem() inside the same 600ms window silently
  // overwrote the first store's still-pending write, and only one of the
  // two ever reached AsyncStorage. Each createDebouncedStorage() call now
  // closes over its own pending state.
  it('keeps two independent stores writing through separate createDebouncedStorage() instances from clobbering each other', async () => {
    const discoverLikeStorage = createDebouncedStorage<{ feed: string }>();
    const socialLikeStorage = createDebouncedStorage<{ activity: string }>();
    markStorageHydrated(discoverLikeStorage);
    markStorageHydrated(socialLikeStorage);

    discoverLikeStorage.setItem('discover-store', { state: { feed: 'trending' }, version: 1 });
    socialLikeStorage.setItem('social-store', { state: { activity: 'reviews' }, version: 1 });

    jest.advanceTimersByTime(600);
    await jest.runOnlyPendingTimersAsync();

    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
    const writtenKeys = (AsyncStorage.setItem as jest.Mock).mock.calls.map(([key]) => key);
    expect(writtenKeys).toEqual(expect.arrayContaining(['discover-store', 'social-store']));
  });

  it('flushPersist forces every pending instance out, not just the most recently created one', async () => {
    const discoverLikeStorage = createDebouncedStorage<{ feed: string }>();
    const socialLikeStorage = createDebouncedStorage<{ activity: string }>();
    markStorageHydrated(discoverLikeStorage);
    markStorageHydrated(socialLikeStorage);

    discoverLikeStorage.setItem('discover-store', { state: { feed: 'trending' }, version: 1 });
    socialLikeStorage.setItem('social-store', { state: { activity: 'reviews' }, version: 1 });

    flushPersist();
    await jest.runOnlyPendingTimersAsync();

    expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
  });

  it('keeps one deferred job and writes the latest snapshot after a long interaction', () => {
    let job: () => void = () => {};
    const schedule = jest.spyOn(InteractionManager, 'runAfterInteractions').mockImplementation((callback) => {
      job = callback as () => void;
      return { cancel: jest.fn() } as any;
    });
    const storage = createDebouncedStorage<{ count: number }>();
    markStorageHydrated(storage);
    for (let count = 0; count < 5; count++) {
      storage.setItem('large-store', { state: { count }, version: 1 });
      jest.advanceTimersByTime(600);
    }
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    job();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('large-store', JSON.stringify({ state: { count: 4 }, version: 1 }));
  });

  it('cancels a queued interaction write on clearStorage without resurrecting data', () => {
    let job: () => void = () => {};
    const cancel = jest.fn();
    jest.spyOn(InteractionManager, 'runAfterInteractions').mockImplementation((callback) => {
      job = callback as () => void;
      return { cancel } as any;
    });
    const storage = createDebouncedStorage<{ count: number }>();
    markStorageHydrated(storage);
    storage.setItem('large-store', { state: { count: 1 }, version: 1 });
    jest.advanceTimersByTime(600);
    storage.removeItem('large-store');
    expect(cancel).toHaveBeenCalledTimes(1);
    job();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('flushes before background suspension without waiting for an interaction', () => {
    const cancel = jest.fn();
    jest.spyOn(InteractionManager, 'runAfterInteractions').mockReturnValue({ cancel } as any);
    const storage = createDebouncedStorage<{ count: number }>();
    markStorageHydrated(storage);
    storage.setItem('large-store', { state: { count: 3 }, version: 1 });
    jest.advanceTimersByTime(600);
    flushPersist();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('large-store', JSON.stringify({ state: { count: 3 }, version: 1 }));
  });
});

// A big library's watchlist blob (~3 MB) is over Android's ~2 MB per-row
// read limit, so it failed to load on cold start. Large values are split
// across chunk rows; small ones keep the plain single-row format.
describe('persistStorage chunking', () => {
  beforeEach(async () => {
    jest.useRealTimers();
    await AsyncStorage.clear();
  });

  const big = () => ({ state: { blob: 'x'.repeat(CHUNK_CHARS * 2 + 123), title: 'Kandukondain 🎬' }, version: 3 });

  it('round-trips a value larger than one chunk, with every row under the chunk size', async () => {
    await writePersisted('watchtracker-store', JSON.stringify(big()));
    const keys = await AsyncStorage.getAllKeys();
    const rows = await AsyncStorage.multiGet(keys);
    expect(rows.length).toBe(4); // marker + 3 chunks
    for (const [, value] of rows) expect((value ?? '').length).toBeLessThanOrEqual(CHUNK_CHARS);
    const storage = createDebouncedStorage<unknown>();
    expect(await storage.getItem('watchtracker-store')).toEqual(big());
  });

  it('removes the old chunks when the value shrinks back to one row', async () => {
    await writePersisted('watchtracker-store', JSON.stringify(big()));
    await writePersisted('watchtracker-store', JSON.stringify({ state: { small: true }, version: 3 }));
    expect(await AsyncStorage.getAllKeys()).toEqual(['watchtracker-store']);
    expect(await readPersistedString('watchtracker-store')).toBe(JSON.stringify({ state: { small: true }, version: 3 }));
  });

  it('keeps only the newest generation after repeated large writes', async () => {
    await writePersisted('watchtracker-store', JSON.stringify(big()));
    await writePersisted('watchtracker-store', JSON.stringify(big()));
    expect((await AsyncStorage.getAllKeys()).length).toBe(4);
  });

  it('reads a legacy single-row value unchanged', async () => {
    await AsyncStorage.setItem('watchtracker-store', '{"state":{"a":1},"version":1}');
    expect(await readPersistedString('watchtracker-store')).toBe('{"state":{"a":1},"version":1}');
  });

  it('removeItem deletes the chunk rows too', async () => {
    await writePersisted('watchtracker-store', JSON.stringify(big()));
    createDebouncedStorage<unknown>().removeItem('watchtracker-store');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });

  it('falls back to defaults (null) when a chunk is missing', async () => {
    await writePersisted('watchtracker-store', JSON.stringify(big()));
    const chunk = (await AsyncStorage.getAllKeys()).find((k) => k !== 'watchtracker-store')!;
    await AsyncStorage.removeItem(chunk);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await createDebouncedStorage<unknown>().getItem('watchtracker-store')).toBeNull();
  });
});
