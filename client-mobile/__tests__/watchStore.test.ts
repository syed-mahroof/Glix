jest.mock('../lib/api', () => ({
  api: { get: jest.fn(), post: jest.fn() },
}));

import { lastTime } from '../lib/episodeMilestones';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { pickNextEpisode } from '../lib/upcoming';
import { isShowComplete, useWatchStore, type Show, type WatchlistEntry } from '../store/watchStore';

describe('watchStore', () => {
  it('initializes with default state', () => {
    const state = useWatchStore.getState();
    expect(state.watchlist).toBeDefined();
    expect(state.isLoadingWatchlist).toBe(false);
  });
});

describe('optimistic episode mutations', () => {
  function fixture() {
    const episodes = [1, 2].map((id) => ({ tmdb_id: id, season_number: 1, episode_number: id, title: 'Episode', air_date: '2020-01-01', runtime_minutes: 30, is_watched: false }));
    const entry: WatchlistEntry = {
      id: 1, status: 'TO_WATCH', is_favorite: false, ignore_catchup: false,
      watched_episode_count: 0, aired_episode_count: 2, progress_percentage: 0,
      last_watched_at: null, active_rewatch: null, seasons_cached: 1, added_at: '', updated_at: '',
      show: { tmdb_id: 100, title: 'Show', overview: '', poster_path: null, backdrop_path: null,
        first_air_date: null, status: 'RETURNING', vote_average: 0, total_seasons: 1, total_episodes: 2,
        original_language: 'en', genres: [], next_episode_air_date: null, next_episode_season_number: null,
        next_episode_number: null, next_episode_name: null, episodes },
    };
    const empty = { count: 0, current_page: 1, total_pages: 1, next: null, previous: null, results: [] };
    return { to_watch: { ...empty, count: 1, results: [entry] }, up_to_date: empty, archived: empty };
  }
  const history = { count: 0, current_page: 1, total_pages: 1, next: null, previous: null, results: [] };
  beforeEach(() => {
    jest.useFakeTimers();
    (api.get as jest.Mock).mockReset().mockImplementation((url: string) => Promise.resolve({
      data: url.startsWith('/watchlist') ? useWatchStore.getState().watchlist : url.startsWith('/watch-history') ? useWatchStore.getState().history : null,
    }));
    (api.post as jest.Mock).mockReset();
    useWatchStore.setState({ watchlist: fixture(), history, profile: null, error: null, completedShow: null });
    jest.spyOn(useWatchStore.getState(), 'syncWidgetData').mockImplementation(async () => {});
  });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  it('reuses boot data on focus and fetches again after a watch change or manual refresh', async () => {
    const fetchWatchlist = useWatchStore.getState().fetchWatchlist;
    const get = api.get as jest.Mock;
    const reads = () => get.mock.calls.filter(([url]) => url === '/watchlist/?page_size=all').length;
    await fetchWatchlist();
    await fetchWatchlist({ reuseRecent: true });
    expect(reads()).toBe(1);

    (api.post as jest.Mock).mockResolvedValueOnce({ data: { watched: true, total_time_watched: 30 } });
    await useWatchStore.getState().toggleWatchState(1);
    await fetchWatchlist({ reuseRecent: true });
    expect(reads()).toBe(2);
    expect(useWatchStore.getState().watchlist.to_watch.results[0].show.episodes[0].is_watched).toBe(true);

    await fetchWatchlist();
    expect(reads()).toBe(3);
  });

  it('joins an in-flight boot read and revalidates when the focus cache expires', async () => {
    const get = api.get as jest.Mock;
    let finish: () => void = () => {};
    get.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve({ data: fixture() }); }));
    const fetchWatchlist = useWatchStore.getState().fetchWatchlist;
    const boot = fetchWatchlist();
    const focus = fetchWatchlist({ reuseRecent: true });
    expect(get).toHaveBeenCalledTimes(1);
    finish();
    await Promise.all([boot, focus]);

    jest.advanceTimersByTime(60_001);
    await fetchWatchlist({ reuseRecent: true });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('offers watched recaps only after two weeks and hides unaired next episodes', () => {
    const entry = fixture().to_watch.results[0];
    entry.last_watched_at = '2025-01-01T00:00:00Z';
    entry.show.episodes[0].is_watched = true;
    expect(lastTime(entry, Date.parse('2025-01-14'))).toBeNull();
    const info = lastTime(entry, Date.parse('2025-01-15'));
    expect(info?.recaps.map(ep => ep.tmdb_id)).toEqual([1]);
    expect(info?.next.tmdb_id).toBe(2);
    entry.show.episodes[1].air_date = '2099-01-01';
    expect(lastTime(entry)).toBeNull();
  });

  it('celebrates a confirmed prior season but not weekly catch-up', async () => {
    const watchlist = fixture();
    watchlist.to_watch.results[0].show.total_seasons = 2;
    useWatchStore.setState({ watchlist });
    (api.post as jest.Mock).mockResolvedValue({ data: { total_time_watched: 60 } });
    await useWatchStore.getState().bulkToggleWatchState([1, 2], true);
    expect(useWatchStore.getState().completedShow?.season).toMatchObject({ count: 2, minutes: 60, number: 1 });
  });

  it('moves a final-episode cascade out of Watch Next while keeping watched history', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { total_time_watched: 60 } });
    await useWatchStore.getState().bulkToggleWatchState([1, 2], true);
    const state = useWatchStore.getState();
    expect(state.watchlist.to_watch.results).toHaveLength(0);
    expect(pickNextEpisode(state.watchlist.up_to_date.results[0])).toBeNull();
    expect(state.history.results).toHaveLength(2);
    expect(state.completedShow).toBeNull();
  });

  it('reconciles server-cached predecessor episodes after a successful cascade', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { total_time_watched: 90 } });
    await useWatchStore.getState().bulkToggleWatchState([1, 2, 3], true);
    expect(api.get).toHaveBeenCalledWith('/watchlist/?page_size=all');
    expect((api.get as jest.Mock).mock.calls.some(([url]) => url.startsWith('/watch-history'))).toBe(true);
  });

  it('rejects a duplicate pending tap and advances only once', async () => {
    let resolve: (value: unknown) => void = () => {};
    (api.post as jest.Mock).mockImplementation(() => new Promise((done) => { resolve = done; }));
    const first = useWatchStore.getState().toggleWatchState(1);
    await useWatchStore.getState().toggleWatchState(1);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(useWatchStore.getState().watchlist.to_watch.results[0].watched_episode_count).toBe(1);
    resolve({ data: { watched: true, total_time_watched: 30 } });
    await first;
  });

  it('rolls back only the failed episode while preserving a concurrent successful watch', async () => {
    let rejectFirst: (error: Error) => void = () => {};
    (api.post as jest.Mock)
      .mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectFirst = reject; }))
      .mockResolvedValueOnce({ data: { watched: true, total_time_watched: 30 } });
    const first = useWatchStore.getState().toggleWatchState(1);
    await useWatchStore.getState().toggleWatchState(2);
    rejectFirst(new Error('Network unavailable'));
    await first;
    const state = useWatchStore.getState();
    expect(state.watchlist.to_watch.results[0].show.episodes.map((ep) => ep.is_watched)).toEqual([false, true]);
    expect(state.history.results.map((row) => row.episode.tmdb_id)).toEqual([2]);
    expect(state.history.count).toBe(1);
    expect(state.watchlist.to_watch.results[0].last_watched_at).toBe(state.history.results[0].watched_at);
  });

  it('decrements history totals when unwatching an episode outside the loaded history page', async () => {
    const buckets = fixture();
    buckets.to_watch.results[0].show.episodes[0].is_watched = true;
    buckets.to_watch.results[0].watched_episode_count = 1;
    useWatchStore.setState({ watchlist: buckets, history: { ...history, count: 100 } });
    (api.post as jest.Mock).mockResolvedValue({ data: { watched: false, total_time_watched: 0 } });
    await useWatchStore.getState().toggleWatchState(1);
    expect(useWatchStore.getState().history.count).toBe(99);
  });

  it('unticking a watched episode from history returns the show to Watch Next at that episode', async () => {
    const buckets = fixture();
    const entry = buckets.to_watch.results[0];
    entry.show.episodes.forEach((ep) => { ep.is_watched = true; });
    entry.watched_episode_count = 2;
    entry.progress_percentage = 100;
    const caughtUp = { ...buckets, to_watch: { ...buckets.to_watch, count: 0, results: [] }, up_to_date: { ...buckets.to_watch, results: [entry] } };
    const watched = (id: number) => ({ id: `h${id}`, episode: entry.show.episodes[id - 1], show_id: 100, show_title: 'Show', show_poster_path: null, watched_at: '2026-11-01T00:00:00Z' });
    useWatchStore.setState({ watchlist: caughtUp, history: { ...history, count: 2, results: [watched(2), watched(1)] } });
    (api.post as jest.Mock).mockResolvedValue({ data: { watched: false, total_time_watched: 30 } });

    await useWatchStore.getState().toggleWatchState(1);

    const state = useWatchStore.getState();
    expect(state.watchlist.up_to_date.results).toHaveLength(0);
    expect(pickNextEpisode(state.watchlist.to_watch.results[0])?.tmdb_id).toBe(1);
    expect(state.history.results.map((h) => h.id)).toEqual(['h2']);
    expect(state.error).toBeNull();
  });

  it('celebrates series completion only after the server accepts the final episode', async () => {
    const buckets = fixture();
    buckets.to_watch.results[0].show.status = 'ENDED';
    buckets.to_watch.results[0].show.episodes[0].is_watched = true;
    buckets.to_watch.results[0].watched_episode_count = 1;
    useWatchStore.setState({ watchlist: buckets });
    let resolve: (value: unknown) => void = () => {};
    (api.post as jest.Mock).mockImplementation(() => new Promise((done) => { resolve = done; }));
    const pending = useWatchStore.getState().toggleWatchState(2);
    expect(useWatchStore.getState().completedShow).toBeNull();
    resolve({ data: { watched: true, total_time_watched: 60 } });
    await pending;
    expect(useWatchStore.getState().completedShow?.showId).toBe(100);
  });

  it('accepts the server watch state when another session changed the episode first', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { watched: false, total_time_watched: 0 } });
    await useWatchStore.getState().toggleWatchState(1);
    expect(useWatchStore.getState().watchlist.to_watch.results[0].show.episodes[0].is_watched).toBe(false);
    expect(useWatchStore.getState().history.count).toBe(0);
  });

  it('drops a watchlist response captured before a watch mutation started', async () => {
    const stale = fixture();
    let resolve: (value: unknown) => void = () => {};
    (api.get as jest.Mock).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    (api.post as jest.Mock).mockResolvedValue({ data: { watched: true, total_time_watched: 30 } });
    const fetch = useWatchStore.getState().fetchWatchlist();
    await useWatchStore.getState().toggleWatchState(1);
    resolve({ data: stale });
    await fetch;
    expect(useWatchStore.getState().watchlist.to_watch.results[0].show.episodes[0].is_watched).toBe(true);
  });

  it('removes skipped unaired bulk episodes without reverting episodes the server accepted', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { watched: true, total_time_watched: 30, skipped_unaired_ids: [2] } });
    await useWatchStore.getState().bulkToggleWatchState([1, 2, 2], true);
    const entry = useWatchStore.getState().watchlist.to_watch.results[0];
    expect(entry.show.episodes.map((ep) => ep.is_watched)).toEqual([true, false]);
    expect(entry.watched_episode_count).toBe(1);
    expect((api.post as jest.Mock).mock.calls[0][1].episode_ids).toEqual([1, 2]);
  });
});

// Bug fix (Phase 85, Batch A/E) — "season list shows 0% watched right after
// marking episodes". fetchWatchlist() had no ordering guarantee between
// overlapping calls; a stale response landing after a newer one could
// silently overwrite fresh data with the pre-toggle snapshot.
describe('fetchWatchlist out-of-order guard', () => {
  const EMPTY_PAGE = { count: 0, total_pages: 1, current_page: 1, next: null, previous: null, results: [] };
  const bucketsWithToWatchCount = (count: number) => ({
    to_watch: { ...EMPTY_PAGE, count },
    up_to_date: EMPTY_PAGE,
    archived: EMPTY_PAGE,
  });

  beforeEach(() => {
    jest.useFakeTimers();
    (api.get as jest.Mock).mockReset();
    useWatchStore.setState({ watchlist: bucketsWithToWatchCount(0), isLoadingWatchlist: false, error: null });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('discards a stale response that resolves after a newer fetchWatchlist() call has already started', async () => {
    // Simulates the reported race: the season screen's mount-time fetch
    // (STALE, resolves LAST here) started before its own post-toggle
    // refetch (FRESH, resolves FIRST) — the fresh one must win regardless
    // of arrival order.
    let resolveStale: (v: unknown) => void = () => {};
    const stalePromise = new Promise((resolve) => {
      resolveStale = resolve;
    });
    (api.get as jest.Mock)
      .mockImplementationOnce(() => stalePromise)
      .mockImplementationOnce(() => Promise.resolve({ data: bucketsWithToWatchCount(1) }));

    const staleCall = useWatchStore.getState().fetchWatchlist(); // starts first, resolves last
    const freshCall = useWatchStore.getState().fetchWatchlist(); // starts second, resolves first

    await freshCall;
    expect(useWatchStore.getState().watchlist.to_watch.count).toBe(1);

    resolveStale({ data: bucketsWithToWatchCount(999) });
    await staleCall;

    // The stale response must NOT have overwritten the fresh one.
    expect(useWatchStore.getState().watchlist.to_watch.count).toBe(1);
  });

  it('applies the response normally when calls are not overlapping', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: bucketsWithToWatchCount(5) });
    await useWatchStore.getState().fetchWatchlist();
    expect(useWatchStore.getState().watchlist.to_watch.count).toBe(5);
  });
});

// Bug fix (Phase 85, Batch A/E) — "series complete + confetti while later
// seasons remain". isShowComplete() is the single shared predicate that
// replaced two independently copy-pasted completion checks.
describe('isShowComplete', () => {
  const baseShow: Show = {
    tmdb_id: 1,
    title: 'Test Show',
    overview: '',
    poster_path: null,
    backdrop_path: null,
    first_air_date: null,
    status: 'ENDED',
    vote_average: 0,
    total_seasons: 2,
    total_episodes: 20,
    original_language: 'en',
    genres: [],
    next_episode_air_date: null,
    next_episode_season_number: null,
    next_episode_number: null,
    next_episode_name: null,
    episodes: [],
  };
  const baseEntry: WatchlistEntry = {
    id: 1,
    show: baseShow,
    status: 'TO_WATCH',
    is_favorite: false,
    ignore_catchup: false,
    watched_episode_count: 10,
    aired_episode_count: 10,
    progress_percentage: 100,
    last_watched_at: null,
    active_rewatch: null,
    seasons_cached: 2,
    added_at: '',
    updated_at: '',
  };

  it('is true for an ENDED show with full season coverage and watched >= aired', () => {
    expect(isShowComplete(baseEntry)).toBe(true);
  });

  it('is true for a CANCELED show under the same conditions — not just the literal string ENDED', () => {
    const entry = { ...baseEntry, show: { ...baseShow, status: 'CANCELED' as const } };
    expect(isShowComplete(entry)).toBe(true);
  });

  it('is false when later seasons are not yet cached, even though every CACHED episode is watched — the actual bug this fix closes', () => {
    const entry = { ...baseEntry, seasons_cached: 1 }; // total_seasons is 2
    expect(isShowComplete(entry)).toBe(false);
  });

  it('is false for a RETURNING show even with full coverage and watched >= aired', () => {
    const entry = { ...baseEntry, show: { ...baseShow, status: 'RETURNING' as const } };
    expect(isShowComplete(entry)).toBe(false);
  });

  it('is false when nothing has aired yet (aired_episode_count === 0)', () => {
    const entry = { ...baseEntry, aired_episode_count: 0, watched_episode_count: 0 };
    expect(isShowComplete(entry)).toBe(false);
  });

  it('is false when the show is still behind (watched < aired)', () => {
    const entry = { ...baseEntry, watched_episode_count: 9 };
    expect(isShowComplete(entry)).toBe(false);
  });

  it('is false when total_seasons is 0 (show metadata not fully synced yet) — conservative by construction', () => {
    const entry = { ...baseEntry, show: { ...baseShow, total_seasons: 0 }, seasons_cached: 0 };
    expect(isShowComplete(entry)).toBe(false);
  });
});

describe('an older watchlist fetch never undoes an add or remove', () => {
  // Store writes are debounced to disk; write them now, not after teardown.
  afterEach(() => flushPersist());
  const empty = { count: 0, current_page: 1, total_pages: 1, next: null, previous: null, results: [] as WatchlistEntry[] };
  const entryFor = (tmdb_id: number): WatchlistEntry => ({
    id: tmdb_id, status: 'TO_WATCH', is_favorite: false, ignore_catchup: false,
    watched_episode_count: 0, aired_episode_count: 1, progress_percentage: 0,
    last_watched_at: null, active_rewatch: null, seasons_cached: 1, added_at: '', updated_at: '',
    show: { tmdb_id, title: 'Show', overview: '', poster_path: null, backdrop_path: null,
      first_air_date: null, status: 'RETURNING', vote_average: 0, total_seasons: 1, total_episodes: 1,
      original_language: 'en', genres: [], next_episode_air_date: null, next_episode_season_number: null,
      next_episode_number: null, next_episode_name: null,
      episodes: [{ tmdb_id: tmdb_id * 10, season_number: 1, episode_number: 1, title: 'E', air_date: '2020-01-01', runtime_minutes: 30, is_watched: false }] },
  });
  const buckets = (...ids: number[]) => ({ to_watch: { ...empty, count: ids.length, results: ids.map(entryFor) }, up_to_date: empty, archived: empty });
  const ids = () => useWatchStore.getState().watchlist.to_watch.results.map((e) => e.show.tmdb_id);

  function staleFetch(data: unknown) {
    let resolve!: () => void;
    (api.get as jest.Mock).mockReset().mockImplementation(() => new Promise((r) => { resolve = () => r({ data }); }));
    const done = useWatchStore.getState().fetchWatchlist();
    return { land: () => { resolve(); return done; } };
  }

  beforeEach(() => {
    (api.post as jest.Mock).mockReset();
    (api as any).delete = jest.fn();
    jest.spyOn(useWatchStore.getState(), 'syncWidgetData').mockImplementation(async () => {});
    jest.spyOn(useWatchStore.getState(), 'fetchProfile').mockImplementation(async () => {});
  });

  it('keeps a show added while the fetch was in flight', async () => {
    useWatchStore.setState({ watchlist: buckets(1) });
    const fetch = staleFetch(buckets(1));
    (api.post as jest.Mock).mockResolvedValue({ data: entryFor(2) });
    await useWatchStore.getState().addShowToWatchlist(2);
    await fetch.land();
    expect(ids()).toContain(2);
  });

  it('keeps a show removed while the fetch was in flight', async () => {
    useWatchStore.setState({ watchlist: buckets(1, 2) });
    const fetch = staleFetch(buckets(1, 2));
    (api as any).delete.mockResolvedValue({ data: { show_id: 2, watched_episode_ids: [], was_favorite: false, was_status: 'TO_WATCH', was_ignore_catchup: false } });
    await useWatchStore.getState().removeShowFromWatchlist(2);
    await fetch.land();
    expect(ids()).not.toContain(2);
  });
});

describe('a failed tick keeps its error on screen', () => {
  // Store writes are debounced to disk; write them now, not after teardown.
  afterEach(() => flushPersist());
  const empty = { count: 0, current_page: 1, total_pages: 1, next: null, previous: null, results: [] as WatchlistEntry[] };
  const page = { count: 0, current_page: 1, total_pages: 1, next: null, previous: null, results: [] };
  const entry: WatchlistEntry = {
    id: 1, status: 'TO_WATCH', is_favorite: false, ignore_catchup: false,
    watched_episode_count: 0, aired_episode_count: 1, progress_percentage: 0,
    last_watched_at: null, active_rewatch: null, seasons_cached: 1, added_at: '', updated_at: '',
    show: { tmdb_id: 300, title: 'Show', overview: '', poster_path: null, backdrop_path: null,
      first_air_date: null, status: 'RETURNING', vote_average: 0, total_seasons: 1, total_episodes: 1,
      original_language: 'en', genres: [], next_episode_air_date: null, next_episode_season_number: null,
      next_episode_number: null, next_episode_name: null,
      episodes: [{ tmdb_id: 3001, season_number: 1, episode_number: 1, title: 'E', air_date: '2020-01-01', runtime_minutes: 30, is_watched: false }] },
  };

  beforeEach(() => {
    const watchlist = { to_watch: { ...empty, count: 1, results: [entry] }, up_to_date: empty, archived: empty };
    useWatchStore.setState({ watchlist, history: page, error: null, profile: null });
    (api.get as jest.Mock).mockReset().mockImplementation((url: string) =>
      Promise.resolve({ data: url.startsWith('/watchlist') ? watchlist : page })
    );
    (api.post as jest.Mock).mockReset().mockRejectedValue(new Error('Network Error'));
    jest.spyOn(useWatchStore.getState(), 'syncWidgetData').mockImplementation(async () => {});
    jest.spyOn(useWatchStore.getState(), 'fetchProfile').mockImplementation(async () => {});
  });

  it('single tick', async () => {
    await useWatchStore.getState().toggleWatchState(3001);
    await new Promise((r) => setTimeout(r, 0));
    expect(useWatchStore.getState().error).toBeTruthy();
  });

  it('bulk mark reports failure to the screen', async () => {
    const ok = await useWatchStore.getState().bulkToggleWatchState([3001], true);
    await new Promise((r) => setTimeout(r, 0));
    expect(ok).toBe(false);
    expect(useWatchStore.getState().error).toBeTruthy();
  });
});

describe('Watch History loads more pages as you scroll (audit P1 #7)', () => {
  afterEach(() => flushPersist());
  const entry = (id: string) => ({ id } as any);
  const pageOf = (current_page: number, total_pages: number, ids: string[]) =>
    ({ count: 50, current_page, total_pages, next: null, previous: null, results: ids.map(entry) });

  beforeEach(() => {
    (api.get as jest.Mock).mockReset();
    useWatchStore.setState({ history: pageOf(1, 2, ['a', 'b']), isLoadingHistory: false });
  });

  it('appends the next page', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: pageOf(2, 2, ['c']) });
    await useWatchStore.getState().fetchNextHistoryPage();
    expect(api.get).toHaveBeenCalledWith('/watch-history/?page=2');
    expect(useWatchStore.getState().history.results.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(useWatchStore.getState().history.current_page).toBe(2);
  });

  it('stops at the last page and while a page is loading', async () => {
    useWatchStore.setState({ history: pageOf(2, 2, ['a']) });
    await useWatchStore.getState().fetchNextHistoryPage();
    useWatchStore.setState({ history: pageOf(1, 2, ['a']), isLoadingHistory: true });
    await useWatchStore.getState().fetchNextHistoryPage();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('skips rows it already has when a new watch shifted the pages', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: pageOf(2, 2, ['b', 'c']) });
    await useWatchStore.getState().fetchNextHistoryPage();
    expect(useWatchStore.getState().history.results.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('movie ticks do not undo each other (audit P2 #14)', () => {
  afterEach(() => flushPersist());
  const movie = (tmdb_id: number) => ({ updated_at: '', movie: { tmdb_id, runtime_minutes: 100, is_watched: false } } as any);
  const watchedIds = () => useWatchStore.getState().movieWatchlist.watched.map((i) => i.movie.tmdb_id);

  beforeEach(() => {
    (api.post as jest.Mock).mockReset();
    useWatchStore.setState({
      movieWatchlist: { watch_next: [movie(1), movie(2)], watched: [] },
      profile: { total_time_watched: 0, earned_badges: [] } as any,
      fetchProfile: jest.fn().mockResolvedValue(undefined),
    });
  });

  it('a failed tick rolls back only its own movie', async () => {
    let failFirst!: (e: unknown) => void;
    (api.post as jest.Mock)
      .mockReturnValueOnce(new Promise((_, reject) => { failFirst = reject; }))
      .mockResolvedValueOnce({ data: { total_time_watched: 200 } });
    const first = useWatchStore.getState().toggleMovieWatchState(1);
    await useWatchStore.getState().toggleMovieWatchState(2);
    failFirst(new Error('offline'));
    expect(await first).toBe(false);
    expect(watchedIds()).toEqual([2]);
    expect(useWatchStore.getState().profile!.total_time_watched).toBe(100);
    // Overlapping ticks answer out of order: the server total is re-read.
    expect(useWatchStore.getState().fetchProfile).toHaveBeenCalled();
  });

  it('dates a tick at once, and clears the date on undo', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { total_time_watched: 100 } });
    await useWatchStore.getState().toggleMovieWatchState(1);
    const [item] = useWatchStore.getState().movieWatchlist.watched;
    expect(Date.now() - Date.parse(item.watched_at!)).toBeLessThan(5000);
    await useWatchStore.getState().toggleMovieWatchState(1);
    expect(useWatchStore.getState().movieWatchlist.watch_next[0].watched_at).toBeNull();
  });

  it('ignores a second tap while the same movie is on the wire', async () => {
    let finish!: (v: unknown) => void;
    (api.post as jest.Mock).mockReturnValue(new Promise((r) => { finish = r; }));
    const first = useWatchStore.getState().toggleMovieWatchState(1);
    await useWatchStore.getState().toggleMovieWatchState(1);
    finish({ data: { total_time_watched: 100 } });
    await first;
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(watchedIds()).toEqual([1]);
  });
});

describe('a failed remove or preference change keeps other shows changes (audit P2 #14)', () => {
  afterEach(() => flushPersist());
  const entry = (tmdb_id: number) => ({ show: { tmdb_id }, ignore_catchup: false } as any);
  const page = (results: any[]) => ({ count: results.length, current_page: 1, total_pages: 1, next: null, previous: null, results });
  const buckets = () => ({ to_watch: page([entry(1), entry(2)]), up_to_date: page([]), archived: page([]) });
  const results = () => useWatchStore.getState().watchlist.to_watch.results;

  beforeEach(() => useWatchStore.setState({ watchlist: buckets(), fetchProfile: jest.fn(), syncWidgetData: jest.fn() }));

  it('a failed remove puts back only that show', async () => {
    let fail!: (e: unknown) => void;
    (api as any).delete = jest.fn().mockReturnValue(new Promise((_, reject) => { fail = reject; }));
    const removal = useWatchStore.getState().removeShowFromWatchlist(1);
    // Another change lands while the remove is on the wire.
    const w = useWatchStore.getState().watchlist;
    useWatchStore.setState({ watchlist: { ...w, to_watch: page(w.to_watch.results.map((e) => ({ ...e, ignore_catchup: true }))) } });
    fail(new Error('offline'));
    await removal;
    expect(results().map((e) => e.show.tmdb_id).sort()).toEqual([1, 2]);
    expect(results().find((e) => e.show.tmdb_id === 2)!.ignore_catchup).toBe(true);
    expect(useWatchStore.getState().watchlist.to_watch.count).toBe(2);
  });

  it('a failed catch-up preference reverts only that show', async () => {
    let fail!: (e: unknown) => void;
    (api.post as jest.Mock).mockReset()
      .mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }))
      .mockResolvedValueOnce({ data: {} });
    const first = useWatchStore.getState().setCatchupPreference(1, true);
    await useWatchStore.getState().setCatchupPreference(2, true);
    fail(new Error('offline'));
    await first;
    expect(results().map((e) => e.ignore_catchup)).toEqual([false, true]);
  });
});

describe('parallel analytics fetches share one flag and error (audit P2 #14)', () => {
  afterEach(() => flushPersist());

  it('stays loading until the last one ends, and keeps an earlier failure', async () => {
    let finish!: (v: unknown) => void;
    let failFirst!: (e: unknown) => void;
    (api.get as jest.Mock).mockReset()
      .mockReturnValueOnce(new Promise((_, reject) => { failFirst = reject; }))
      .mockReturnValueOnce(new Promise((r) => { finish = r; }))
      .mockResolvedValueOnce({ data: [] });
    useWatchStore.setState({ analyticsError: null, isLoadingAnalytics: false });
    const dashboard = useWatchStore.getState().fetchDashboard();
    const genres = useWatchStore.getState().fetchGenres();
    failFirst(new Error('offline'));
    await dashboard;
    expect(useWatchStore.getState().isLoadingAnalytics).toBe(true);
    await useWatchStore.getState().fetchCompletion(); // starts after the failure, while genres is still out
    expect(useWatchStore.getState().analyticsError).toBeTruthy();
    finish({ data: [] });
    await genres;
    expect(useWatchStore.getState().isLoadingAnalytics).toBe(false);
    expect(useWatchStore.getState().analyticsError).toBeTruthy();
  });
});

describe('stats fetches send the viewer time zone (audit P2 #13)', () => {
  afterEach(() => flushPersist());

  it('sends timezone with statistics, monthly summary and movie stats', async () => {
    (api.get as jest.Mock).mockReset().mockResolvedValue({ data: [] });
    const store = useWatchStore.getState();
    await store.fetchStatistics();
    await store.fetchMonthlyRecap();
    await store.fetchMovieAnalytics();
    for (const call of (api.get as jest.Mock).mock.calls) {
      expect(call[1]?.params?.timezone).toBeTruthy();
    }
    expect(api.get).toHaveBeenCalledTimes(3);
  });

  it('fetchYearReview does not ask for the End Credits accent colour', async () => {
    (api.get as jest.Mock).mockResolvedValueOnce({ data: { year: 2026 } });
    await useWatchStore.getState().fetchYearReview(2026);
    const call = (api.get as jest.Mock).mock.calls.at(-1)!;
    expect(call[0]).toBe('/analytics/year-review/');
    expect(call[1].params).not.toHaveProperty('accent');
  });
});
