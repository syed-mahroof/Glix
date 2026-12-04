// client-mobile/__tests__/polish17.test.tsx
// 2026-12-04 audit P3 #17: smaller UX bugs.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn(), patch: jest.fn(), delete: jest.fn() } }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/AnimatedSplash', () => function Splash({ onExitComplete }: any) { require('react').useEffect(() => { onExitComplete(); }, []); return null; });
jest.mock('../components/ReviewShareImage', () => ({ __esModule: true, default: require('react').forwardRef(() => null), SHARE_W: 360, SHARE_H: 640 }));
jest.mock('../lib/warmup', () => ({ waitForBackend: jest.fn(() => new Promise(() => {})) }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../lib/motion', () => ({ ...jest.requireActual('../lib/motion'), usePrefersReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(), releaseCapture: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { appOwnership: null } }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
}));

import React from 'react';
import { Alert, BackHandler, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import LoadingScreen from '../app/loading';
import AddToListSheet from '../components/AddToListSheet';
import { CommentComposer } from '../components/CommentComposer';
import ReviewShareSheet from '../components/ReviewShareSheet';
import Snackbar from '../components/Snackbar';
import TrailerButton from '../components/TrailerButton';
import { openShowFromNotifications } from '../lib/notifications';
import { flushPersist } from '../lib/persistStorage';

afterEach(() => flushPersist());

it('restarts the toast timer when the message changes', async () => {
  jest.useFakeTimers();
  const onDismiss = jest.fn();
  const { rerender } = await render(<Snackbar visible message="one" onDismiss={onDismiss} />);
  await act(async () => { jest.advanceTimersByTime(4000); });
  await rerender(<Snackbar visible message="two" onDismiss={onDismiss} />);
  await act(async () => { jest.advanceTimersByTime(4000); });
  expect(onDismiss).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(1100); });
  expect(onDismiss).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});

it('keeps the share sheet open when the preview is tapped', async () => {
  const onClose = jest.fn();
  await render(<ReviewShareSheet visible onClose={onClose} data={{ kind: 'movie', title: 'Dune', year: 2024, posterPath: null, backdropPath: null, rating: 4, note: '', username: 'a', updatedAt: null } as any} />);
  await fireEvent.press(screen.getByLabelText('Preview of your poster share image'));
  expect(onClose).not.toHaveBeenCalled();
});

it('closes the add-to-list sheet on Android back', async () => {
  const onClose = jest.fn();
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await render(<AddToListSheet visible onClose={onClose} mediaType="tv" tmdbId={1} />);
  const handler = listen.mock.calls.find((call) => call[0] === 'hardwareBackPress')![1];
  expect(handler()).toBe(true);
  expect(onClose).toHaveBeenCalled();
});

it('explains a failed comment post in plain words', async () => {
  const offline = Object.assign(new Error('Network Error'), { isAxiosError: true });
  await render(<CommentComposer onSubmit={jest.fn().mockRejectedValue(offline)} placeholder="Say" />);
  await fireEvent.changeText(screen.getByPlaceholderText('Say'), 'hi');
  await act(async () => { await fireEvent.press(screen.getByText('Post')); });
  expect(screen.getByText(/Can.t reach Glix/)).toBeTruthy();
});

it('tells the user when the trailer cannot open', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
  await render(<TrailerButton trailerKey="abc" />);
  await act(async () => { await fireEvent.press(screen.getByLabelText('Watch trailer')); });
  expect(alert).toHaveBeenCalled();
});

it('only follows the onboarding next link after boot', async () => {
  mockParams = { next: '/settings' };
  await render(<LoadingScreen />);
  expect(mockReplace).toHaveBeenLastCalledWith('/(tabs)');
  mockParams = { next: '/onboarding' };
  await render(<LoadingScreen />);
  expect(mockReplace).toHaveBeenLastCalledWith('/onboarding');
});

it('opens the show behind a tapped new-episode push, once', () => {
  const response = { notification: { request: { identifier: 'n1', content: { data: { type: 'new_episode', show_id: 1399 } } } } };
  (Notifications.getLastNotificationResponse as jest.Mock).mockReturnValue(response);
  const open = jest.fn();
  openShowFromNotifications(open);
  (Notifications.addNotificationResponseReceivedListener as jest.Mock).mock.calls[0][0](response);
  expect(open.mock.calls).toEqual([['/show/1399']]);
});
