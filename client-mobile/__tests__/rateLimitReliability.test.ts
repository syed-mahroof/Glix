jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('expo-sharing', () => ({}));

import { AxiosError, AxiosHeaders } from 'axios';
import { api } from '../lib/api';
import { extractErrorMessage } from '../lib/errors';
import { pollImportJob } from '../lib/migration';
import { flushPersist } from '../lib/persistStorage';
import { useDiscoverStore, type DiscoverMediaItem } from '../store/discoverStore';
import { useWatchStore, type MovieWatchlistBuckets } from '../store/watchStore';

function rateLimited(headers = new AxiosHeaders()) {
  const error = new AxiosError('Request failed with status code 429');
  error.response = { status: 429, data: '', headers, config: { headers: new AxiosHeaders() }, statusText: 'Too Many Requests' };
  return error;
}

const get = api.get as jest.Mock;

beforeEach(() => {
  get.mockReset();
  useDiscoverStore.setState(useDiscoverStore.getInitialState(), true);
  useWatchStore.setState(useWatchStore.getInitialState(), true);
});

afterEach(() => flushPersist());

it('turns an unstructured 429 into an actionable message and uses the cooldown if present', () => {
  expect(extractErrorMessage(rateLimited())).toBe('Glix is waking up. Try again in a minute.');
  // Our own server, passing on a limit without a wait time.
  expect(extractErrorMessage(rateLimited(new AxiosHeaders({ 'X-Glix-Rate-Limit-Source': 'tmdb' })))).toBe('Too many requests. Try again shortly.');
  expect(extractErrorMessage(rateLimited(new AxiosHeaders({ 'Retry-After': '60' })))).toBe(
    'Too many requests. Try again in 60 seconds.',
  );
});

it.each(['search', 'filtered'] as const)('keeps loaded %s results when the next page fails and retries only on request', async (list) => {
  const title: DiscoverMediaItem = {
    tmdb_id: 1, title: 'First title', media_type: 'movie', release_date: null,
    overview: '', poster_path: null, backdrop_path: null, vote_average: 0,
  };
  const next = { ...title, tmdb_id: 2 };
  useDiscoverStore.setState({
    searchQuery: 'thor', searchResults: [title], searchTotalPages: 3,
    filteredResults: [title], filteredTotalPages: 3,
  });
  get.mockRejectedValueOnce(rateLimited()).mockResolvedValueOnce({ data: { results: [next], page: 2, total_pages: 3 } });
  const store = useDiscoverStore.getState();
  const loadMore = list === 'search' ? store.loadMoreSearchResults : store.loadMoreFilteredResults;

  await loadMore();
  expect(useDiscoverStore.getState()[`${list}Results`]).toEqual([title]);
  expect(useDiscoverStore.getState()[`${list}NextPageError`]).toBe('Glix is waking up. Try again in a minute.');
  await loadMore();
  expect(get).toHaveBeenCalledTimes(1);

  await loadMore(true);
  expect(get).toHaveBeenCalledTimes(2);
  expect(useDiscoverStore.getState()[`${list}Results`]).toEqual([title, next]);
  expect(useDiscoverStore.getState()[`${list}NextPageError`]).toBeNull();
});

it('honors Retry-After before making another import status request', async () => {
  jest.useFakeTimers();
  try {
    const result = { status: 'SUCCESS', processed: 1 };
    get.mockRejectedValueOnce(rateLimited(new AxiosHeaders({ 'retry-after': '60' }))).mockResolvedValueOnce({ data: result });
    const polling = pollImportJob('test-job');
    await jest.advanceTimersByTimeAsync(59_999);
    expect(get).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(polling).resolves.toBe(result);
    expect(get).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});

it('discards an older movie watchlist response and a response arriving after account reset', async () => {
  let finish: (data: { data: MovieWatchlistBuckets }) => void = () => {};
  const stale = { watch_next: [], watched: [] };
  const latest: MovieWatchlistBuckets = {
    watch_next: [{
      id: 1, added_at: '', updated_at: '', watched_at: null, rewatch_count: 0,
      movie: {
        tmdb_id: 100, title: 'Test movie', overview: '', poster_path: null, backdrop_path: null,
        release_date: null, runtime_minutes: 100, genres_string: '', vote_average: 0,
        original_language: 'en', is_watched: false,
      },
    }],
    watched: [],
  };
  get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce({ data: latest });
  const action = useWatchStore.getState().fetchMovieWatchlist;
  const older = action();
  await action();
  finish({ data: stale });
  await older;
  expect(useWatchStore.getState().movieWatchlist).toBe(latest);

  get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const beforeReset = action();
  useWatchStore.setState(useWatchStore.getInitialState(), true);
  finish({ data: latest });
  await beforeReset;
  expect(useWatchStore.getState().movieWatchlist).toEqual(stale);
});
