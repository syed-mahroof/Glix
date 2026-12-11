import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockReduce = false;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));

import AuroraEdition from '../components/endCredits/aurora/AuroraEdition';
import { PALS } from '../components/endCredits/aurora/auroraUi';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import { cardLabel } from '../lib/endCreditsA11y';
import { contrastRatio } from '../lib/endCreditsTint';
import type { YearReview } from '../store/watchStore';

beforeEach(() => {
  mockReduce = false;
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => { jest.restoreAllMocks(); });

let cur: { review: YearReview; theater?: any; at: number };
const mount = async (review: YearReview, look: 0 | 1 | 2 = 0, theater?: any) => {
  cur = { review, theater, at: 0 };
  await render(<AuroraEdition review={review} theater={theater} year={2032} vol={1} look={look} tint="#3a6ea5" onClose={() => {}} onBreakdown={() => {}} />);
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
const walk = (n: any): any[] => [n, ...n.children.filter((c: any) => typeof c !== 'string').flatMap(walk)];
const bg = (n: any) => StyleSheet.flatten(n.props?.style)?.backgroundColor;

/** rgba(r,g,b,a) laid over a #rrggbb background, as a #rrggbb. */
const over = (fill: string, base: string) => {
  const [r, g, b, a] = fill.match(/[\d.]+/g)!.map(Number);
  const bs = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
  return `#${[r, g, b].map((v, i) => Math.round(v * a + bs[i] * (1 - a)).toString(16).padStart(2, '0')).join('')}`;
};

describe('SAMPLE', () => {
  const cards = creditCards(SAMPLE_REVIEW, 0);
  it('intro renders the hero line', async () => {
    await mount(SAMPLE_REVIEW);
    expect(screen.getByText('Your year, in light.')).toBeTruthy();
  });
  it('glass cards are rgba(14,8,36,0.42) over a BlurView', async () => {
    await mount(SAMPLE_REVIEW);
    await next();
    const glass = screen.getAllByTestId('au-glass', hidden);
    expect(glass.length).toBeGreaterThan(0);
    for (const g of glass) {
      const kids = g.children.filter((c: any) => typeof c !== 'string') as any[];
      expect(kids[0].props.testID).toBe('au-blur'); // blur first, fill over it
      expect(bg(kids[1])).toBe('rgba(14,8,36,0.42)');
    }
  });
  it('finale title is lime and meets 4.5:1 on the glass over the darkest background', async () => {
    await mount(SAMPLE_REVIEW);
    await next(cards.length - 1);
    const title = screen.getByTestId('au-type', hidden);
    expect(StyleSheet.flatten(title.props.style).color).toBe('#E4FA1A');
    expect(contrastRatio('#E4FA1A', over('rgba(14,8,36,0.42)', '#04050a'))).toBeGreaterThanOrEqual(4.5);
    expect(screen.getByText('Full breakdown')).toBeTruthy();
    expect(screen.getByText('Share ↗')).toBeTruthy();
  });
  it('every look keeps its accent text at 4.5:1 on its own glass', () => {
    for (const p of Object.values(PALS)) expect(contrastRatio(p.accentText, over(p.glass, p.bg))).toBeGreaterThanOrEqual(4.5);
  });
  it('lights are hidden from accessibility', async () => {
    await mount(SAMPLE_REVIEW);
    let n: any = screen.getByTestId('au-light-0', hidden);
    while (n && n.props.accessibilityElementsHidden !== true) n = n.parent;
    expect(n.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(n.props.pointerEvents).toBe('none');
  });
  it('with Reduce Motion no card is translated (hero translate is 0)', async () => {
    mockReduce = true;
    await mount(SAMPLE_REVIEW);
    const ys = walk(walk(screen.root!).find((n) => n.props?.scrollEventThrottle)).flatMap((n) => [StyleSheet.flatten(n.props?.style)?.transform ?? []].flat()).map((t: any) => t?.translateY).filter((y) => y !== undefined);
    expect(ys.length).toBeGreaterThan(0);
    expect(ys.every((y) => y === 0 || Object.is(y, -0))).toBe(true);
  });
  it.each([0, 1, 2] as const)('look %i renders every card', async (look) => {
    await mount(SAMPLE_REVIEW, look);
    expect(screen.getByText('Your year, in light.')).toBeTruthy();
    for (let i = 0; i < cards.length - 1; i++) await next();
    expect(screen.getByText('Full breakdown')).toBeTruthy();
  });
});

describe('unmocked cards get one glass section', () => {
  it('headings', async () => {
    const r: YearReview = { ...SAMPLE_REVIEW, watched_movies: [{ ...SAMPLE_REVIEW.watched_shows![0], media_type: 'movie' }] };
    const theater: any = { stats: { visits: 3, films: 3, minutes: 360, favorite_weekday: 'Friday' } };
    await mount(r, 0, theater);
    const seen = new Set<string>();
    const n = creditCards(r, 3).length;
    for (let i = 0; i < n; i++) {
      for (const h of ['THE REST OF THE CAST', 'FILMS', 'BIG SCREEN', 'YOUR GENRE', 'YOUR RHYTHM', 'YOUR TYPE']) if (screen.queryByText(h, hidden)) seen.add(h);
      if (i < n - 1) await next();
    }
    expect(seen.size).toBe(6);
  });
});

describe('WORST_CASE', () => {
  const cards = creditCards(WORST_CASE_REVIEW, 0);
  it('renders every card, no undefined/NaN/null', async () => {
    await mount(WORST_CASE_REVIEW);
    for (let i = 0; i < cards.length; i++) {
      expect(screen.queryByText(/undefined|NaN|null/, hidden)).toBeNull();
      if (cards[i] === 'topShow') expect(screen.getAllByText(WORST_CASE_REVIEW.top_shows[0].title, hidden).every((t) => t.props.numberOfLines === 1)).toBe(true);
      if (i < cards.length - 1) await next();
    }
    expect(screen.getByText('Full breakdown')).toBeTruthy();
  });
});

describe('small screen (375 x 667)', () => {
  it('finale glass and buttons share one bottom-anchored column', async () => {
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).length - 1);
    let n: any = screen.getByText('Full breakdown').parent;
    while (n && StyleSheet.flatten(n.props.style)?.position !== 'absolute') n = n.parent;
    const st = StyleSheet.flatten(n.props.style);
    expect(st.bottom).toBeGreaterThan(0);
    expect(st.top).toBeUndefined();
    expect(walk(n).some((x) => x.props?.testID === 'au-type')).toBe(true);
  });
});
