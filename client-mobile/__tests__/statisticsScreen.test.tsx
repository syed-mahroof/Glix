jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})) } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/MonthlySummaryCard', () => () => null);
jest.mock('lucide-react-native', () => ({ ArrowLeft: require('react-native').View }));
jest.mock('../lib/theme', () => ({ ...jest.requireActual('../lib/theme'), useAppTheme: () => ({ theme: { colors: {
  bg: '#000', accentInk: '#e4fa1a', accentFill: '#e4fa1a', onAccent: '#000', trackRing: '#444', negative: '#f00',
  textPrimary: '#fff', textSecondary: '#aaa', textTertiary: '#888', glassFill: '#222', hairline: '#333',
} } }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import StatisticsScreen from '../app/statistics';
import { useWatchStore } from '../store/watchStore';

// Store writes are debounced to disk; fake timers drop them at teardown.
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('shows whole bar labels instead of cutting them to 5 characters', async () => {
  useWatchStore.setState({
    fetchStatistics: jest.fn(), fetchMonthlyRecap: jest.fn(), isLoadingAnalytics: false, analyticsError: null, monthlyRecap: [],
    statistics: {
      watch_time: { total_hours: 1, avg_minutes_per_day: 1, avg_minutes_per_week: 1 }, top_shows: [], most_watched_day: null,
      daily: [{ period: '2026-12-04', label: 'Dec 04', episodes_watched: 1, minutes_watched: 30 }],
      weekly: [{ period: '2026-W49', label: 'Week 49', episodes_watched: 1, minutes_watched: 30 }],
      monthly: [], yearly: [],
    } as any,
  } as any);
  await render(<StatisticsScreen />);

  await fireEvent.press(screen.getByText('Weekly'));
  expect(screen.getByText('Week\n49')).toBeTruthy();
  await fireEvent.press(screen.getByText('Daily'));
  expect(screen.getByText('Dec\n04')).toBeTruthy();
});
