import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => false }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null, Share2: () => null, Pause: () => null, Play: () => null }));
jest.mock('expo-image', () => ({ Image: Object.assign(require('react-native').View, { prefetch: jest.fn(() => Promise.resolve(true)) }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('../components/endCredits/terrain/TerrainCanvas', () => ({ TerrainCanvas: () => null }));

import TerrainEdition from '../components/endCredits/terrain/TerrainEdition';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import { monthX, PEAK_XY, rhythmHourXY } from '../lib/terrain/fields';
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
    expect(screen.getByText('Bigger mountain = more hours · each ring ≈ 3 h')).toBeTruthy();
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
  it('topShows ring key anchors to the bottom', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('topShows'), cards.length);
    const key = anchor('Bigger mountain = more hours · each ring ≈ 3 h');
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
    const [x, y] = rhythmHourXY(21, k);
    await press('onStart', x * W, y * W);
    expect(flagHas('9 pm')).toBe(true);
    expect(flagHas('48 plays')).toBe(true);
    const [x4, y4] = rhythmHourXY(4, k);
    await press('onUpdate', x4 * W, y4 * W);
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
