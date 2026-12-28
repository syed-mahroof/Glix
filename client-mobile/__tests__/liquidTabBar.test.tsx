jest.mock('../components/GlassBlur', () => 'GlassBlur');
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../lib/theme', () => ({
  ...jest.requireActual('../lib/theme'),
  useAppTheme: () => ({ theme: mockTheme }),
}));

import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Platform } from 'react-native';
import LiquidTabBar from '../components/LiquidTabBar';
import { darkTheme, lightTheme } from '../lib/theme';

let mockTheme = darkTheme;
afterEach(() => jest.restoreAllMocks());

it.each([darkTheme, lightTheme])('renders the $name inactive tint and activates the tab on Android', async (theme) => {
  mockTheme = theme;
  jest.replaceProperty(Platform, 'OS', 'android');
  const showsIcon = jest.fn(() => null);
  const moviesIcon = jest.fn(() => null);
  const navigate = jest.fn();
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  const props = {
    state: { index: 0, routes: [{ key: 'shows', name: 'index' }, { key: 'movies', name: 'movies' }] },
    descriptors: {
      shows: { options: { title: 'Shows', tabBarIcon: showsIcon } },
      movies: { options: { title: 'Movies', tabBarIcon: moviesIcon } },
    },
    navigation: { emit, navigate },
  } as unknown as BottomTabBarProps;
  await render(<LiquidTabBar {...props} />);
  expect(showsIcon).toHaveBeenCalledWith({ color: theme.colors.onAccent, focused: true, size: 24 });
  expect(moviesIcon).toHaveBeenCalledWith({ color: theme.colors.textSecondary, focused: false, size: 24 });
  const movies = screen.getByRole('button', { name: 'Movies', selected: false });
  expect(movies.props.accessibilityActions).toEqual([{ name: 'activate' }]);
  await fireEvent(movies, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'movies', canPreventDefault: true });
  expect(navigate).toHaveBeenCalledWith('movies', undefined);
});
