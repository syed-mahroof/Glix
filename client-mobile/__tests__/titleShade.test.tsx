// Light theme: the words over the artwork on the show, movie and episode pages
// are white on a dark shade. Dark theme and pages without artwork stay as they were.

let mockName: 'dark' | 'light' = 'light';
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.themes[mockName], name: mockName }) }; });
jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
let mockId = '11';
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ id: mockId }), useFocusEffect: () => {} }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
jest.mock('../components/PressableScale', () => { const { Pressable } = require('react-native'); return (p: any) => <Pressable accessibilityRole="button" {...p} />; });
for (const name of ['ArtworkWash', 'CascadeModal', 'Snackbar', 'EditablePoster', 'RatingReviewCard', 'SeriesWatchCalculator', 'AddToListSheet']) {
  jest.doMock(`../components/${name}`, () => ({ __esModule: true, default: () => null }));
}

import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { api } from '../lib/api';
import { contrastRatio } from '../lib/endCreditsTint';
import { flushPersist } from '../lib/persistStorage';
import { darkTheme, lightTheme } from '../lib/theme';
import { useWatchStore } from '../store/watchStore';

const EpisodePage = require('../app/episode/[id]').default;
const MoviePage = require('../app/movie/[id]').default;
const ShowPage = require('../app/show/[id]').default;

afterEach(() => flushPersist());

const art = { backdrop_path: '/b.jpg', poster_path: '/p.jpg' };
const lists = { to_watch: { results: [] }, up_to_date: { results: [] }, archived: { results: [] } };
const ep = (n: number, still: string | null) => ({ tmdb_id: 10 + n, season_number: 1, episode_number: n, title: `Ep ${n}`, overview: 'x', air_date: '2020-01-01', runtime_minutes: 40, still_path: still, is_watched: n === 2 });

function serve(withArt: boolean) {
  const pictures = withArt ? art : { backdrop_path: null, poster_path: null };
  const still = withArt ? '/s.jpg' : null;
  (api.post as jest.Mock).mockResolvedValue({ data: { has: false, ids: [] } });
  (api.get as jest.Mock).mockImplementation((url: string) => {
    if (/^\/shows\/7\/season\//.test(url)) return Promise.resolve({ data: [ep(1, still), ep(2, still)] });
    if (/^\/episodes\/11\/$/.test(url)) return Promise.resolve({ data: { ...ep(1, still), interaction: null, show: { tmdb_id: 7, title: 'Severance', total_seasons: 1, ...pictures }, credits: { cast: [], guest_stars: [], directors: [], writers: [] } } });
    if (/^\/movies\/21\/detail\/$/.test(url)) return Promise.resolve({ data: { tmdb_id: 21, title: 'Dune', overview: 'x', release_date: '2020-01-01', runtime_minutes: 100, genres: ['Drama'], vote_average: 8.1, trailer_key: null, ...pictures } });
    if (/^\/shows\/31\/$/.test(url)) return Promise.resolve({ data: { tmdb_id: 31, title: 'Dark', overview: 'x', status: 'ENDED', first_air_date: '2017-01-01', genres: ['Drama'], vote_average: 8.7, total_seasons: 1, trailer_key: null, ...pictures } });
    if (/credits\/$/.test(url)) return Promise.resolve({ data: { cast: [], crew: [] } });
    if (/recommendations\/$/.test(url)) return Promise.resolve({ data: { results: [] } });
    return Promise.resolve({ data: [] });
  });
  useWatchStore.setState({ fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined), fetchMovieWatchlist: jest.fn(), fetchShowRewatchDetail: jest.fn(), showRewatchDetail: {}, watchlist: lists, movieWatchlist: { watch_next: [], watched: [] } } as any);
}

// The largest match: a sticky header repeats the title, smaller, on its own background.
const ink = (text: string | RegExp) => screen.getAllByText(text).map((t) => StyleSheet.flatten(t.props.style))
  .sort((a, b) => b.fontSize - a.fontSize)[0].color;
const PAGES = [
  { name: 'episode', Page: EpisodePage, id: '11', title: 'Ep 1', small: /Episode 1 of 2/, lime: /^Severance/ },
  { name: 'movie', Page: MoviePage, id: '21', title: 'Dune', small: '8.1', lime: 'Add to Watchlist' },
  { name: 'show', Page: ShowPage, id: '31', title: 'Dark', small: '8.7', lime: 'Add to Watchlist' },
];

describe.each(PAGES)('$name page', ({ Page, id, title, small, lime }) => {
  const open = async (theme: 'dark' | 'light', withArt: boolean) => {
    mockName = theme; mockId = id; serve(withArt);
    await render(<Page />);
    await screen.findAllByText(small);
  };
  const colors = () => [ink(title), ink(small), ink(lime)];
  const of = (c: typeof darkTheme.colors) => [c.textPrimary, c.textSecondary, c.accentInk];

  it('light theme over artwork: white words on the shade', async () => {
    await open('light', true);
    expect(colors()).toEqual(of(darkTheme.colors));
    expect(screen.getByTestId('title-shade', { includeHiddenElements: true })).toBeTruthy();
  });
  it('light theme without artwork: dark words, no shade', async () => {
    await open('light', false);
    expect(colors()).toEqual(of(lightTheme.colors));
    expect(screen.queryByTestId('title-shade', { includeHiddenElements: true })).toBeNull();
  });
  it('dark theme: as before, no shade', async () => {
    await open('dark', true);
    expect(colors()).toEqual(of(darkTheme.colors));
    expect(screen.queryByTestId('title-shade', { includeHiddenElements: true })).toBeNull();
  });
});

it('the episode strip, which lies on the shade, takes the same colours', async () => {
  mockName = 'light'; mockId = '11'; serve(true);
  await render(<EpisodePage />);
  await screen.findByRole('button', { name: 'Episode 1' });
  expect(ink('01')).toBe(darkTheme.colors.textPrimary);
  expect(ink('02')).toBe(darkTheme.colors.accentInk);
});

it('the shade is one gradient, so no line can show where pieces meet', async () => {
  mockName = 'light'; mockId = '21'; serve(true);
  await render(<MoviePage />);
  await screen.findAllByText('8.1');
  const shade = screen.getByTestId('title-shade', { includeHiddenElements: true });
  expect(shade.children).toHaveLength(0);
  await act(async () => { fireEvent(shade, 'layout', { nativeEvent: { layout: { height: 500 } } }); });
  const stops = screen.getByTestId('title-shade', { includeHiddenElements: true }).props.locations;
  // Dark from 106 px below its top to 150 px above its end, whatever its height.
  expect(stops).toEqual(expect.arrayContaining([106 / 500, 350 / 500]));
  expect([...stops].sort((a, b) => a - b)).toEqual([...stops]);
});

it('every colour on the shade reaches 4.5:1 over white and over black artwork', () => {
  const { SHADE } = require('../components/TitleShade');
  const parse = (v: string) => (v[0] === '#' ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(1) : v.match(/[\d.]+/g)!.map(Number));
  const hex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const c = darkTheme.colors;
  for (const art of [255, 0]) {
    const ground = [0, 0, 0].map(() => art * (1 - SHADE));
    for (const word of [c.textPrimary, c.textSecondary, c.textTertiary, c.accentInk]) {
      const [r, g, b, a] = parse(word);
      expect(contrastRatio(hex([r, g, b].map((v, i) => v * a + ground[i] * (1 - a))), hex(ground))).toBeGreaterThanOrEqual(4.5);
    }
  }
});
