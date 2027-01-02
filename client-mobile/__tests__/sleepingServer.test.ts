// The free server sleeps after 15 quiet minutes. Render's edge answers a burst
// aimed at a sleeping server with 429 and keeps refusing while it is asked
// again, so the app must wake it with one request and hold the rest back.
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => 'token'),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { api, clearTokens, postAuth, setTokens } from '../lib/api';
import { extractErrorMessage } from '../lib/errors';

const MINUTE = 60_000;
const adapter = jest.fn();
let health: jest.SpyInstance;
let now = Date.now();

const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
const refused = () => new AxiosError('Request failed with status code 429', 'ERR_BAD_REQUEST', config, null, {
  status: 429, data: '', headers: new AxiosHeaders({ 'x-render-routing': 'hibernate-rate-limited' }), config, statusText: '',
});
const outcome = (promise: Promise<unknown>) => promise.then(() => 'ok', (error) => extractErrorMessage(error));
/** The server answers after `ms`, as a request held during a cold start does. */
const answersAfter = (ms: number) => () => new Promise((resolve) => { setTimeout(() => resolve({ data: {} }), ms); });

beforeEach(async () => {
  // Every test starts with a server nobody has heard from for a day.
  jest.useFakeTimers({ now: now += 24 * 60 * MINUTE });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  health = jest.spyOn(axios, 'get').mockResolvedValue({ data: {} });
  adapter.mockReset();
  adapter.mockImplementation(async (c: InternalAxiosRequestConfig) => ({ data: 'data', status: 200, statusText: 'OK', headers: {}, config: c }));
  api.defaults.adapter = adapter;
  await setTokens('token');
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it('wakes the server with one request and holds every read and write until it answers', async () => {
  health.mockImplementationOnce(answersAfter(40_000));
  const all = Promise.all([
    outcome(api.get('/watchlist/')), outcome(api.get('/watch-history/')), outcome(api.get('/movies/watchlist/')),
    outcome(api.post('/watch-state/toggle/', {})),
  ]);
  await jest.advanceTimersByTimeAsync(39_000);
  expect(health).toHaveBeenCalledTimes(1);
  expect(adapter).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(2000);
  await expect(all).resolves.toEqual(['ok', 'ok', 'ok', 'ok']);
  expect(adapter).toHaveBeenCalledTimes(4);
});

it('waits out the slowest start we have seen, 75 seconds', async () => {
  health.mockImplementation((_url: string, { timeout }: { timeout: number }) => timeout > 75_000
    ? answersAfter(75_000)()
    : new Promise((_, reject) => { setTimeout(() => reject(new AxiosError('timeout', 'ECONNABORTED', config)), timeout); }));
  const read = outcome(api.get('/watchlist/'));
  await jest.advanceTimersByTimeAsync(80_000);
  await expect(read).resolves.toBe('ok');
  expect(health).toHaveBeenCalledTimes(1);
});

it('asks nothing extra of a server that answered lately, and checks again after 14 quiet minutes', async () => {
  await api.get('/watchlist/');
  await api.get('/watchlist/');
  expect(health).toHaveBeenCalledTimes(1);
  jest.setSystemTime(Date.now() + 15 * MINUTE);
  await api.get('/watchlist/');
  expect(health).toHaveBeenCalledTimes(2);
});

it('leaves a refusing host alone for a while, then gets through without an error', async () => {
  health.mockRejectedValueOnce(refused()).mockRejectedValueOnce(refused());
  const reads = Promise.all([outcome(api.get('/watchlist/')), outcome(api.get('/movies/watchlist/'))]);
  await jest.advanceTimersByTimeAsync(9000);
  expect(health).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(20_000);
  expect(health).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(60_000);
  await expect(reads).resolves.toEqual(['ok', 'ok']);
  expect(health).toHaveBeenCalledTimes(3);
  expect(adapter).toHaveBeenCalledTimes(2);
});

it('says the server is waking up, not that the user asked too often', async () => {
  health.mockImplementation(async () => { throw refused(); });
  const read = outcome(api.get('/watchlist/'));
  await jest.advanceTimersByTimeAsync(5 * MINUTE);
  await expect(read).resolves.toBe('Glix is waking up. Try again in a minute.');
  expect(adapter).not.toHaveBeenCalled();
});

it('still fails fast without a connection', async () => {
  health.mockImplementation(async () => { throw new AxiosError('Network Error', 'ERR_NETWORK', config); });
  const read = outcome(api.get('/watchlist/'));
  await jest.advanceTimersByTimeAsync(3000);
  await expect(read).resolves.toBe("Can't reach Glix right now. Check your connection and try again.");
  expect(adapter).not.toHaveBeenCalled();
});

it('lets a widget give up on time while the server is still starting', async () => {
  health.mockImplementationOnce(answersAfter(40_000));
  const controller = new AbortController();
  const read = api.get('/watchlist/', { signal: controller.signal }).then(() => 'ok', (error) => axios.isCancel(error) && 'cancelled');
  await jest.advanceTimersByTimeAsync(15_000);
  controller.abort();
  await jest.advanceTimersByTimeAsync(0);
  await expect(read).resolves.toBe('cancelled');
  await jest.advanceTimersByTimeAsync(30_000);
});

it('does not send a change for the next account when the first one signed out during the wait', async () => {
  health.mockImplementationOnce(answersAfter(40_000));
  const write = outcome(api.post('/watch-state/toggle/', {}));
  await jest.advanceTimersByTimeAsync(5000);
  await clearTokens();
  await setTokens('another account');
  await jest.advanceTimersByTimeAsync(40_000);
  await expect(write).resolves.not.toBe('ok');
  expect(adapter).not.toHaveBeenCalled();
});

it('holds sign-in back the same way', async () => {
  const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: {} });
  health.mockImplementationOnce(answersAfter(40_000));
  const signIn = outcome(postAuth('/auth/login/', {}));
  await jest.advanceTimersByTimeAsync(39_000);
  expect(post).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(2000);
  await expect(signIn).resolves.toBe('ok');
  expect(post).toHaveBeenCalledTimes(1);
});
