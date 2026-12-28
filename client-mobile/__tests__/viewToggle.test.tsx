// 2026-12-28: one list/grid button; the icon shows the view you are in and
// the label names the action. Slow phones change without sliding.

let mockStill = false;
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  return { ...mock, withSpring: jest.fn((to: number) => to) };
});
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../lib/motion', () => ({ prefersStill: () => mockStill, SNAP_SPRING: {} }));

import React from 'react';
import { StyleSheet } from 'react-native';
import { withSpring } from 'react-native-reanimated';
import { fireEvent, render, screen } from '@testing-library/react-native';

import ViewToggle from '../components/ViewToggle';
import { usePreferencesStore } from '../store/preferencesStore';

const spring = withSpring as unknown as jest.Mock;
beforeEach(() => {
  mockStill = false;
  spring.mockClear();
  usePreferencesStore.setState({ defaultLayout: 'list', layoutOverrides: {} });
});

it('changes only its own page and names the action', async () => {
  await render(<ViewToggle scope="movies" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Switch to grid view' }));
  expect(usePreferencesStore.getState().layoutOverrides).toEqual({ movies: 'grid' });
  expect(screen.getByRole('button', { name: 'Switch to list view' })).toBeTruthy();
  expect(spring).toHaveBeenCalledWith(1, expect.anything());
});

it('jumps to the new shape on a slow phone', async () => {
  mockStill = true;
  await render(<ViewToggle scope="shows" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Switch to grid view' }));
  expect(spring).not.toHaveBeenCalled();
  expect(usePreferencesStore.getState().layoutOverrides).toEqual({ shows: 'grid' });
});

it('is large enough to touch', async () => {
  await render(<ViewToggle scope="shows" />);
  expect(StyleSheet.flatten(screen.getByRole('button').props.style)).toMatchObject({ minWidth: 44, minHeight: 48 });
});
