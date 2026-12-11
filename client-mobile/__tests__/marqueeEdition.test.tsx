import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockReduce = false;
let mockFocused = true;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  const spies: Record<string, unknown> = { withRepeat: jest.fn(actual.withRepeat), cancelAnimation: jest.fn(actual.cancelAnimation) };
  return new Proxy(actual, { get: (t, k: string) => (k in spies ? spies[k] : t[k]) });
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('../lib/useEditionFont', () => ({ useEditionFont: () => true }));

import * as Reanimated from 'react-native-reanimated';
import MarqueeEdition from '../components/endCredits/marquee/MarqueeEdition';
import { bulbPositions } from '../components/endCredits/marquee/bulbs';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import type { YearReview } from '../store/watchStore';

beforeEach(() => {
  mockReduce = false;
  mockFocused = true;
  (Reanimated.withRepeat as jest.Mock).mockClear();
  (Reanimated.cancelAnimation as jest.Mock).mockClear();
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => jest.restoreAllMocks());

const scrollers = (n: any): any[] => (n && typeof n === 'object' ? [...(n.type === 'RCTScrollView' ? [n] : []), ...(n.children ?? []).flatMap(scrollers)] : []);
const hidden = { includeHiddenElements: true };
const mount = async (review: YearReview, look: 0 | 1 | 2 = 0) => {
  await render(<MarqueeEdition review={review} year={2030} vol={1} look={look} tint="#3a6ea5" onClose={() => {}} onBreakdown={() => {}} />);
  await act(async () => {});
};
const goTo = async (i: number, n: number) => { await act(async () => { fireEvent.press(screen.getByLabelText(`Card ${i + 1} of ${n}`, hidden)); }); };

describe('bulbPositions', () => {
  const pts = bulbPositions(224, 210);
  it('runs clockwise with a bulb on each corner', () => {
    expect(pts[0]).toEqual({ x: 11, y: 11 });
    for (const c of [{ x: 213, y: 11 }, { x: 213, y: 199 }, { x: 11, y: 199 }]) {
      const hit = pts.find((p) => Math.abs(p.x - c.x) < 1e-6 && Math.abs(p.y - c.y) < 1e-6);
      expect(hit).toBeTruthy();
    }
    const at = (c: { x: number; y: number }) => pts.findIndex((p) => Math.abs(p.x - c.x) < 1e-6 && Math.abs(p.y - c.y) < 1e-6);
    expect(at({ x: 213, y: 11 })).toBeLessThan(at({ x: 213, y: 199 }));
    expect(at({ x: 213, y: 199 })).toBeLessThan(at({ x: 11, y: 199 }));
  });
  it('spaces bulbs evenly on each side (no gap off its side gap by more than 0.5)', () => {
    const top = 202 / 12, right = 188 / 11;
    const side = (i: number) => (i < 12 ? top : i < 23 ? right : i < 35 ? top : right);
    expect(pts).toHaveLength(46);
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      expect(Math.abs(Math.hypot(q.x - p.x, q.y - p.y) - side(i))).toBeLessThanOrEqual(0.5);
    });
  });
  it('keeps at least 2 bulbs per side on a tiny sign', () => { expect(bulbPositions(30, 30).length).toBe(8); });
});

describe('SAMPLE', () => {
  const cards = creditCards(SAMPLE_REVIEW, 0);
  it('opens on the NOW SHOWING sign', async () => {
    await mount(SAMPLE_REVIEW);
    expect(screen.getByText('NOW SHOWING')).toBeTruthy();
  });
  it('bulbs lay out from the sign onLayout, hidden from accessibility', async () => {
    await mount(SAMPLE_REVIEW);
    await act(async () => { fireEvent(screen.getByTestId('mq-sign'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 224, height: 210 } } }); });
    expect(screen.getAllByTestId('mq-bulb', hidden)).toHaveLength(46);
    const wrap = screen.getByTestId('mq-bulbs', hidden);
    expect(wrap.props.accessibilityElementsHidden).toBe(true);
    expect(wrap.props.importantForAccessibility).toBe('no-hide-descendants');
  });
  it('swipe direction: horizontal snapping ScrollView, no scroller nested in a card (failOffsetY n/a: native ScrollView pager)', async () => {
    await mount(SAMPLE_REVIEW);
    const sv = scrollers(screen.root)[0];
    expect(sv.props.horizontal).toBe(true);
    expect(sv.props.snapToInterval).toBeGreaterThan(0);
    for (let i = 0; i < cards.length; i++) {
      await goTo(i, cards.length);
      const card = screen.getByTestId(`mq-card-${cards[i]}`, hidden);
      expect(scrollers(card)).toHaveLength(0);
    }
  });
  it('dots are not a child of any card', async () => {
    await mount(SAMPLE_REVIEW);
    let n: any = screen.getByLabelText(`Card 1 of ${cards.length}`, hidden);
    while (n) { expect(String(n.props.testID ?? '')).not.toMatch(/^mq-card/); n = n.parent; }
  });
  it('ticket labels are at least 10 pt; letterboard rows are one line', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('topShows'), cards.length);
    const rows = screen.getAllByTestId('mq-lrow', hidden);
    expect(rows.length).toBeGreaterThan(1);
    rows.forEach((t) => expect(t.props.numberOfLines).toBe(1));
    await goTo(cards.length - 1, cards.length);
    const labels = screen.getAllByTestId('mq-ticket-label', hidden);
    expect(labels.length).toBeGreaterThan(0);
    labels.forEach((t) => expect(StyleSheet.flatten(t.props.style).fontSize).toBeGreaterThanOrEqual(10));
  });
  it.each([0, 1, 2] as const)('look %i renders every card', async (look) => {
    await mount(SAMPLE_REVIEW, look);
    for (let i = 0; i < cards.length; i++) await goTo(i, cards.length);
    expect(screen.getByText('Full breakdown', hidden)).toBeTruthy();
    expect(screen.getByText('Share', hidden)).toBeTruthy();
  });
  it('Reduce Motion renders without tilt wrapper errors', async () => {
    mockReduce = true;
    await mount(SAMPLE_REVIEW);
    expect(screen.getByText('NOW SHOWING')).toBeTruthy();
  });
});

describe('WORST_CASE', () => {
  const cards = creditCards(WORST_CASE_REVIEW, 0);
  it('renders every card with no undefined/NaN/null', async () => {
    await mount(WORST_CASE_REVIEW);
    for (let i = 0; i < cards.length; i++) {
      await goTo(i, cards.length);
      expect(screen.queryByText(/undefined|NaN|null/, hidden)).toBeNull();
    }
  });
});

describe('small screen (375 x 667)', () => {
  it('finale buttons anchor to the bottom', async () => {
    await mount(SAMPLE_REVIEW);
    const n = creditCards(SAMPLE_REVIEW, 0).length;
    await goTo(n - 1, n);
    let node: any = screen.getByText('Share', hidden).parent;
    while (node && StyleSheet.flatten(node.props.style)?.position !== 'absolute') node = node.parent;
    const st = StyleSheet.flatten(node.props.style);
    expect(st.bottom).toBeGreaterThan(0);
    expect(st.top).toBeUndefined();
  });
});

const layoutSign = async () => { await act(async () => { fireEvent(screen.getByTestId('mq-sign'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 224, height: 210 } } }); }); };

describe('bulb chase gating', () => {
  it('runs one shared repeating clock while the card is active', async () => {
    await mount(SAMPLE_REVIEW);
    await layoutSign();
    expect(Reanimated.withRepeat as jest.Mock).toHaveBeenCalledTimes(1);
  });
  it('never starts the clock when the screen is inactive', async () => {
    mockFocused = false;
    await mount(SAMPLE_REVIEW);
    await layoutSign();
    expect(Reanimated.withRepeat as jest.Mock).not.toHaveBeenCalled();
    expect(Reanimated.cancelAnimation as jest.Mock).toHaveBeenCalled();
  });
  it('Reduce Motion: no repeating clock, bulb groups steadily lit', async () => {
    mockReduce = true;
    await mount(SAMPLE_REVIEW);
    await layoutSign();
    expect(Reanimated.withRepeat as jest.Mock).not.toHaveBeenCalled();
    const groups = screen.getAllByTestId('mq-bulb-on', hidden);
    expect(groups).toHaveLength(3);
    groups.forEach((g) => expect(StyleSheet.flatten(g.props.style).opacity).toBe(1));
  });
});

describe('flap values are never truncated', () => {
  it('shows SEP and 1000 DAYS, not SEPTEMBE or 1000 DAY', async () => {
    const r = { ...SAMPLE_REVIEW, biggest_month: 'September', longest_streak: 1000 };
    const cards = creditCards(r, 0);
    await mount(r);
    await goTo(cards.indexOf('rhythm'), cards.length);
    const labels = screen.getAllByTestId('mq-flap', hidden).map((f) => f.props.accessibilityLabel);
    expect(labels).toContain('SEP');
    expect(labels).toContain('1000 DAYS');
    expect(labels.some((l: string) => /SEPTEMBE|1000 DAY$/.test(l))).toBe(false);
  });
});
