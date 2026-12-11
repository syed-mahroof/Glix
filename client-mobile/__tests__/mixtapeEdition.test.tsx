import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
let mockReduce = false;
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('../lib/useEditionFont', () => ({ useEditionFont: () => true }));

import MixtapeEdition from '../components/endCredits/mixtape/MixtapeEdition';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import type { YearReview } from '../store/watchStore';

beforeEach(() => {
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => { mockReduce = false; jest.restoreAllMocks(); });

const mount = async (review: YearReview, look: 0 | 1 | 2 = 0) => {
  await render(<MixtapeEdition review={review} year={2028} vol={1} look={look} tint="#3a6ea5" onClose={() => {}} onBreakdown={() => {}} />);
  await act(async () => {});
};
const next = async (k = 1) => {
  for (let i = 0; i < k; i++) await act(async () => { fireEvent.press(screen.getByLabelText('Next card', { includeHiddenElements: true })); });
};
const hidden = { includeHiddenElements: true };

describe('SAMPLE', () => {
  const cards = creditCards(SAMPLE_REVIEW, 0);
  it('intro and time cards show the hours', async () => {
    await mount(SAMPLE_REVIEW);
    expect(screen.getByText(/412 hours · /)).toBeTruthy();
    await next();
    expect(screen.getAllByText('412').length).toBeGreaterThan(0);
  });
  it('#1 card: scrim sits between the kinetic rows and the title; rows are hidden from a11y', async () => {
    await mount(SAMPLE_REVIEW);
    await next(cards.indexOf('topShow'));
    const rows = screen.getByTestId('mx-rows', hidden);
    expect(rows.props.accessibilityElementsHidden).toBe(true);
    expect(rows.props.importantForAccessibility).toBe('no-hide-descendants');
    const card = screen.getByTestId('mx-card-topShow', hidden);
    const slotOf = (start: any) => { let n = start; while (n && n.parent !== card) n = n.parent; return n ? card.children.indexOf(n) : -1; };
    const slot = (id: string) => slotOf(screen.getByTestId(id, hidden));
    const title = Math.max(...screen.getAllByText('Night Shift', hidden).map(slotOf));
    expect(slot('mx-rows')).toBeGreaterThanOrEqual(0);
    expect(slot('mx-rows')).toBeLessThan(slot('mx-scrim'));
    expect(slot('mx-scrim')).toBeLessThan(title);
  });
  it.each([0, 1, 2] as const)('look %i renders every card', async (look) => {
    await mount(SAMPLE_REVIEW, look);
    for (let i = 0; i < cards.length; i++) await next();
    expect(screen.getByText('Full breakdown')).toBeTruthy();
    expect(screen.getByText('Share')).toBeTruthy();
  });
});

describe('Reduce Motion', () => {
  it('renders the #1 card content at once', async () => {
    mockReduce = true;
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).indexOf('topShow'));
    expect(screen.getByTestId('mx-scrim', hidden)).toBeTruthy();
    expect(screen.getAllByText('Night Shift', hidden).length).toBeGreaterThan(0);
  });
});

describe('WORST_CASE', () => {
  const cards = creditCards(WORST_CASE_REVIEW, 0);
  it('renders every card, a title of at most 2 fitted lines, no undefined/NaN/null', async () => {
    await mount(WORST_CASE_REVIEW);
    for (let i = 0; i < cards.length; i++) {
      if (cards[i] === 'topShow') expect(screen.getAllByText(WORST_CASE_REVIEW.top_shows[0].title, hidden).every((t) => t.props.numberOfLines <= 2)).toBe(true);
      expect(screen.queryByText(/undefined|NaN|null/, hidden)).toBeNull();
      await next();
    }
  });
});

describe('small screen (375 x 667)', () => {
  it('finale buttons anchor to the bottom', async () => {
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).length);
    let n: any = screen.getByText('Share').parent;
    while (n && StyleSheet.flatten(n.props.style)?.position !== 'absolute') n = n.parent;
    const st = StyleSheet.flatten(n.props.style);
    expect(st.bottom).toBeGreaterThan(0);
    expect(st.top).toBeUndefined();
  });
});
