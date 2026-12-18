import React from 'react';
import { AppState, StyleSheet } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockReduce = false;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }) }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  const spies: Record<string, unknown> = { withRepeat: jest.fn(actual.withRepeat) };
  return new Proxy(actual, { get: (t, k: string) => (k in spies ? spies[k] : t[k]) });
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));

import AuroraEdition from '../components/endCredits/aurora/AuroraEdition';
import { AuroraCard, holds } from '../components/endCredits/aurora/AuroraCards';
import { AuCtx, PALS } from '../components/endCredits/aurora/auroraUi';
import { HoldCtx } from '../components/endCredits/shells/hold';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import { cardLabel, spokenLabel } from '../lib/endCreditsA11y';
import { contrastRatio } from '../lib/endCreditsTint';
import type { YearReview } from '../store/watchStore';
import { View } from 'react-native';

// Walking all ten cards with their charts takes ~2 s alone; a busy parallel run can pass the 5 s default.
jest.setTimeout(15000);

beforeEach(() => {
  mockReduce = false;
  (Reanimated.withRepeat as jest.Mock).mockClear();
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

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
    await act(async () => { fireEvent(screen.getByLabelText(spokenLabel(kind, cur.review, cur.theater), { includeHiddenElements: true }), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } }); });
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
  // Darkest-background case; lights under the glass only raise contrast.
  it('every look keeps its accent, title, body, sub and kicker text at 4.5:1 on its own glass', () => {
    for (const p of Object.values(PALS)) {
      const base = over(p.glass, p.bg);
      expect(contrastRatio(p.accentText, base)).toBeGreaterThanOrEqual(4.5);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.ink.slice(i, i + 2), 16));
      // ink at the opacities the cards use: 1 (titles), 0.85 (rows), 0.75 (legend), 0.7 (sub, kicker), 0.65 (finale labels); all small text
      for (const a of [1, 0.85, 0.75, 0.7, 0.65]) expect(contrastRatio(over(`rgba(${r},${g},${b},${a})`, base), base)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('Prism: the #1 card sub text uses the dark ink, not white', async () => {
    await mount(SAMPLE_REVIEW, 2);
    await next(2);
    const sub = screen.getByText(/^Your #1\./, hidden);
    expect(StyleSheet.flatten(sub.props.style).color).toBe(PALS[2].ink);
  });
  it('light 0 is the personal tint', async () => {
    await mount(SAMPLE_REVIEW);
    const light = screen.getByTestId('au-light-0', hidden);
    // the radial gradient's stops arrive as ARGB ints; match the tint's rgb
    const hasTint = (el: any) => walk(el).some((n) => (n.props?.gradient ?? []).some((c: number) => c > 1 && (c & 0xffffff) === 0x3a6ea5));
    expect(hasTint(light)).toBe(true);
    expect(hasTint(screen.getByTestId('au-light-1', hidden))).toBe(false);
  });
  it('the glass title bar shows only after the hero', async () => {
    await mount(SAMPLE_REVIEW);
    expect(screen.queryByTestId('au-bar-on', hidden)).toBeNull();
    expect(screen.getByTestId('au-bar-off', hidden)).toBeTruthy();
    await next();
    expect(screen.getByTestId('au-bar-on', hidden)).toBeTruthy();
  });
  it('at most 4 BlurViews stay mounted while stepping through every card', async () => {
    await mount(SAMPLE_REVIEW);
    for (let i = 0; i < cards.length; i++) {
      expect(screen.getAllByTestId('au-blur', hidden).length).toBeLessThanOrEqual(4);
      if (i < cards.length - 1) await next();
    }
  });
  it('drift runs while the screen is active', async () => {
    await mount(SAMPLE_REVIEW);
    expect(Reanimated.withRepeat as jest.Mock).toHaveBeenCalled();
  });
  it('drift never starts under Reduce Motion', async () => {
    mockReduce = true;
    await mount(SAMPLE_REVIEW);
    expect(Reanimated.withRepeat as jest.Mock).not.toHaveBeenCalled();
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
      for (const h of ['YOUR TOP 5', 'FILMS', 'BIG SCREEN', 'YOUR TASTE', 'YOUR RHYTHM', 'YOUR TYPE']) if (screen.queryByText(h, hidden)) seen.add(h);
      if (i < n - 1) await next();
    }
    expect(seen.size).toBe(6);
  });
});

describe('cards draw the year in light', () => {
  it('time: 12 month bars with a label; no months keeps the split bar and no ribbon', async () => {
    await mount(SAMPLE_REVIEW);
    await next();
    expect(screen.getAllByTestId('au-bar', hidden)).toHaveLength(12);
    expect(screen.getByLabelText(/^Hours by month\./, hidden)).toBeTruthy();
    await screen.unmount();
    await mount({ ...SAMPLE_REVIEW, months: undefined });
    await next();
    expect(screen.queryAllByTestId('au-bar', hidden)).toHaveLength(0);
    expect(screen.getByText(/^Series/, hidden)).toBeTruthy();
  });
  it('rhythm: 24 hour bars', async () => {
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).indexOf('rhythm'));
    expect(screen.getAllByTestId('au-bar', hidden)).toHaveLength(24);
  });
  it('rhythm: one active day is singular', async () => {
    const r: YearReview = { ...SAMPLE_REVIEW, active_days: 1 };
    await mount(r);
    await next(creditCards(r, 0).indexOf('rhythm'));
    expect(screen.getByText('active day', hidden)).toBeTruthy();
  });
  it('short screen (667 pt): top 5 titles keep to one line so five rows fit', async () => {
    const long = 'The Extraordinarily Long Chronicles of a Very Long Title';
    const r: YearReview = { ...SAMPLE_REVIEW, top_shows: SAMPLE_REVIEW.top_shows.map((s) => ({ ...s, title: `${long} ${s.tmdb_id}` })) };
    await mount(r);
    await next(creditCards(r, 0).indexOf('topShows'));
    const titles = screen.getAllByText(new RegExp(`^${long}`), hidden);
    expect(titles.length).toBeGreaterThan(1);
    expect(titles.every((t) => t.props.numberOfLines === 1)).toBe(true);
  });
  it('taste: rings of the top genres', async () => {
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).indexOf('taste'));
    expect(screen.getByText('of your top genres', hidden)).toBeTruthy();
    expect(screen.getAllByText('Drama', hidden).length).toBeGreaterThan(0);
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
  it('finale picture ends above the bottom-anchored buttons', async () => {
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).length - 1);
    let n: any = screen.getByText('Full breakdown').parent;
    while (n && StyleSheet.flatten(n.props.style)?.position !== 'absolute') n = n.parent;
    const st = StyleSheet.flatten(n.props.style);
    expect(st.bottom).toBeGreaterThan(0);
    expect(st.top).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('share-stage', hidden).props.style).bottom as number).toBeGreaterThanOrEqual((st.bottom as number) + 48);
  });
});

describe('hold to look closer', () => {
  type P = { x: number; y: number } | null;
  /** One card, with a fake finger; items are laid out by testID in render order (bars side by side, rows and legend rows stacked). */
  const card = async (kind: any, r: YearReview, theater?: any, bars = 12) => {
    let p: P = null;
    const subs = new Set<() => void>(), seen: Record<string, number> = {};
    const source = { get: () => p, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
    jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation(function (this: any, cb: any) {
      const id = this?.props?.testID as string | undefined, n = id === 'au-bar' ? bars : 3;
      if (id === 'au-bar' || id === 'au-row' || id === 'au-leg') { const i = (seen[id] = (seen[id] ?? -1) + 1) % n; id === 'au-bar' ? cb(30 * i, 0, 20, 50) : cb(0, 40 * i, 200, 30); } else cb(0, 0, 400, 800);
    });
    await render(<HoldCtx.Provider value={source}><AuCtx.Provider value={{ active: true, reduce: true, look: 0, tint: '#3a6ea5', pal: PALS[0] }}>
      <AuroraCard kind={kind} r={r} theater={theater} onBreakdown={() => {}} onShare={() => {}} sharing={false} /></AuCtx.Provider></HoldCtx.Provider>);
    await act(async () => {});
    return (q: P) => act(async () => { p = q; subs.forEach((f) => f()); });
  };
  const lit = () => screen.getAllByTestId('au-bar-peak', hidden);

  it('time: holding June shows 28 and "hours in June"; releasing brings 412 back', async () => {
    const hold = await card('time', SAMPLE_REVIEW);
    expect(screen.getByText('412', hidden)).toBeTruthy();
    await hold({ x: 30 * 5 + 5, y: 10 });
    expect(screen.getByText('28', hidden)).toBeTruthy();
    expect(screen.getByText('hours in June', hidden)).toBeTruthy();
    expect(lit()).toHaveLength(1);
    await hold(null);
    expect(screen.getByText('412', hidden)).toBeTruthy();
    expect(screen.getByText(/^hours · /, hidden)).toBeTruthy();
  });
  it('time: one hour is singular', async () => {
    const r: YearReview = { ...SAMPLE_REVIEW, months: SAMPLE_REVIEW.months!.map((m) => (m.month === 6 ? { ...m, series_minutes: 60, movie_minutes: 0 } : m)) };
    const hold = await card('time', r);
    await hold({ x: 30 * 5 + 5, y: 10 });
    expect(screen.getByText('hour in June', hidden)).toBeTruthy();
  });
  it('topShows: a held row shows its episodes and only that row is lit', async () => {
    const hold = await card('topShows', SAMPLE_REVIEW);
    await hold({ x: 5, y: 45 });
    expect(screen.getByText('52 eps', hidden)).toBeTruthy();
    expect(screen.getAllByTestId('au-lightbar', hidden)).toHaveLength(3);
    await hold(null);
    expect(screen.getByText('34 h', hidden)).toBeTruthy();
  });
  it('movies: a held row shows its short dates', async () => {
    const f = { ...SAMPLE_REVIEW.watched_shows![0], media_type: 'movie' as const, first_watched: '2026-09-14', last_watched: '2026-09-14' };
    const r: YearReview = { ...SAMPLE_REVIEW, top_movies: undefined, watched_movies: [f] };
    const hold = await card('movies', r);
    await hold({ x: 5, y: 5 });
    expect(screen.getByText('Sep 14', hidden)).toBeTruthy();
  });
  it('bigScreen: holding July shows "4 trips in July", May shows "0 trips in May"', async () => {
    const by = [0, 1, 2, 3, 0, 5, 4, 0, 0, 0, 0, 0];
    const th: any = { stats: { visits: 15, films: 9, minutes: 900, favorite_weekday: 'Friday', by_month: by } };
    const hold = await card('bigScreen', SAMPLE_REVIEW, th);
    expect(screen.getByText('15 trips', hidden)).toBeTruthy();
    await hold({ x: 30 * 6 + 5, y: 10 });
    expect(screen.getByText('4 trips in July', hidden)).toBeTruthy();
    await hold({ x: 30 * 4 + 5, y: 10 });
    expect(screen.getByText('0 trips in May', hidden)).toBeTruthy();
    await hold(null);
    expect(screen.getByText('15 trips', hidden)).toBeTruthy();
  });
  it('taste: a held ring shows its genre, share and plays', async () => {
    const r: YearReview = { ...SAMPLE_REVIEW, top_genres: [{ genre: 'Drama', count: 38 }, { genre: 'Crime', count: 22 }] };
    const hold = await card('taste', r);
    expect(screen.getByText('Mostly Drama', hidden)).toBeTruthy();
    await hold({ x: 5, y: 45 });
    expect(screen.queryByText('Mostly Drama', hidden)).toBeNull();
    expect(screen.getByText('37% of your top genres · 22 plays', hidden)).toBeTruthy();
    await hold(null);
    expect(screen.getByText('of your top genres', hidden)).toBeTruthy();
  });
  it('rhythm: holding the 9 pm bar shows "9 pm · 48 plays"', async () => {
    const hold = await card('rhythm', SAMPLE_REVIEW, undefined, 24);
    await hold({ x: 30 * 21 + 5, y: 10 });
    expect(screen.getByText('9 pm · 48 plays', hidden)).toBeTruthy();
    expect(lit()).toHaveLength(1);
    await hold(null);
    expect(screen.getByText('8 pm', hidden)).toBeTruthy();
  });
  it('holds: not intro, type, finale, nor a card drawing its fallback; spoken label adds the details', () => {
    const th: any = { stats: { visits: 3, films: 3, minutes: 360, by_month: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } };
    for (const k of ['intro', 'type', 'finale', 'topShow'] as const) expect(holds(k, SAMPLE_REVIEW, th)).toBe(false);
    for (const k of ['time', 'topShows', 'bigScreen', 'taste', 'rhythm'] as const) expect(holds(k, SAMPLE_REVIEW, th)).toBe(true);
    expect(holds('movies', SAMPLE_REVIEW, th)).toBe(false);
    expect(holds('time', { ...SAMPLE_REVIEW, months: undefined }, th)).toBe(false);
    expect(holds('bigScreen', SAMPLE_REVIEW, undefined)).toBe(false);
    expect(holds('taste', { ...SAMPLE_REVIEW, top_genres: [] }, th)).toBe(false);
    expect(holds('rhythm', { ...SAMPLE_REVIEW, hour_counts: undefined }, th)).toBe(false);
    expect(holds('topShows', { ...SAMPLE_REVIEW, top_shows: [] }, th)).toBe(false);
    expect(spokenLabel('time', SAMPLE_REVIEW).length).toBeGreaterThan(cardLabel('time', SAMPLE_REVIEW).length);
  });
});
