// Slow phones (lib/motion isLowEndDevice) get the still version of everything
// decorative that loops or animates layout; a normal phone keeps every bit of
// it. Same components, same data, two phones.
let mockMemory = 8;
const mockSetPreference = jest.fn();
jest.mock('expo-device', () => ({ get totalMemory() { return mockMemory * 1024 ** 3; } }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => true }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: (p: object) => require('react').createElement(require('react-native').View, { testID: 'blur', ...p }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => {
  const actual = jest.requireActual('../lib/theme');
  return { ...actual, useAppTheme: () => ({ theme: actual.themes.dark, name: 'dark', setPreference: mockSetPreference }) };
});
jest.mock('../lib/useEndCredits', () => ({ hasCredits: () => false, useEndCreditsReview: () => ({ review: null }), useEndCreditsSeason: () => null }));
jest.mock('../store/preferencesStore', () => ({ usePreferencesStore: () => undefined }));
const mockLoops = jest.fn();
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated/mock');
  return {
    ...actual,
    withRepeat: (a: unknown) => { mockLoops(); return a; },
    withTiming: (to: unknown) => to, // never reports the end, as if still running
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Phone = 'normal' | 'slow';
/** Loads the app's modules as they would load on that phone. */
async function on(phone: Phone, check: (load: (path: string) => any, tools: typeof import('@testing-library/react-native'), React: typeof import('react')) => void | Promise<void>) {
  mockMemory = phone === 'slow' ? 2 : 8;
  mockLoops.mockClear();
  jest.resetModules();
  const React = require('react');
  // /pure: the usual entry registers its own afterEach, not allowed inside a test.
  const tools = require('@testing-library/react-native/pure');
  await check((path) => require(path), tools, React);
  await tools.cleanup();
}

it('counts only a weak phone as slow, and never confuses it with the Reduce Motion setting', async () => {
  await on('normal', (load) => {
    expect(load('../lib/motion').prefersStill()).toBe(false);
  });
  await on('slow', (load) => {
    expect(load('../lib/motion').prefersStill()).toBe(true);
    // Taps, ticks and the tab pill stay animated: they read this one.
    expect(load('../lib/motion').isReduceMotionEnabled()).toBe(false);
  });
});

it('does not call a 3 GB iPhone slow, but does call a 3 GB Android slow', async () => {
  await on('normal', (load) => {
    const { isLowEndDevice } = load('../lib/motion');
    expect(isLowEndDevice('ios', 17, 2.9 * 1024 ** 3)).toBe(false);
    expect(isLowEndDevice('ios', 15, 2 * 1024 ** 3)).toBe(true);
    expect(isLowEndDevice('android', 34, 2.9 * 1024 ** 3)).toBe(true);
  });
});

const LOOPING: [string, string, object, ((m: any) => any)?][] = [
  ['hub glow', '../components/HaloGlow', {}],
  ['loading rows', '../components/RowSkeleton', { rows: 2 }],
  ['poster wall', '../components/EndCreditsBanner', { posters: ['/a.jpg'] }, (m) => m.PosterWall],
];
it.each(LOOPING)('%s loops on a normal phone and holds still on a slow one', async (_name, path, props, pick = (m) => m.default) => {
  await on('normal', async (load, { render }, React) => {
    await render(React.createElement(pick(load(path)), props));
    expect(mockLoops).toHaveBeenCalled();
  });
  await on('slow', async (load, tools, React) => {
    await tools.render(React.createElement(pick(load(path)), props));
    expect(mockLoops).not.toHaveBeenCalled();
    expect(tools.screen.toJSON()).not.toBeNull(); // still drawn, just not moving
  });
});

it('skips the poster flight on a slow phone only', async () => {
  const measure = { currentTarget: { measureInWindow: (cb: (...n: number[]) => void) => cb(0, 0, 100, 150) } };
  for (const [phone, flights] of [['normal', 1], ['slow', 0]] as const) {
    await on(phone, (load) => {
      const { flyPoster, listenForPoster } = load('../lib/posterFlight');
      const seen = jest.fn();
      listenForPoster(seen);
      flyPoster(measure, '/p.jpg', true);
      expect(seen).toHaveBeenCalledTimes(flights);
    });
  }
});

it('switches the theme at once on a slow phone, with the circle on a normal one', async () => {
  for (const [phone, calls] of [['normal', 0], ['slow', 1]] as const) {
    await on(phone, async (load, { render, act }, React) => {
      const { default: Host, revealTheme } = load('../components/ThemeReveal');
      mockSetPreference.mockClear();
      await render(React.createElement(Host));
      await act(() => revealTheme('light', { x: 1, y: 1 }, jest.fn()));
      expect(mockSetPreference).toHaveBeenCalledTimes(calls);
    });
  }
});

it('drops the confetti on a slow phone but still celebrates', async () => {
  const pieces: Record<string, number> = {};
  for (const phone of ['normal', 'slow'] as const) {
    await on(phone, async (load, tools, React) => {
      await tools.render(React.createElement(load('../components/CompletionCelebration').default,
        { visible: true, title: 'Dark', posterPath: null, onDismiss: jest.fn() }));
      expect(tools.screen.getByText('Series Complete!')).toBeTruthy();
      pieces[phone] = JSON.stringify(tools.screen.toJSON()).split('"translateX"').length - 1;
    });
  }
  expect(pieces.normal).toBeGreaterThan(10);
  expect(pieces.slow).toBe(0);
});
