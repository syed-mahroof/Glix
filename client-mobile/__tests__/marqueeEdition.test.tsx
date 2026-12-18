import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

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
jest.mock('expo-image', () => ({ Image: Object.assign(require('react-native').View, { prefetch: jest.fn(() => Promise.resolve(true)) }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('../lib/useEditionFont', () => ({ useEditionFont: () => true }));

import * as Reanimated from 'react-native-reanimated';
import MarqueeEdition from '../components/endCredits/marquee/MarqueeEdition';
import { bulbPositions } from '../components/endCredits/marquee/bulbs';
import { boardRows, isHoldable } from '../components/endCredits/marquee/MarqueeCards';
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

describe('hold to look closer', () => {
  const theater: any = { stats: { visits: 12, films: 9, minutes: 1200, by_month: [] } };
  const strs = (n: any): string[] => (typeof n === 'string' ? [n] : (n?.children ?? []).flatMap(strs));
  const flaps = () => screen.getAllByTestId('mq-flap', hidden).map((f) => ({ label: f.props.accessibilityLabel as string, shown: strs(f).join('') }));
  const shownOf = (label: string) => flaps().find((f) => f.label === label)?.shown;
  const layout = () => jest.spyOn(require('react-native').View.prototype, 'measureInWindow').mockImplementation(function (this: any, cb: any) {
    const id = this?.props?.testID as string | undefined;
    if (id?.startsWith('mq-item-')) cb(0, 100 * Number(id.slice(8)), 300, 50); else cb(0, 0, 400, 800);
  });
  const onCard = async (r: YearReview, kind: string) => {
    const cards = creditCards(r, 0);
    await mount(r);
    await goTo(cards.indexOf(kind as any), cards.length);
    return within(screen.getByTestId(`mq-card-${kind}`, hidden));
  };
  const g = () => getByGestureTestId('hold') as any;
  const at = (i: number) => ({ x: 10, y: 100 * i + 25 });
  const start = async (i: number) => { await act(async () => { g().handlers.onStart(at(i)); }); };
  const move = async (i: number) => { await act(async () => { g().handlers.onUpdate(at(i)); }); };
  const release = async () => { await act(async () => { g().handlers.onFinalize({}, true); }); };
  // Promises run on the fake clock here: the 0 lets the measured pick land, so its effect has set the flip's timer.
  const tick = async (ms: number) => { for (const t of [0, ms]) await act(async () => { jest.advanceTimersByTime(t); }); };
  const sized = async (card: ReturnType<typeof within>, body: number, bottom: number) => {
    await act(async () => {
      fireEvent(card.getByTestId('mq-body'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: body } } });
      fireEvent(card.getByTestId('mq-board'), 'layout', { nativeEvent: { layout: { x: 0, y: 150, width: 330, height: bottom - 150 } } });
    });
  };
  const withPosters: YearReview = { ...SAMPLE_REVIEW, top_shows: SAMPLE_REVIEW.top_shows.map((s, i) => ({ ...s, poster_path: `/p${i}.jpg` })) };

  it('HOURS shows 17 DAYS 4 H while held and 412 after (Reduce Motion: instant)', async () => {
    mockReduce = true;
    layout();
    await onCard(SAMPLE_REVIEW, 'time');
    expect(shownOf('412')).toBe('412');
    await start(0);
    expect(shownOf('412')).toBe('17 DAYS 4 H');
    await release();
    expect(shownOf('412')).toBe('412');
  });

  it('with motion it folds, swaps and opens; a quick release still ends on 412', async () => {
    layout();
    await onCard(SAMPLE_REVIEW, 'time');
    jest.useFakeTimers();
    try {
      await start(0);
      expect(shownOf('412')).toBe('412');
      await tick(130);
      expect(shownOf('412')).toBe('17 DAYS 4 H');
      await release();
      await tick(30); // retarget in the middle of the fold
      await start(0);
      await release();
      await tick(600);
      expect(shownOf('412')).toBe('412');
    } finally { jest.useRealTimers(); }
  });

  it('a title row swaps its line for the facts and lights the poster frame', async () => {
    mockReduce = true;
    layout();
    const card = await onCard(withPosters, 'topShows');
    await sized(card, 600, 300);
    await start(1);
    expect(screen.getByText('34 H · 52 EPISODES', hidden)).toBeTruthy();
    expect(card.getByTestId('mq-frame', hidden).props.pointerEvents).toBe('none');
    expect(card.getByTestId('hold-poster', hidden)).toBeTruthy();
    await release();
    expect(screen.queryByText('34 H · 52 EPISODES', hidden)).toBeNull();
    expect(card.queryByTestId('mq-frame', hidden)).toBeNull();
  });

  it('hides the card note while the frame shows', async () => {
    mockReduce = true;
    layout();
    const card = await onCard(withPosters, 'topShow');
    await sized(card, 600, 300);
    expect(StyleSheet.flatten(card.getByTestId('mq-note', hidden).props.style).opacity).toBeUndefined();
    await start(0);
    expect(screen.getByText('MAR 3 → NOV 28', hidden)).toBeTruthy();
    expect(StyleSheet.flatten(card.getByTestId('mq-note', hidden).props.style).opacity).toBe(0);
  });

  it('no poster path: facts, but no frame', async () => {
    mockReduce = true;
    layout();
    const card = await onCard(SAMPLE_REVIEW, 'topShows');
    await sized(card, 600, 300);
    await start(1);
    expect(screen.getByText('34 H · 52 EPISODES', hidden)).toBeTruthy();
    expect(card.queryByTestId('mq-frame', hidden)).toBeNull();
  });

  it('a short card (under 60 pt of poster) shows no frame', async () => {
    mockReduce = true;
    layout();
    const card = await onCard(withPosters, 'topShows');
    await sized(card, 420, 300); // 420 - 16 - 312 - 16 = 76 of room, 60 left for the poster is the least
    await start(1);
    expect(card.queryByTestId('mq-frame', hidden)).not.toBeNull();
    await release();
    await sized(card, 400, 300); // 56 of room
    await start(1);
    expect(card.queryByTestId('mq-frame', hidden)).toBeNull();
    expect(screen.getByText('34 H · 52 EPISODES', hidden)).toBeTruthy();
  });

  it('a genre shows its share and plays, and no frame', async () => {
    mockReduce = true;
    layout();
    const card = await onCard(withPosters, 'taste');
    await sized(card, 600, 300);
    await start(0);
    expect(screen.getByText('65% · 40 PLAYS', hidden)).toBeTruthy();
    expect(card.queryByTestId('mq-frame', hidden)).toBeNull();
  });

  it('a long held fact tightens its spacing so it fits a 360 pt phone; the resting title keeps its own', async () => {
    mockReduce = true;
    layout();
    const film = { tmdb_id: 900, title: 'Orbit', poster_path: null, media_type: 'movie' as const, rewatches: 1, rating: null, episodes_watched: 0, minutes_watched: 338, watches: 2, first_watched: '2026-03-13', last_watched: '2026-11-28' };
    const spacing = (t: string) => StyleSheet.flatten(screen.getByText(t, hidden).props.style).letterSpacing;
    await onCard({ ...SAMPLE_REVIEW, top_movies: [film], watched_movies: [film] }, 'movies');
    expect(spacing('1 ORBIT')).toBe(3);
    await start(0);
    expect(spacing('2 H 49 M × 2 · MAR 13 → NOV 28')).toBe(1);
  });

  it('a row with no second fact never changes', async () => {
    mockReduce = true;
    layout();
    await onCard(SAMPLE_REVIEW, 'topShow');
    const before = screen.getAllByTestId('mq-lrow', hidden).map((t) => strs(t).join(''));
    await start(1);
    expect(screen.getAllByTestId('mq-lrow', hidden).map((t) => strs(t).join(''))).toEqual(before);
  });

  it('sliding over every row and letting go restores every string', async () => {
    layout();
    await onCard(SAMPLE_REVIEW, 'time');
    jest.useFakeTimers();
    try {
      await start(0);
      for (const i of [1, 2, 3, 0, 3, 1]) { await move(i); await tick(40); }
      await release();
      await tick(800);
      flaps().forEach((f) => expect(f.shown).toBe(f.label));
    } finally { jest.useRealTimers(); }
  });

  it('every board second fact is at most 12 characters, and none sits on a missing or zero value', () => {
    for (const r of [SAMPLE_REVIEW, WORST_CASE_REVIEW, { ...SAMPLE_REVIEW, hours_watched: 5, longest_streak: 1, minutes_per_active_day: 45 }]) {
      for (const kind of ['time', 'bigScreen', 'rhythm'] as const) {
        (boardRows(kind, r, theater) ?? []).forEach(([, v, alt]) => {
          if (alt) { expect(alt.length).toBeLessThanOrEqual(12); expect(v).not.toMatch(/^(—|0)$/); }
        });
      }
    }
    expect(boardRows('time', SAMPLE_REVIEW)!.map((x) => x[2])).toEqual(['17 DAYS 4 H', '31 SHOWS', '52 HOURS', '52 PLAYS']);
    expect(boardRows('rhythm', SAMPLE_REVIEW)!.map((x) => x[2])).toEqual(['52 PLAYS', '58 HOURS', 'OF 214 DAYS', '1H 56M EACH']);
    expect(boardRows('bigScreen', SAMPLE_REVIEW, theater)![0][2]).toBe('9 FILMS');
    expect(boardRows('time', { ...SAMPLE_REVIEW, hours_watched: 24 })![0][2]).toBe('1 DAY');
    expect(boardRows('time', { ...SAMPLE_REVIEW, hours_watched: 5 })![0][2]).toBe('5 HOURS');
  });

  it('only cards with something to hold are holdable', () => {
    for (const k of ['intro', 'type', 'finale'] as const) expect(isHoldable(k, SAMPLE_REVIEW)).toBe(false);
    for (const k of ['time', 'topShow', 'topShows', 'taste', 'rhythm'] as const) expect(isHoldable(k, SAMPLE_REVIEW)).toBe(true);
    expect(isHoldable('taste', WORST_CASE_REVIEW)).toBe(false);
  });
});
