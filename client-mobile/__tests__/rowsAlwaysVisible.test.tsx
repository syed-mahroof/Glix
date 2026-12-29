// client-mobile/__tests__/rowsAlwaysVisible.test.tsx
// 2026-12-29: History showed gaps exactly one row high. The first rows were
// drawn at opacity 0 and relied on an animation to become visible; when that
// was lost, the row stayed blank. A list row must be visible as rendered.
jest.mock('@shopify/flash-list', () => ({
  FlashList: ({ data, renderItem }: any) => data.map((item: any, index: number) => require('react').createElement(require('react').Fragment, { key: index }, renderItem({ item, index }))),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => null) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => false }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
for (const name of ['HaloGlow', 'EndCreditsBanner', 'CascadeModal']) jest.doMock(`../components/${name}`, () => () => null);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
const mockRow = ({ item, showTitle }: any) => require('react').createElement(require('react-native').Text, { testID: 'row' }, item?.showTitle ?? item?.show_title ?? showTitle ?? 'row');
jest.mock('../components/HistoryRow', () => mockRow);
jest.mock('../components/ShowRow', () => mockRow);
jest.mock('../components/UpcomingRow', () => ({ __esModule: true, default: mockRow, UpcomingRow: mockRow }));
jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn() }, API_BASE_URL: '' }));

import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useWatchStore } from '../store/watchStore';

const show = (id: number, nextAir: string) => ({
  id, status: 'TO_WATCH', watched_episode_count: 1, aired_episode_count: 2, progress_percentage: 50, seasons_cached: 1, last_watched_at: '2026-12-27T00:00:00Z', active_rewatch: null,
  show: { tmdb_id: id, title: `Show ${id}`, poster_path: null, status: 'RETURNING', genres: ['Drama'], original_language: 'en', first_air_date: '2020-01-01', total_seasons: 1,
    episodes: [1, 2].map((n) => ({ tmdb_id: id * 10 + n, season_number: 1, episode_number: n, title: 'E', air_date: n === 1 ? '2020-01-01' : nextAir, runtime_minutes: 40, is_watched: n === 1 })) },
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z') });
  const empty = { count: 0, next: null, previous: null, results: [] };
  useWatchStore.setState({
    ...useWatchStore.getInitialState(),
    watchlist: { to_watch: { ...empty, results: [show(1, '2020-01-08'), show(2, '2020-01-08'), show(3, '2027-01-03')] }, up_to_date: empty, archived: empty },
    history: { ...empty, current_page: 1, total_pages: 1, results: [1, 2, 3].map((n) => ({ id: `h${n}`, episode: show(n, '2020-01-08').show.episodes[0], show_id: n, show_title: `Show ${n}`, show_poster_path: null, watched_at: '2026-12-01T00:00:00Z' })) },
    fetchWatchlist: jest.fn(), fetchHistory: jest.fn(),
  } as never, true);
});
afterEach(() => jest.useRealTimers());

it.each(['Watch next', 'History', 'Upcoming'])('draws every row of %s visible from the start', async (tab) => {
  const Screen = require('../app/(tabs)/index').default;
  await render(<Screen />);
  await fireEvent.press(screen.getByRole('tab', { name: tab }));
  const rows = screen.getAllByTestId('row');
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    for (let node: any = row; node; node = node.parent) {
      expect((StyleSheet.flatten(node.props?.style) as { opacity?: number } | undefined)?.opacity ?? 1).toBe(1);
    }
  }
});
