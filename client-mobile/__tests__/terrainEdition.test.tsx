import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
let mockReduce = false;
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null, Share2: () => null, Pause: () => null, Play: () => null }));
jest.mock('expo-image', () => ({ Image: Object.assign(require('react-native').View, { prefetch: jest.fn(() => Promise.resolve(true)) }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('../components/endCredits/terrain/TerrainCanvas', () => ({ TerrainCanvas: (p: any) => { mockCanvas = p; return null; } }));
let mockCanvas: any;

import TerrainEdition from '../components/endCredits/terrain/TerrainEdition';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import { hourX, monthX, PEAK_XY } from '../lib/terrain/fields';
import type { YearReview } from '../store/watchStore';

beforeEach(() => {
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => jest.restoreAllMocks());

const mount = async (review: YearReview, look: 0 | 1 | 2 = 0) => {
  await render(<TerrainEdition review={review} year={2027} vol={1} look={look} tint="#3a6ea5" onClose={() => {}} onBreakdown={() => {}} />);
  await act(async () => {});
};
const goTo = async (i: number, n: number) => { await act(async () => { fireEvent.press(screen.getByLabelText(`Card ${i + 1} of ${n}`)); }); };

describe('SAMPLE', () => {
  const cards = creditCards(SAMPLE_REVIEW, 0);
  it('time card shows month hours, key, tiles and the pin', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('time'), cards.length);
    expect(screen.getAllByText('October').length).toBeGreaterThan(0);
    expect(screen.getAllByText('58 h').length).toBeGreaterThan(0);
    expect(screen.getByText('Taller = more hours that month')).toBeTruthy();
    expect(screen.getByText('a typical month')).toBeTruthy();
  });
  it('topShows card pins the title and its hours apart, so a long title never hides the hours', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('topShows'), cards.length);
    expect(screen.getByText('Night Shift')).toBeTruthy();
    expect(screen.getByText('61 h')).toBeTruthy();
    expect(screen.getByText('Bigger mountain = more hours')).toBeTruthy();
  });
  it.each([1, 2] as const)('look %i renders every card', async (look) => {
    await mount(SAMPLE_REVIEW, look);
    for (let i = 0; i < cards.length; i++) await goTo(i, cards.length);
  });
});

describe('WORST_CASE', () => {
  const cards = creditCards(WORST_CASE_REVIEW, 0);
  it('renders every card, no month labels, #1 title shrinks over at most 2 lines', async () => {
    await mount(WORST_CASE_REVIEW);
    for (let i = 0; i < cards.length; i++) await goTo(i, cards.length);
    await goTo(cards.indexOf('topShow'), cards.length);
    expect(screen.queryByText('Taller = more hours that month')).toBeNull();
    const title = screen.getByText(WORST_CASE_REVIEW.top_shows[0].title);
    expect(title.props.numberOfLines).toBe(2);
    expect(title.props.adjustsFontSizeToFit).toBe(true);
  });
});

describe('small screen (375 x 667)', () => {
  // The first absolutely positioned ancestor of a key / legend is its anchor.
  const anchor = (text: string) => {
    let n: any = screen.getByText(text).parent;
    while (n && StyleSheet.flatten(n.props.style)?.position !== 'absolute') n = n.parent;
    return StyleSheet.flatten(n.props.style);
  };
  const cards = creditCards(SAMPLE_REVIEW, 0);
  it('time card: legend and tiles share one bottom column', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('time'), cards.length);
    const key = anchor('Taller = more hours that month'), tile = anchor('a typical month');
    expect(key.bottom).toBeGreaterThan(0);
    expect(key.top).toBeUndefined();
    expect(tile).toEqual(key);
  });
  it('topShows key anchors to the bottom', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('topShows'), cards.length);
    const key = anchor('Bigger mountain = more hours');
    expect(key.bottom).toBeGreaterThan(0);
    expect(key.top === undefined || key.top <= 667).toBe(true);
  });
});

describe('hold to look closer', () => {
  const W = 375, k = Math.min(1, 667 / W / 2.16);
  const cards = creditCards(SAMPLE_REVIEW, 0), N = cards.length;
  const hold = () => (getByGestureTestId('hold') as any).handlers;
  const press = async (fn: 'onStart' | 'onUpdate', x: number, y = 300) => { await act(async () => { hold()[fn]({ x, y }); }); };
  const release = () => act(async () => { hold().onFinalize({}, true); });
  const flag = () => screen.queryByTestId('terrain-flag', { includeHiddenElements: true });
  const flagHas = (t: string) => !!flag() && !!within(flag()!).queryByText(t, { includeHiddenElements: true });
  const withPoster = (): YearReview => ({ ...SAMPLE_REVIEW, watched_shows: SAMPLE_REVIEW.watched_shows!.map((s, i) => (i ? s : { ...s, poster_path: '/p.jpg' })) });
  const selected = (i: number) => screen.getByLabelText(`Card ${i + 1} of ${N}`).props.accessibilityState.selected;

  it('time: holding a month names it, and sliding changes it; release removes the flag', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('time'), N);
    await press('onStart', monthX(9) * W);
    expect(flagHas('October')).toBe(true);
    expect(flagHas('58 hours · 87 episodes')).toBe(true);
    await press('onUpdate', monthX(0) * W);
    expect(flagHas('January')).toBe(true);
    expect(flagHas('58 hours · 87 episodes')).toBe(false);
    expect(screen.queryByTestId('hold-poster', { includeHiddenElements: true })).toBeNull();
    await release();
    expect(flag()).toBeNull();
  });
  it('time: its spoken label has the month figures', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('time'), N);
    expect(screen.queryByLabelText(/October 58 hours/)).toBeTruthy();
  });
  it('topShows: hours, episodes, dates and a poster when there is one', async () => {
    await mount(withPoster());
    await goTo(cards.indexOf('topShows'), N);
    await press('onStart', PEAK_XY[0][0] * W, PEAK_XY[0][1] * k * W);
    expect(flagHas('Night Shift')).toBe(true);
    expect(flagHas('61 hours · 86 episodes')).toBe(true);
    expect(flagHas('Mar 3 → Nov 28')).toBe(true);
    expect(screen.queryByTestId('hold-poster', { includeHiddenElements: true })).toBeTruthy();
    await release();
    expect(flag()).toBeNull();
  });
  it('rhythm: the hour and its plays, even when it is zero', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('rhythm'), N);
    expect(screen.getByText('12 am')).toBeTruthy();
    await press('onStart', hourX(21) * W);
    expect(flagHas('9 pm')).toBe(true);
    expect(flagHas('48 plays')).toBe(true);
    await press('onUpdate', hourX(4) * W, 600); // only left to right counts
    expect(flagHas('0 plays')).toBe(true);
  });
  it('a card with nothing to point at shows no flag, and the intro still pauses the timer', async () => {
    jest.useFakeTimers();
    await mount(SAMPLE_REVIEW);
    await press('onStart', 100);
    expect(flag()).toBeNull();
    await act(async () => { jest.advanceTimersByTime(6000); });
    expect(selected(0)).toBe(true);
    await release();
    await act(async () => { jest.advanceTimersByTime(5700); });
    expect(selected(1)).toBe(true);
    jest.useRealTimers();
  });
  it('Pause stops the auto-advance and Play continues with only the time left', async () => {
    jest.useFakeTimers();
    await mount(SAMPLE_REVIEW);
    await act(async () => { jest.advanceTimersByTime(3000); });
    await act(async () => { fireEvent.press(screen.getByLabelText('Pause')); });
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(selected(0)).toBe(true);
    await act(async () => { fireEvent.press(screen.getByLabelText('Play')); });
    await act(async () => { jest.advanceTimersByTime(2500); });
    expect(selected(0)).toBe(true);
    await act(async () => { jest.advanceTimersByTime(200); });
    expect(selected(1)).toBe(true);
    jest.useRealTimers();
  });
  it('no Pause on the last card', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(N - 1, N);
    expect(screen.queryByLabelText('Pause')).toBeNull();
  });
  it('worst case: every card renders while held, with no NaN or null in the words', async () => {
    const wc = creditCards(WORST_CASE_REVIEW, 0);
    await mount(WORST_CASE_REVIEW);
    for (let i = 0; i < wc.length; i++) {
      await goTo(i, wc.length);
      await press('onStart', 190, 300);
      await press('onUpdate', 60, 500);
      expect(screen.queryAllByText(/NaN|null|undefined/, { includeHiddenElements: true })).toHaveLength(0);
      await release();
    }
  });
});

describe('Night range words', () => {
  const at = async (review: YearReview, kind: 'movies' | 'rhythm' | 'taste' | 'time' | 'bigScreen' | 'topShow' | 'topShows', visits = 0) => {
    const cards = creditCards(review, visits);
    await render(<TerrainEdition review={review} theater={{ stats: { visits, films: 8 } } as any} year={2027} vol={1} look={0} tint="#3a6ea5" onClose={() => {}} onBreakdown={() => {}} />);
    await act(async () => {});
    await goTo(cards.indexOf(kind), cards.length);
  };
  const films = (n: number, watched = n): YearReview => ({
    ...SAMPLE_REVIEW, movies_watched: watched, unique_movies: n,
    watched_movies: Array.from({ length: n }, (_, i) => ({ ...SAMPLE_REVIEW.watched_shows![0], media_type: 'movie' as const, tmdb_id: 5000 + i, title: `Film ${i}` })),
  });
  it.each([
    [1, 3, '1 film, one peak.'], // two rewatches add no peak
    [5, 5, '5 films, one peak each.'],
    [6, 9, '6 films, one peak each.'],
    [24, 30, '24 films. Your top six.'],
  ])('%i films (%i plays): %s', async (n, plays, words) => {
    await at(films(n, plays), 'movies');
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByText(/bigger peak = more hours/)).toBeTruthy();
  });
  it('the other keys describe mountains', async () => {
    await at(SAMPLE_REVIEW, 'rhythm');
    expect(screen.getByText('24 hours, left to right · taller = more watches')).toBeTruthy();
    await goTo(creditCards(SAMPLE_REVIEW, 0).indexOf('taste'), creditCards(SAMPLE_REVIEW, 0).length);
    expect(screen.getByText('Wider plateau = bigger share of your watching')).toBeTruthy();
  });
  it('big screen: the eclipse holds the visits', async () => {
    await at(SAMPLE_REVIEW, 'bigScreen', 9);
    expect(screen.getByText('The eclipse = your cinema visits · 8 films')).toBeTruthy();
  });
  it('no hour data: no key and no hour labels for a chart that is not there', async () => {
    await at({ ...SAMPLE_REVIEW, hour_counts: [] }, 'rhythm');
    expect(screen.getByText('Your day, mapped.')).toBeTruthy();
    expect(screen.queryByText(/24 hours/)).toBeNull();
    expect(screen.queryByText('12 am')).toBeNull();
  });
  it('short phone: the summit poster ends above the words, even under a two-line title', async () => {
    await at({ ...SAMPLE_REVIEW, watched_shows: [{ ...SAMPLE_REVIEW.watched_shows![0], poster_path: '/p.jpg' }] }, 'topShow');
    const find = (n: any): any => (typeof n !== 'object' || !n ? null : n.props?.source?.uri?.endsWith('/p.jpg') ? { img: n } : (n.children ?? []).reduce((hit: any, c: any) => { if (hit) return hit; const f = find(c); return f && !f.box ? { ...f, box: n } : f; }, null));
    const { img, box } = find({ children: [screen.toJSON()].flat() });
    const { height } = StyleSheet.flatten(img.props.style) as any, { top } = StyleSheet.flatten(box.props.style) as any;
    expect(height).toBeGreaterThan(120);
    expect(top + height).toBeLessThanOrEqual(667 - 322);
  });
  it.each([[2, 'YOUR PEAKS'], [5, 'YOUR FIVE PEAKS']])('%i top shows: %s', async (n, words) => {
    const one = SAMPLE_REVIEW.watched_shows![0];
    await at({ ...SAMPLE_REVIEW, watched_shows: Array.from({ length: n }, (_, i) => ({ ...one, tmdb_id: 7000 + i, title: `Show ${i}` })) }, 'topShows');
    expect(screen.getByText(words)).toBeTruthy();
  });
  it('every month rounds to 0 hours: no chart, so no pin floats over a flat line', async () => {
    await at({ ...SAMPLE_REVIEW, months: SAMPLE_REVIEW.months!.map((m) => ({ ...m, series_minutes: 10, movie_minutes: 0 })) }, 'time');
    expect(screen.queryByText('Taller = more hours that month')).toBeNull();
  });
  it('Reduce Motion: the mountains stand still', async () => {
    await at(SAMPLE_REVIEW, 'time');
    expect(mockCanvas.still).toBe(false);
    await screen.unmount();
    mockReduce = true;
    try { await at(SAMPLE_REVIEW, 'time'); expect(mockCanvas.still).toBe(true); } finally { mockReduce = false; }
  });
  it('a January peak: its pin opens to the right, so it stays on screen', async () => {
    await at({ ...SAMPLE_REVIEW, months: SAMPLE_REVIEW.months!.map((m) => (m.month === 1 ? { ...m, series_minutes: 99 * 60 } : m)) }, 'time');
    const pin = screen.getAllByText('January').map((n: any) => { while (n && StyleSheet.flatten(n.props.style)?.position !== 'absolute') n = n.parent; return StyleSheet.flatten(n?.props.style); }).find((s) => s?.maxWidth);
    expect(pin!.right).toBeUndefined();
    expect(pin!.left).toBeGreaterThan(0);
  });
});

describe('finale touches', () => {
  it('the headline and summary card let a tap or swipe through to the gesture layer behind them', async () => {
    const cards = creditCards(SAMPLE_REVIEW, 0);
    await mount(SAMPLE_REVIEW);
    await goTo(cards.length - 1, cards.length);
    const passesThrough = (text: string) => {
      for (let n: any = screen.getByText(text); n; n = n.parent) if (n.props.pointerEvents === 'none') return true;
      return false;
    };
    expect(passesThrough("That's a wrap")).toBe(true);
    expect(passesThrough(`YOUR MAP · ${SAMPLE_REVIEW.year}`)).toBe(true);
    expect(passesThrough('Share')).toBe(false); // the buttons still work
  });
});
