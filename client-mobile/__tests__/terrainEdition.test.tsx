import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => false }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null, Share2: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('../components/endCredits/terrain/TerrainCanvas', () => ({ TerrainCanvas: () => null }));

import TerrainEdition from '../components/endCredits/terrain/TerrainEdition';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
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
