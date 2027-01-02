// A 429 with no Glix source header and no `detail` never came from our
// backend: the host answers that way while the free server is still waking.
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => 'token'),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { api, clearTokens, setTokens } from '../lib/api';
import { noteServer } from '../lib/warmup';
import { flushPersist } from '../lib/persistStorage';
import { useWatchStore } from '../store/watchStore';

const adapter = jest.fn();
let health: jest.SpyInstance;

const tooMany = (data: unknown = '', headers: Record<string, string> = {}) => async (config: InternalAxiosRequestConfig) => {
  throw new AxiosError('Request failed with status code 429', 'ERR_BAD_REQUEST', config, null, {
    status: 429, data, headers: new AxiosHeaders(headers), config, statusText: '',
  });
};
const ok = (data: unknown) => async (config: InternalAxiosRequestConfig) => ({ data, status: 200, statusText: 'OK', headers: {}, config });
const settle = (promise: Promise<unknown>) => promise.then(() => 'resolved', () => 'rejected');

beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  health = jest.spyOn(axios, 'get').mockResolvedValue({ data: {} });
  adapter.mockReset();
  api.defaults.adapter = adapter;
  await setTokens('token');
  noteServer(true); // thought to be awake; sleepingServer.test.ts covers the rest
  useWatchStore.setState(useWatchStore.getInitialState(), true);
});

afterEach(() => {
  flushPersist();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('keeps Shows free of an error banner while the server wakes, then loads the list', async () => {
  const bucket = { count: 0, next: null, previous: null, results: [] };
  health.mockImplementationOnce(() => new Promise((resolve) => { setTimeout(() => resolve({ data: {} }), 8000); }));
  adapter.mockImplementationOnce(tooMany()).mockImplementationOnce(ok({ to_watch: bucket, up_to_date: bucket, archived: bucket }));

  const load = useWatchStore.getState().fetchWatchlist();
  await jest.advanceTimersByTimeAsync(3000);
  expect(useWatchStore.getState()).toMatchObject({ error: null, isLoadingWatchlist: true });
  expect(adapter).toHaveBeenCalledTimes(1); // still asleep: the list is not re-requested yet

  await jest.advanceTimersByTimeAsync(10_000);
  await load;
  expect(useWatchStore.getState()).toMatchObject({ error: null, isLoadingWatchlist: false });
  expect(adapter).toHaveBeenCalledTimes(2);
});

it('shares one wake-up check between reads that fail together', async () => {
  health.mockImplementationOnce(() => new Promise((resolve) => { setTimeout(() => resolve({ data: {} }), 1000); }));
  adapter.mockImplementationOnce(tooMany()).mockImplementationOnce(tooMany()).mockImplementation(ok('data'));
  const reads = Promise.all([api.get('/watchlist/'), api.get('/watch-history/')]);
  await jest.advanceTimersByTimeAsync(10_000);
  await expect(reads).resolves.toHaveLength(2);
  expect(health).toHaveBeenCalledTimes(1);
});

it('reports the 429 after two retries', async () => {
  adapter.mockImplementation(tooMany());
  const read = settle(api.get('/watchlist/'));
  await jest.advanceTimersByTimeAsync(10_000);
  await expect(read).resolves.toBe('rejected');
  expect(adapter).toHaveBeenCalledTimes(3);
});

it('waits as long as a short Retry-After asks', async () => {
  adapter.mockImplementationOnce(tooMany('', { 'Retry-After': '20' })).mockImplementation(ok('data'));
  const read = settle(api.get('/watchlist/'));
  await jest.advanceTimersByTimeAsync(19_000);
  expect(adapter).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(2000);
  await expect(read).resolves.toBe('resolved');
});

it.each([
  ['a Glix limit from an older backend', tooMany({ detail: 'Request was throttled.', code: 429 })],
  ['a limit marked by the backend', tooMany('', { 'X-Glix-Rate-Limit-Source': 'tmdb' })],
  ['a long Retry-After', tooMany('', { 'Retry-After': '600' })],
])('does not retry %s', async (_name, response) => {
  adapter.mockImplementation(response);
  const read = settle(api.get('/watchlist/'));
  await jest.advanceTimersByTimeAsync(0);
  await expect(read).resolves.toBe('rejected');
  expect(adapter).toHaveBeenCalledTimes(1);
});

it('never repeats a write', async () => {
  adapter.mockImplementation(tooMany());
  const write = settle(api.post('/watch-state/toggle/', {}));
  await jest.advanceTimersByTimeAsync(0);
  await expect(write).resolves.toBe('rejected');
  expect(adapter).toHaveBeenCalledTimes(1);
});

it('does not re-send a read after the account signed out during the wait', async () => {
  adapter.mockImplementationOnce(tooMany()).mockImplementation(ok('old account data'));
  const read = settle(api.get('/watchlist/'));
  await jest.advanceTimersByTimeAsync(100);
  await clearTokens();
  await jest.advanceTimersByTimeAsync(10_000);
  await expect(read).resolves.toBe('rejected');
  expect(adapter).toHaveBeenCalledTimes(1);
});
