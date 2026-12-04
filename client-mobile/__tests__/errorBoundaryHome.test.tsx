// client-mobile/__tests__/errorBoundaryHome.test.tsx
// 2026-12-04 audit P3 #17: "Try again" re-rendered the same broken screen
// forever, with no way out.

jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });

import React from 'react';
import { Text } from 'react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act, fireEvent, screen } from '@testing-library/react-native';

import ErrorBoundary from '../components/ErrorBoundary';

it('gets back to the home screen from a screen that always crashes', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await renderRouter(
    {
      _layout: () => <ErrorBoundary><Stack /></ErrorBoundary>,
      '(tabs)/index': () => <Text>Home screen</Text>,
      broken: () => { throw new Error('boom'); },
    },
    { initialUrl: '/' }
  );
  await act(async () => { router.push('/broken'); });
  await act(async () => { await fireEvent.press(screen.getByText('Go home')); });
  expect(screen.getByText('Home screen')).toBeTruthy();
});
