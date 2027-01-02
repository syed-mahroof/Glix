// client-mobile/__tests__/signInWaking.test.tsx
// 2026-12-29: "Too many requests. Try again shortly." on sign-in. A 429 with no
// Glix source header and no `detail` never reached our backend, and reads
// already wait it out (wakingServer429.test.ts). Sign-in did not.
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }), Link: ({ children }: any) => children }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-apple-authentication', () => ({ isAvailableAsync: jest.fn().mockResolvedValue(false) }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn().mockResolvedValue(true), signIn: jest.fn().mockResolvedValue({ data: { idToken: 'id' } }) },
  statusCodes: {},
}));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/AuthHead', () => () => null);
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme }) }; });

import React from 'react';
import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import ForgotPasswordScreen from '../app/forgot-password';
import LoginScreen from '../app/login';

const adapter = jest.fn();
const refuse = (status: number, data: unknown = '', headers: Record<string, string> = {}) => async (config: InternalAxiosRequestConfig) => {
  throw new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, null, {
    status, data, headers: new AxiosHeaders(headers), config, statusText: '',
  });
};
const ok = (data: unknown) => async (config: InternalAxiosRequestConfig) => ({ data, status: 200, statusText: 'OK', headers: {}, config });
// The press only settles once the request does, so the clock has to run meanwhile.
async function press(button: Parameters<typeof fireEvent.press>[0], ms = 5000) {
  const pressed = fireEvent.press(button);
  await jest.advanceTimersByTimeAsync(ms);
  await pressed;
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
}
const originalAdapter = axios.defaults.adapter;

async function signIn(ms?: number) {
  await render(<LoginScreen />);
  await fireEvent.changeText(screen.getByPlaceholderText('Username'), 'sam');
  await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'pw');
  await press(screen.getByText('Sign In'), ms);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(axios, 'get').mockResolvedValue({ data: {} }); // the health check
  adapter.mockReset();
  mockReplace.mockReset();
  axios.defaults.adapter = adapter;
});
afterEach(() => { axios.defaults.adapter = originalAdapter; jest.useRealTimers(); jest.restoreAllMocks(); });

it('signs in after a refusal from in front of the server, without an error', async () => {
  adapter.mockImplementationOnce(refuse(429)).mockImplementation(ok({ access: 'a', refresh: 'r' }));
  await signIn();
  expect(screen.queryByText(/429|Too many/)).toBeNull();
  expect(mockReplace).toHaveBeenCalledWith('/loading');
  expect(adapter).toHaveBeenCalledTimes(2);
});

it('does the same for Sign in with Google', async () => {
  adapter.mockImplementationOnce(refuse(429)).mockImplementation(ok({ access: 'a', refresh: 'r', created: false }));
  await render(<LoginScreen />);
  await press(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(mockReplace).toHaveBeenCalledWith('/loading');
});

it('does the same for a password reset code', async () => {
  adapter.mockImplementationOnce(refuse(429)).mockImplementation(ok({}));
  await render(<ForgotPasswordScreen />);
  await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'a@b.co');
  await press(screen.getByText('Send code'));
  expect(screen.getByText('If that email is registered, a 6-digit code has been sent.')).toBeTruthy();
});

it('stops after two more tries and says it in plain words', async () => {
  adapter.mockImplementation(refuse(429));
  await signIn(10_000);
  expect(screen.getByText('Glix is waking up. Try again in a minute.')).toBeTruthy();
  expect(adapter).toHaveBeenCalledTimes(3);
});

it.each([
  ['a real Glix limit', refuse(429, { detail: 'Request was throttled.' }, { 'Retry-After': '30' }), 'Too many requests. Try again in 30 seconds.'],
  ['a server that is down', refuse(503, '<html></html>'), "Glix isn't responding right now. Try again in a minute."],
  ['a wrong password', refuse(401, { detail: 'No active account found.' }), 'No active account found.'],
])('never repeats %s', async (_name, response, message) => {
  adapter.mockImplementation(response);
  await signIn();
  expect(screen.getByText(message)).toBeTruthy();
  expect(adapter).toHaveBeenCalledTimes(1);
});
