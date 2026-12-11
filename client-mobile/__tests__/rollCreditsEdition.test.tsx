import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockReduce = false;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
const mockScrollTo = jest.fn();
jest.mock('react-native-reanimated', () => {
  const real = jest.requireActual('react-native-reanimated');
  return new Proxy(real, { get: (t, k) => (k === 'scrollTo' ? (...a: unknown[]) => mockScrollTo(...a) : t[k]) });
});
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('../lib/useEditionFont', () => ({ useEditionFont: () => true }));

import RollCreditsEdition from '../components/endCredits/rollcredits/RollCreditsEdition';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import { cardLabel } from '../lib/endCreditsA11y';
import type { YearReview } from '../store/watchStore';

beforeEach(() => {
  mockReduce = false;
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

let cur: { review: YearReview; theater?: any; at: number };
const mount = async (review: YearReview, look: 0 | 1 | 2 = 0, theater?: any) => {
  cur = { review, theater, at: 0 };
  await render(<RollCreditsEdition review={review} theater={theater} year={2029} vol={1} look={look} tint="#3a6ea5" onClose={() => {}} onBreakdown={() => {}} />);
  await act(async () => {});
};
/** ScrollShell has no tap zones: step with the focused card's Next accessibility action. */
const next = async (k = 1) => {
  for (let i = 0; i < k; i++) {
    const kind = creditCards(cur.review, cur.theater?.stats?.visits ?? 0)[cur.at++];
    await act(async () => { fireEvent(screen.getByLabelText(cardLabel(kind, cur.review, cur.theater), { includeHiddenElements: true }), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } }); });
  }
};
const hidden = { includeHiddenElements: true };
const fontSizes = (n: any): number[] => {
  const own = StyleSheet.flatten(n.props.style)?.fontSize;
  return [...(own ? [own] : []), ...n.children.filter((c: any) => typeof c !== 'string').flatMap(fontSizes)];
};

describe('SAMPLE', () => {
  const cards = creditCards(SAMPLE_REVIEW, 0);
  it('finale renders The End, billing text >= 10 pt, Share the poster on one line', async () => {
    await mount(SAMPLE_REVIEW);
    await next(cards.length - 1);
    expect(screen.getByText('The End')).toBeTruthy();
    expect(Math.min(...fontSizes(screen.getByTestId('rc-billing', hidden)))).toBeGreaterThanOrEqual(10);
    expect(StyleSheet.flatten(screen.getByTestId('rc-billing-2', hidden).props.style).fontSize).toBeGreaterThanOrEqual(10);
    expect(screen.getByText('Share the poster ↗').props.numberOfLines).toBe(1);
    expect(screen.getByText('Full breakdown')).toBeTruthy();
  });
  it('end-frame glow carries the tint', async () => {
    await mount(SAMPLE_REVIEW);
    await next(cards.length - 1);
    const glow = screen.getByTestId('rc-glow', hidden);
    expect(glow.children.some((c: any) => StyleSheet.flatten(c.props?.style)?.backgroundColor === '#3a6ea5')).toBe(true);
  });
  it('Noir rain layer is hidden from accessibility', async () => {
    await mount(SAMPLE_REVIEW, 1);
    const walk = (n: any): any[] => [n, ...n.children.filter((c: any) => typeof c !== 'string').flatMap(walk)];
    const rain = walk(screen.root!).filter((n) => n.props.pointerEvents === 'none' && n.props.accessibilityElementsHidden === true
      && StyleSheet.flatten(n.props.style)?.opacity === 0.6);
    expect(rain.length).toBeGreaterThan(0);
    expect(rain[0].props.importantForAccessibility).toBe('no-hide-descendants');
  });
  it.each([0, 1, 2] as const)('look %i renders every card', async (look) => {
    await mount(SAMPLE_REVIEW, look);
    expect(screen.getByText('GLIX PICTURES PRESENTS')).toBeTruthy();
    for (let i = 0; i < cards.length - 1; i++) await next();
    expect(screen.getByText('The End')).toBeTruthy();
  });
});

describe('unmocked cards get their credit section', () => {
  it('headings', async () => {
    const r: YearReview = { ...SAMPLE_REVIEW, watched_movies: [{ ...SAMPLE_REVIEW.watched_shows![0], media_type: 'movie' }] };
    const theater: any = { stats: { visits: 3, films: 3, minutes: 360, favorite_weekday: 'Friday' } };
    await mount(r, 0, theater);
    const seen = new Set<string>();
    for (let i = 0; i < creditCards(r, 3).length; i++) {
      for (const h of ['FEATURE PRESENTATIONS', 'SHOWINGS', 'GENRE', 'CALL TIME', 'CASTING']) if (screen.queryByText(h, hidden)) seen.add(h);
      if (i < creditCards(r, 3).length - 1) await next();
    }
    expect([...seen].sort()).toEqual(['CALL TIME', 'CASTING', 'FEATURE PRESENTATIONS', 'GENRE', 'SHOWINGS']);
  });
});

describe('WORST_CASE', () => {
  const cards = creditCards(WORST_CASE_REVIEW, 0);
  it('renders every card, single-line titles, no undefined/NaN/null', async () => {
    await mount(WORST_CASE_REVIEW);
    for (let i = 0; i < cards.length; i++) {
      expect(screen.queryByText(/undefined|NaN|null/, hidden)).toBeNull();
      if (cards[i] === 'topShow') expect(screen.getAllByText(WORST_CASE_REVIEW.top_shows[0].title, hidden).every((t) => t.props.numberOfLines === 1)).toBe(true);
      if (i < cards.length - 1) await next();
    }
    expect(screen.getByText('The End')).toBeTruthy();
  });
});

describe('small screen (375 x 667)', () => {
  it('finale billing and buttons share one bottom-anchored column', async () => {
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).length - 1);
    let n: any = screen.getByText('Share the poster ↗').parent;
    while (n && StyleSheet.flatten(n.props.style)?.position !== 'absolute') n = n.parent;
    const st = StyleSheet.flatten(n.props.style);
    expect(st.bottom).toBeGreaterThan(0);
    expect(st.top).toBeUndefined();
    const col: any = n;
    const holds = (node: any, id: string): boolean => node.props?.testID === id || node.children?.some((c: any) => typeof c !== 'string' && holds(c, id));
    expect(holds(col, 'rc-billing')).toBe(true);
  });
});

describe('auto-roll', () => {
  const offsets = async () => {
    jest.useFakeTimers();
    await mount(SAMPLE_REVIEW);
    mockScrollTo.mockClear();
    await act(async () => { jest.advanceTimersByTime(5000); });
    return mockScrollTo.mock.calls.map((c: any) => c[2]);
  };
  it('rolls on its own', async () => { expect((await offsets()).length).toBeGreaterThan(0); });
  it('stays at offset 0 with Reduce Motion', async () => { mockReduce = true; expect(await offsets()).toEqual([]); });
});
