jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }), Link: ({ children }: any) => children }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/SocialSignInButtons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('lucide-react-native', () => {
  const Icon = require('react-native').View;
  return { Eye: Icon, EyeOff: Icon, Lock: Icon, User: Icon };
});
let mockThemeName: 'light' | 'dark' = 'dark';
jest.mock('../lib/theme', () => {
  const actual = jest.requireActual('../lib/theme');
  return { ...actual, useAppTheme: () => ({ theme: mockThemeName === 'light' ? actual.lightTheme : actual.darkTheme }) };
});

import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import LoginScreen from '../app/login';

const disc = () => StyleSheet.flatten(screen.getByTestId('login-logo-disc').props.style);

it('shows the round preloader logo, bare on dark and on a black disc on light', async () => {
  mockThemeName = 'dark';
  await render(<LoginScreen />);
  const logo = screen.getByTestId('login-logo-disc').props.children;
  expect(JSON.stringify(logo.props.source)).toContain('glix-logo');
  expect(disc().backgroundColor).toBeUndefined();

  mockThemeName = 'light';
  await render(<LoginScreen />);
  expect(disc().backgroundColor).toBe('#000000');
});
