// Statistics became part of Analytics on 2026-12-28; old links still open it.
jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})) } }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (run: () => void) => require('react').useEffect(run, [run]) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  Redirect: ({ href }: { href: string }) => { const { Text } = require('react-native'); return <Text>{`to ${href}`}</Text>; },
}));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => true }));
for (const name of ['HaloGlow', 'AmbientGlow', 'WatchHeatmap', 'WatchStreakCard', 'CompletionRateCard', 'GenreChart', 'HorizontalMediaList']) {
  jest.doMock(`../components/${name}`, () => ({ __esModule: true, default: () => null }));
}
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import BarRow from '../components/BarRow';
import { useWatchStore } from '../store/watchStore';

const AnalyticsScreen = require('../app/analytics').default;
const StatisticsScreen = require('../app/statistics').default;

const idle = () => Object.fromEntries(['fetchDashboard', 'fetchStatistics', 'fetchGenres', 'fetchHeatmap', 'fetchStreak', 'fetchCompletion', 'fetchMonthlyRecap']
  .map((name) => [name, jest.fn()]));
const stat = (period: string, label: string, episodes_watched: number) => ({ period, label, episodes_watched, minutes_watched: 30 });
const statistics = {
  watch_time: { total_hours: 490, avg_minutes_per_day: 334, avg_minutes_per_week: 2340 }, most_watched_day: 'Sunday',
  top_shows: [{ tmdb_id: 1, title: 'Severance', poster_path: null, episodes_watched: 54 }],
  daily: [stat('2026-12-04', 'Dec 04', 1)], weekly: [stat('2026-W48', 'Week 48', 2), stat('2026-W49', 'Week 49', 3)],
  monthly: [stat('2026-11', 'Nov 2026', 7), stat('2026-12', 'Dec 2026', 9)], yearly: [],
} as any;

beforeEach(() => {
  jest.useFakeTimers();
  useWatchStore.setState({ ...idle(), dashboard: null, statistics: null, monthlyRecap: [], genres: [], heatmap: [], streak: null, completion: null,
    isLoadingAnalytics: false, analyticsError: null } as any);
});
afterEach(() => jest.useRealTimers());

it('opens on the whole picture with what Statistics used to show', async () => {
  useWatchStore.setState({ statistics });
  await render(<AnalyticsScreen />);
  expect(useWatchStore.getState().fetchStatistics).toHaveBeenCalledTimes(1);
  for (const text of ['490h', '5h 34m', '39h', 'Sunday', 'Severance', '54 eps', 'Dec 2026: 9 episodes']) expect(screen.getByText(text)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Nov 2026: 7 episodes'));
  expect(screen.getByText('Nov 2026: 7 episodes')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Week'));
  expect(screen.getByText('Week 49: 3 episodes')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Year'));
  expect(screen.getByText('No data yet')).toBeTruthy();
});

it('offers a retry instead of zeros when nothing loaded', async () => {
  useWatchStore.setState({ analyticsError: 'Offline' });
  await render(<AnalyticsScreen />);
  expect(screen.queryByText('0h')).toBeNull();
  await fireEvent.press(screen.getByText('Retry'));
  expect(useWatchStore.getState().fetchStatistics).toHaveBeenCalledTimes(2);
});

it('sends an old Statistics link to Analytics', async () => {
  await render(<StatisticsScreen />);
  expect(screen.getByText('to /analytics')).toBeTruthy();
});

it('fits twelve months without scrolling and lights the chosen one', async () => {
  const pick = jest.fn();
  const bars = Array.from({ length: 12 }, (_, i) => ({ key: String(i + 1), label: 'JFMAMJJASOND'[i], said: `Month ${i + 1}`, value: i, extra: i === 3 ? 2 : 0 }));
  await render(<BarRow bars={bars} selected="12" onSelect={pick} />);
  expect(screen.getAllByRole('button')).toHaveLength(12);
  expect(screen.getByRole('button', { name: 'Month 12', selected: true })).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Month 4'));
  expect(pick).toHaveBeenCalledWith('4');
});
