// client-mobile/__tests__/cascadeDismiss.test.tsx
// 2026-12-04 audit P2 #10: tapping outside the catch-up prompt, or Android
// back, ran "Just this one" and marked the episode.

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import CascadeModal from '../components/CascadeModal';

it('treats the backdrop and Android back as dismiss, not as "Just this one"', async () => {
  const onCancel = jest.fn();
  const onDismiss = jest.fn();
  await render(<CascadeModal visible showTitle="S" episodeLabel="S01E02" previousCount={1} onConfirm={jest.fn()} onCancel={onCancel} onDismiss={onDismiss} />);
  await fireEvent.press(screen.getByLabelText('Close without marking'));
  await fireEvent(screen.getByText('Mark previous episodes?'), 'requestClose');
  expect(onDismiss).toHaveBeenCalledTimes(2);
  expect(onCancel).not.toHaveBeenCalled();
});
