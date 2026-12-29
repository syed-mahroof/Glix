// client-mobile/__tests__/listStartsAtTop.test.tsx
// 2026-12-29: opening "Last watched" in My Shows landed in the middle of the
// list. FlashList v2 keeps the first visible row on screen when its data
// changes, wherever the new order puts that row. Lists behind tabs therefore
// start again at the top, and never follow a row that moved.
const mockLists: { id: number; pinned: boolean }[] = [];
jest.mock('@shopify/flash-list', () => {
  const { useState } = require('react');
  let next = 0;
  return { FlashList: (props: any) => {
    const [id] = useState(() => ++next);
    mockLists.push({ id, pinned: !props.maintainVisibleContentPosition?.disabled });
    return null;
  } };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({ username: 'sam' }), useFocusEffect: () => {}, useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => null) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => false }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
for (const name of ['HaloGlow', 'ViewToggle', 'EndCreditsBanner', 'WatchlistFilterSheet', 'CascadeModal', 'PageHead']) jest.doMock(`../components/${name}`, () => () => null);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/LanguageFilterModal', () => ({ __esModule: true, default: () => null, languageDisplayName: (l: string) => l }));
jest.mock('../lib/api', () => ({ api: { get: jest.fn(() => new Promise(() => {})), post: jest.fn(), patch: jest.fn() }, API_BASE_URL: '' }));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useSocialStore } from '../store/socialStore';
import { useWatchStore } from '../store/watchStore';

const show = (id: number, anime = false) => ({
  id, status: 'TO_WATCH', watched_episode_count: 1, aired_episode_count: 2, progress_percentage: 50, seasons_cached: 1,
  last_watched_at: `2026-12-0${id}T00:00:00Z`, active_rewatch: null,
  show: { tmdb_id: id, title: `Show ${id}`, poster_path: null, status: 'RETURNING', genres: anime ? ['Animation'] : ['Drama'], original_language: anime ? 'ja' : 'en', first_air_date: '2020-01-01', total_seasons: 1,
    episodes: [1, 2].map((n) => ({ tmdb_id: id * 10 + n, season_number: 1, episode_number: n, title: 'E', air_date: '2020-01-01', runtime_minutes: 40, is_watched: n === 1 })) },
});
const movie = (id: number, seen: boolean) => ({
  id, watched_at: seen ? '2026-12-01T00:00:00Z' : null, updated_at: '', added_at: '', rewatch_count: 0,
  movie: { tmdb_id: id, title: `Movie ${id}`, poster_path: null, release_date: '2020-01-01', runtime_minutes: 100, genres_string: 'Drama', vote_average: 7, original_language: 'en', is_watched: seen },
});

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z') });
  mockLists.length = 0;
  const empty = { count: 0, next: null, previous: null, results: [] };
  useWatchStore.setState({
    ...useWatchStore.getInitialState(),
    watchlist: { to_watch: { ...empty, results: [show(1), { ...show(2), last_watched_at: '2026-12-27T00:00:00Z' }, show(3, true), show(4, true)] }, up_to_date: empty, archived: empty },
    movieWatchlist: { watch_next: [movie(1, false)], watched: [movie(2, true)] },
    history: { ...empty, current_page: 1, total_pages: 1, results: [{ id: 'h', episode: show(1).show.episodes[0], show_id: 1, show_title: 'Show 1', show_poster_path: null, watched_at: '2026-12-01T00:00:00Z' }] },
    fetchWatchlist: jest.fn(), fetchMovieWatchlist: jest.fn(), fetchHistory: jest.fn(),
  } as never, true);
  const person = { id: 1, username: 'a', profile_picture: null, is_following: false, is_self: false };
  useSocialStore.setState({ followers: { sam: [person] }, following: { sam: [person] }, isLoadingConnections: false, fetchFollowers: jest.fn(), fetchFollowing: jest.fn() } as never);
});
afterEach(() => jest.useRealTimers());

it.each([
  ['My Shows', () => require('../app/profile/shows').default, 'Last watched'],
  ['My Movies', () => require('../app/profile/movies').default, 'Last watched'],
  ['My Anime', () => require('../app/profile/anime').default, 'Last watched'],
  ['the Movies page', () => require('../app/(tabs)/movies').default, 'Watched'],
  ['the Shows page', () => require('../app/(tabs)/index').default, 'Been a while'],
  ['the Shows page History', () => require('../app/(tabs)/index').default, 'History'],
  ['Followers', () => require('../app/user/[username]/connections').default, 'Following'],
])('%s starts at the top of a newly opened tab and follows no row', async (_name, load, tab) => {
  const Screen = load();
  await render(<Screen />);
  const before = mockLists.at(-1)!;
  await fireEvent.press(screen.getByRole('tab', { name: tab }));
  const after = mockLists.at(-1)!;
  expect(after.id).not.toBe(before.id);
  expect(after.pinned).toBe(false);
});
