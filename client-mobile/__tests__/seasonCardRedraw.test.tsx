// Show page: every season card was redrawn whenever anything on the page
// changed, because each one got new functions every time. Now only the card
// that changed is drawn again, and its tap and tick still do the same.
jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
const mockPush = jest.fn();
const mockRouter = { back: jest.fn(), push: mockPush, canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ id: '31' }), useFocusEffect: () => {} }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('../components/PressableScale', () => { const { Pressable } = require('react-native'); return (p: any) => <Pressable accessibilityRole="button" {...p} />; });
// One ring per season card, so its calls are the cards drawn.
const mockRing = jest.fn((_props: any) => null);
jest.mock('../components/ProgressRing', () => ({ ProgressRing: (props: any) => mockRing(props) }));
for (const name of ['ArtworkWash', 'CascadeModal', 'Snackbar', 'EditablePoster', 'RatingReviewCard', 'SeriesWatchCalculator', 'AddToListSheet']) {
  jest.doMock(`../components/${name}`, () => ({ __esModule: true, default: () => null }));
}

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useWatchStore } from '../store/watchStore';

const ShowPage = require('../app/show/[id]').default;
afterEach(() => flushPersist());

// Season 1: 1 of 4 watched, season 2: 2 of 4, season 3: 3 of 4.
const episodes = [1, 2, 3].flatMap((s) => [1, 2, 3, 4].map((n) => ({
  tmdb_id: s * 10 + n, season_number: s, episode_number: n, title: `E${n}`, air_date: '2020-01-01', air_datetime: null, runtime_minutes: 40, is_watched: n <= s,
})));
const show = { tmdb_id: 31, title: 'Dark', overview: 'x', status: 'ENDED', first_air_date: '2017-01-01', genres: [], vote_average: 8, total_seasons: 3, poster_path: '/p.jpg', backdrop_path: null };

it('draws only the season being ticked, and sends the right season', async () => {
  (api.post as jest.Mock).mockResolvedValue({ data: { has: false, ids: [] } });
  (api.get as jest.Mock).mockImplementation((url: string) => {
    if (/\/season\//.test(url)) return new Promise(() => {}); // the tick stays in flight
    if (url === '/shows/31/') return Promise.resolve({ data: show });
    return Promise.resolve({ data: /credits/.test(url) ? { cast: [], crew: [] } : /recommend/.test(url) ? { results: [] } : [] });
  });
  const none = { count: 0, next: null, previous: null, results: [] };
  const entry = { id: 1, status: 'WATCHING', is_favorite: false, active_rewatch: null, show: { ...show, episodes } };
  useWatchStore.setState({ fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined), fetchShowRewatchDetail: jest.fn(), showRewatchDetail: {},
    watchlist: { to_watch: { ...none, count: 1, results: [entry] }, up_to_date: none, archived: none } } as any);

  await render(<ShowPage />);
  await screen.findByText('Season 2');
  await act(async () => {});
  mockRing.mockClear();

  await fireEvent.press(screen.getAllByLabelText('Mark Season Watched')[1]);
  expect((api.get as jest.Mock).mock.calls.filter(([url]) => /\/season\//.test(url)).map(([url]) => url)).toEqual(['/shows/31/season/2/']);
  const drawn = mockRing.mock.calls.map(([p]) => p.percentage).filter((p) => p !== undefined); // the page has a ring of its own
  expect([...new Set(drawn)]).toEqual([50]);

  await fireEvent.press(screen.getByText('Season 3'));
  expect(mockPush).toHaveBeenCalledWith('/show/31/season/3');
});
