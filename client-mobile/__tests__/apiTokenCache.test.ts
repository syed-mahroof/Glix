import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');
const SCAN_DIRS = ['app', 'components', 'lib', 'store', 'widgets'];
const SKIP_FILE = path.join(ROOT, 'lib', 'api.ts');
const SECURE_STORE_CALL = /SecureStore\.(get|set|delete)ItemAsync/;

function walk(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
}

describe('access/refresh token cache invariant (C2)', () => {
  it('confines every SecureStore access/refresh-token call to lib/api.ts', () => {
    const files: string[] = [];
    for (const dir of SCAN_DIRS) {
      const abs = path.join(ROOT, dir);
      if (fs.existsSync(abs)) walk(abs, files);
    }

    const offenders = files
      .filter((f) => f !== SKIP_FILE)
      .filter((f) => SECURE_STORE_CALL.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(ROOT, f));

    expect(offenders).toEqual([]);
  });
});

describe('getAccessToken / setTokens / clearTokens', () => {
  const mockGetItemAsync = jest.fn();
  const mockSetItemAsync = jest.fn().mockResolvedValue(undefined);
  const mockDeleteItemAsync = jest.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    jest.doMock('expo-secure-store', () => ({
      getItemAsync: mockGetItemAsync,
      setItemAsync: mockSetItemAsync,
      deleteItemAsync: mockDeleteItemAsync,
    }));
    require('../lib/warmup').noteServer(true); // awake: see sleepingServer.test.ts
  });

  // Streak days are counted in the viewer's zone (backend RequestTimeZoneMiddleware).
  it('sends the device time zone on every request', async () => {
    mockGetItemAsync.mockResolvedValue(null);
    const { api } = require('../lib/api');
    const { deviceTimeZone } = require('../lib/dateFormat');
    let sent: unknown;
    api.defaults.adapter = async (config: any) => {
      sent = config.headers['X-Timezone'];
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };
    await api.get('/ping/');
    expect(sent).toBe(deviceTimeZone());
  });

  it('single-flights concurrent reads into one keychain call', async () => {
    mockGetItemAsync.mockResolvedValue('tok-1');
    const { getAccessToken } = require('../lib/api');

    const results = await Promise.all([
      getAccessToken(),
      getAccessToken(),
      getAccessToken(),
      getAccessToken(),
    ]);

    expect(results).toEqual(['tok-1', 'tok-1', 'tok-1', 'tok-1']);
    expect(mockGetItemAsync).toHaveBeenCalledTimes(1);

    // A further sequential call after the cache is warm costs nothing more.
    await getAccessToken();
    await getAccessToken();
    expect(mockGetItemAsync).toHaveBeenCalledTimes(1);
  });

  it('logs a 429 correlation ID and source without logging private request data or retrying', async () => {
    mockGetItemAsync.mockResolvedValue('private-token');
    const { api } = require('../lib/api');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const adapter = jest.fn(async (config: unknown) => {
      throw Object.assign(new Error('429'), {
        config, isAxiosError: true,
        response: {
          status: 429, data: 'private-response',
          headers: { 'x-glix-rate-limit-source': 'tmdb', 'x-glix-request-id': 'glix-reference', 'rndr-id': 'render-reference', 'retry-after': '30' },
        },
      });
    });
    api.defaults.adapter = adapter;
    try {
      await expect(api.get('/users/private-name/?query=private-search')).rejects.toThrow('429');
      expect(adapter).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith('[Glix] HTTP 429', {
        source: 'tmdb', route: '/users/:username/', method: 'GET',
        requestId: 'glix-reference', renderId: 'render-reference', retryAfterMs: 30_000,
      });
      expect(JSON.stringify(warn.mock.calls)).not.toContain('private-');
    } finally {
      warn.mockRestore();
    }
  });

  it('still retries a transient 503 on a Discover read', async () => {
    mockGetItemAsync.mockResolvedValue('token');
    const { api } = require('../lib/api');
    api.defaults.adapter = jest.fn()
      .mockImplementationOnce(async (config: unknown) => {
        throw Object.assign(new Error('503'), { config, response: { status: 503 } });
      })
      .mockImplementationOnce(async (config: unknown) => ({ data: { sections: [] }, status: 200, headers: {}, config }));

    await expect(api.get('/discover/feed/')).resolves.toMatchObject({ status: 200 });
    expect(api.defaults.adapter).toHaveBeenCalledTimes(2);
  });

  it('a failed refresh-token read never leaves later 401s waiting forever', async () => {
    mockGetItemAsync.mockImplementation((key: string) =>
      key === 'refresh_token' ? Promise.reject(new Error('keystore')) : Promise.resolve('tok')
    );
    const { api } = require('../lib/api');
    api.defaults.adapter = async (config: any) => {
      throw Object.assign(new Error('401'), { config, response: { status: 401, config }, isAxiosError: true });
    };
    const settle = (p: Promise<unknown>) =>
      Promise.race([p.then(() => 'ok', () => 'rejected'), new Promise((r) => setTimeout(() => r('hung'), 300))]);

    expect(await settle(api.get('/a/'))).toBe('rejected');
    expect(await settle(api.get('/b/'))).toBe('rejected');
  });

  // Audit #14: a refresh started by the previous session must not write its
  // tokens (or clear them on a 401) after a login or logout happened meanwhile.
  const startRefreshThen = async (answer: Promise<unknown>) => {
    mockGetItemAsync.mockImplementation((key: string) => Promise.resolve(key === 'refresh_token' ? 'old-refresh' : 'old-access'));
    const lib = require('../lib/api');
    const post = jest.spyOn(require('axios'), 'post').mockReturnValue(answer as any);
    lib.api.defaults.adapter = async (config: any) => {
      throw Object.assign(new Error('401'), { config, response: { status: 401, config }, isAxiosError: true });
    };
    const request = lib.api.get('/a/').catch(() => undefined);
    for (let i = 0; i < 50 && !post.mock.calls.length; i++) await new Promise((r) => setTimeout(r, 0));
    expect(post).toHaveBeenCalled();
    return { lib, request };
  };

  it('a refresh that finishes after a new login keeps the new session', async () => {
    let finish!: (v: unknown) => void;
    const { lib, request } = await startRefreshThen(new Promise((r) => { finish = r; }));
    await lib.setTokens('new-access', 'new-refresh');
    finish({ data: { access: 'old-session-access', refresh: 'old-session-refresh' } });
    await request;
    expect(await lib.getAccessToken()).toBe('new-access');
    expect(mockSetItemAsync).not.toHaveBeenCalledWith('access_token', 'old-session-access');
  });

  it('a refresh rejected after a new login does not log the new session out', async () => {
    let fail!: (e: unknown) => void;
    const { lib, request } = await startRefreshThen(new Promise((_, reject) => { fail = reject; }));
    await lib.setTokens('new-access', 'new-refresh');
    fail(Object.assign(new Error('401'), { response: { status: 401 }, isAxiosError: true }));
    await request;
    expect(await lib.getAccessToken()).toBe('new-access');
    expect(mockDeleteItemAsync).not.toHaveBeenCalled();
  });

  it('does not poison the cache on a rejected read', async () => {
    mockGetItemAsync.mockRejectedValueOnce(new Error('SecureStore timeout'));
    const { getAccessToken } = require('../lib/api');

    await expect(getAccessToken()).rejects.toThrow('SecureStore timeout');

    mockGetItemAsync.mockResolvedValueOnce('tok-2');
    await expect(getAccessToken()).resolves.toBe('tok-2');
    expect(mockGetItemAsync).toHaveBeenCalledTimes(2);
  });

  it('setTokens updates the cache synchronously, before the SecureStore write resolves', async () => {
    let resolveWrite: () => void = () => {};
    mockSetItemAsync.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveWrite = resolve;
      })
    );
    const { getAccessToken, setTokens } = require('../lib/api');

    const writePromise = setTokens('new-token', 'new-refresh');
    // Cache already reflects the new token even though the write hasn't
    // resolved yet — this is what makes refresh-token rotation correct.
    await expect(getAccessToken()).resolves.toBe('new-token');
    expect(mockGetItemAsync).not.toHaveBeenCalled();

    resolveWrite();
    await writePromise;
  });

  it('clearTokens marks the cache definitively empty, skipping SecureStore on read', async () => {
    const { getAccessToken, clearTokens } = require('../lib/api');
    await clearTokens();

    await expect(getAccessToken()).resolves.toBeNull();
    expect(mockGetItemAsync).not.toHaveBeenCalled();
  });

  it.each(['rotate', 'logout'])('ignores a stale native token read after %s', async (action) => {
    let resolve: (value: string) => void = () => {};
    mockGetItemAsync.mockReturnValueOnce(new Promise<string>((done) => { resolve = done; }));
    const { getAccessToken, setTokens, clearTokens } = require('../lib/api');
    const read = getAccessToken();
    if (action === 'rotate') await setTokens('rotated', 'refresh');
    else await clearTokens();
    resolve('stale');
    await expect(read).resolves.toBe(action === 'rotate' ? 'rotated' : null);
    await expect(getAccessToken()).resolves.toBe(action === 'rotate' ? 'rotated' : null);
  });

  it('updates root auth guards on login/logout and releases the subscription', async () => {
    const { subscribeAuthChanges, setTokens, clearTokens } = require('../lib/api');
    const listener = jest.fn();
    const unsubscribe = subscribeAuthChanges(listener);
    await setTokens('login-token');
    await clearTokens();
    expect(listener.mock.calls).toEqual([[true], [false]]);
    unsubscribe();
    await setTokens('another-token');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
