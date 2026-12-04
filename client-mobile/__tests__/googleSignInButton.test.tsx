jest.mock('../lib/socialAuth', () => ({ signInWithGoogle: jest.fn().mockResolvedValue(null), signInWithApple: jest.fn() }));
jest.mock('expo-apple-authentication', () => ({ isAvailableAsync: jest.fn().mockResolvedValue(false) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
let mockThemeName: 'light' | 'dark' = 'dark';
jest.mock('../lib/theme', () => {
  const actual = jest.requireActual('../lib/theme');
  return { ...actual, useAppTheme: () => ({ theme: mockThemeName === 'light' ? actual.lightTheme : actual.darkTheme }) };
});

import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import SocialSignInButtons from '../components/SocialSignInButtons';
import { signInWithGoogle } from '../lib/socialAuth';

const button = () => screen.getByRole('button', { name: 'Sign in with Google' });
const style = () => StyleSheet.flatten(button().props.style);

it('draws the Google button in the Sign In shape with Google dark colours, and signs in on press', async () => {
  mockThemeName = 'dark';
  await render(<SocialSignInButtons onSuccess={jest.fn()} onError={jest.fn()} />);
  expect(style()).toMatchObject({ height: 52, borderRadius: 14, backgroundColor: '#131314', borderColor: '#8E918F' });
  await fireEvent.press(button());
  expect(signInWithGoogle).toHaveBeenCalledTimes(1);
});

it('uses Google light colours on the light theme', async () => {
  mockThemeName = 'light';
  await render(<SocialSignInButtons onSuccess={jest.fn()} onError={jest.fn()} />);
  expect(style()).toMatchObject({ backgroundColor: '#FFFFFF', borderColor: '#747775' });
});
