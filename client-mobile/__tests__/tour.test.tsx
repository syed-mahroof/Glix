// client-mobile/__tests__/tour.test.tsx
// 2026-12-26: the new-user tour and the button guide.

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() } }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => true }));
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/GlassBlur', () => () => null);
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../store/watchStore', () => ({
  useWatchStore: require('zustand').create(() => ({
    profile: { id: 7, username: 'moviefan' },
    watchlist: { to_watch: { results: [{ show: { tmdb_id: 1, title: 'My Own Show', poster_path: null } }] } },
  })),
}));

import React from 'react';
import { View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TourScreen from '../app/tour';
import { GUIDE, HUBS, STEPS } from '../components/tour/content';
import { api } from '../lib/api';

// Walking through 44 buttons is slow when the whole suite runs at once.
jest.setTimeout(30000);

const mockRouter = { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = {};

const pass = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });
const tap = (name: string | RegExp, role: any = 'button') => fireEvent.press(screen.getAllByRole(role, { name })[0], { stopPropagation() {} });
/** The tab bar listens to gestures, not presses; this is its screen-reader tap. */
const hub = (name: string) => fireEvent(screen.getByRole('button', { name }), 'accessibilityTap');
const start = async (params: Record<string, string> = {}) => {
  mockParams = params;
  await render(<TourScreen />);
  await pass(500);
};
/** Closes a "well done" message the way a user does. */
const goOn = async () => { await tap('Continue'); await pass(600); };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation((cb: any) => cb(30, 172, 130, 195));
});
afterEach(() => {
  // Practice only: whatever a test tapped, nothing may leave the phone.
  for (const call of Object.values(api)) expect(call).not.toHaveBeenCalled();
  jest.useRealTimers();
});

it('takes a new user through all four moves to the ticket', async () => {
  await start();
  await tap('Show me');
  await pass(600);

  expect(screen.getByText(STEPS[0].title)).toBeTruthy();
  await tap('Mark as watched', 'checkbox');
  await pass(600);
  expect(screen.getByText(STEPS[0].done!)).toBeTruthy();
  await goOn();

  expect(screen.getByText(STEPS[1].title)).toBeTruthy();
  await tap('Been a while', 'tab');
  await pass(600);
  await goOn();

  expect(screen.getByText(STEPS[2].title)).toBeTruthy();
  await tap('Upcoming', 'tab');
  await pass(600);
  await goOn();

  expect(screen.getByText(STEPS[3].title)).toBeTruthy();
  await hub('Discover');
  await pass(900);

  expect(screen.getByText(STEPS[4].title)).toBeTruthy();
  await fireEvent(screen.getByTestId('tour-poster'), 'longPress', { nativeEvent: { pageX: 60, pageY: 400 } });
  await pass(300);
  expect(screen.getByText(STEPS[5].title)).toBeTruthy();
  await tap('Watchlist');
  await pass(1600);

  expect(screen.getByText('You’re all set.')).toBeTruthy();
  await tap('Start watching');
  expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)');
});

it('moves on by itself after a success, but only once the right thing was tapped', async () => {
  await start({ mode: 'steps' });
  await tap('Been a while', 'tab');
  await pass(6000);
  expect(screen.getByText(STEPS[0].title)).toBeTruthy();
  await tap('Mark as watched', 'checkbox');
  await pass(5000);
  expect(screen.getByText(STEPS[1].title)).toBeTruthy();
});

it('can be skipped on the first screen', async () => {
  await start();
  await tap("I'll look around myself");
  expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)');
});

it('goes back to Settings when it was opened from there', async () => {
  await start({ mode: 'steps' });
  await tap('Skip the tour');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('uses the shows a new user just picked, and samples when replayed from Settings', async () => {
  await start();
  await tap('Show me');
  await pass(600);
  expect(screen.getByText('My Own Show')).toBeTruthy();
  await screen.unmount();
  await start({ mode: 'steps' });
  expect(screen.queryByText('My Own Show')).toBeNull();
});

it('opens a poster without holding, and returns to the hold step when the peek is closed', async () => {
  await start({ mode: 'steps' });
  for (const [name, role] of [['Mark as watched', 'checkbox'], ['Been a while', 'tab'], ['Upcoming', 'tab']] as const) {
    await tap(name, role);
    await pass(600);
    await goOn();
  }
  await hub('Discover');
  await pass(900);
  await tap('Open it for me');
  await pass(300);
  await tap('Close quick peek');
  await pass(600);
  expect(screen.getByText(STEPS[4].title)).toBeTruthy();
});

it.each(HUBS.map((hub) => [hub.key, hub.title] as const))('explains every button on %s without doing it', async (key, title) => {
  await start({ mode: 'guide' });
  await hub(title);
  await pass(400);
  expect(GUIDE[key].length).toBeGreaterThan(5);
  for (const { name, how, text } of GUIDE[key]) {
    await tap(`${name}. What does it do?`);
    await pass(400);
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getAllByText(how).length).toBeGreaterThan(0);
    await tap('All buttons');
    await pass(400);
  }
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it('reads through the whole guide with Next and closes at the end', async () => {
  await start({ mode: 'guide' });
  const all = HUBS.flatMap((hub) => GUIDE[hub.key]);
  await tap(`${all[0].name}. What does it do?`);
  for (const entry of all) {
    await pass(400);
    expect(screen.getByText(entry.text)).toBeTruthy();
    await tap(/^Next|^Finish/);
  }
  await pass(400);
  expect(screen.queryByText(all[all.length - 1].text)).toBeNull();
  await tap('Close the guide');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('explains the two tabs the Movies hub really has', () => {
  const names = GUIDE.movies.map(({ name }) => name);
  expect(names).toContain('Watched');
  expect(names).not.toContain('Last watched');
});
