import React from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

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
jest.mock('lucide-react-native', () => ({ X: () => null, Pause: () => null, Play: () => null }));
jest.mock('expo-image', () => ({ Image: Object.assign(require('react-native').View, { prefetch: jest.fn(() => Promise.resolve(true)) }) }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('../lib/useEditionFont', () => ({ useEditionFont: () => true }));

import RollCreditsEdition from '../components/endCredits/rollcredits/RollCreditsEdition';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import { spokenLabel as cardLabel } from '../lib/endCreditsA11y';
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

describe('hold to look closer', () => {
  const H = 667;
  const WITH_POSTER: YearReview = { ...SAMPLE_REVIEW, top_shows: SAMPLE_REVIEW.top_shows.map((s, i) => (i === 1 ? { ...s, poster_path: '/long.jpg' } : s)) };
  const THEATER = { stats: { visits: 3, films: 3, minutes: 360, favorite_weekday: 'Friday' } };
  /** Lines of every card sit at y = 200 + 100 n (40 high); the layer starts at 0. */
  const layout = () => jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation(function (this: any, cb: any) {
    const id = this?.props?.testID as string | undefined;
    if (id?.startsWith('rc-line-')) cb(0, 200 + 100 * Number(id.slice(8)), 300, 40); else cb(0, 0, 375, H);
  });
  /** Steps to card `c`, presses on it (the touch decides the card), then slides the finger to line `n`. */
  const hold = async (c: number, n: number) => {
    await next(c);
    const g = getByGestureTestId('hold') as any;
    await act(async () => { g.handlers.onStart({ x: 10, y: H * c + 50 }); });
    await act(async () => { g.handlers.onUpdate({ x: 10, y: 220 + 100 * n }); });
    return g;
  };
  const say = (t: string) => screen.queryByText(t, hidden);
  const frameStyle = () => {
    let n: any = screen.getByTestId('hold-poster', hidden);
    while (n && StyleSheet.flatten(n.props.style)?.position !== 'absolute') n = n.parent;
    return StyleSheet.flatten(n.props.style);
  };

  it('Running time says how long that is, end to end', async () => {
    layout();
    await mount(SAMPLE_REVIEW);
    await hold(1, 0);
    expect(say('17 days and 4 hours, end to end.')).toBeTruthy();
  });
  it('a show line says its hours, episodes and dates, with its poster', async () => {
    layout();
    await mount(WITH_POSTER);
    await hold(3, 0);
    expect(say('34 hours, 52 episodes. January 10 to September 2.')).toBeTruthy();
    expect(screen.getByTestId('hold-poster', hidden).props.source.uri).toBe('https://image.tmdb.org/t/p/w185/long.jpg');
    expect(frameStyle().bottom).toBeDefined();
  });
  it('a show without a poster has no frame', async () => {
    layout();
    await mount(SAMPLE_REVIEW);
    await hold(3, 0);
    expect(say('34 hours, 52 episodes. January 10 to September 2.')).toBeTruthy();
    expect(screen.queryByTestId('hold-poster', hidden)).toBeNull();
  });
  it('the frame moves under the chrome when the held line is low', async () => {
    layout();
    const r: YearReview = { ...WITH_POSTER, top_shows: [...WITH_POSTER.top_shows, { tmdb_id: 1004, title: 'Four', poster_path: '/four.jpg', episodes_watched: 9 }, { tmdb_id: 1005, title: 'Five', poster_path: '/five.jpg', episodes_watched: 8 }, { tmdb_id: 1006, title: 'Six', poster_path: '/six.jpg', episodes_watched: 7 }],
      watched_shows: [...(WITH_POSTER.watched_shows ?? []), ...[1004, 1005, 1006].map((id) => ({ ...WITH_POSTER.watched_shows![0], tmdb_id: id, title: `T${id}`, minutes_watched: 600, first_watched: '2026-04-01', last_watched: '2026-04-09' }))] };
    await mount(r);
    await hold(3, 3); // line 3 sits at y 500 to 540: below height - 212
    expect(frameStyle().top).toBe(62);
    expect(frameStyle().bottom).toBeUndefined();
  });
  it('a genre says plays and share, and has no poster', async () => {
    layout();
    await mount(SAMPLE_REVIEW);
    await hold(4, 0);
    expect(say('65% of your top genres. 40 plays.')).toBeTruthy();
    expect(screen.queryByTestId('hold-poster', hidden)).toBeNull();
  });
  it('a line without a fact says nothing; the next one does', async () => {
    layout();
    await mount(SAMPLE_REVIEW, 0, THEATER);
    const g = await hold(4, 1); // Films
    expect(say('About 2 h a trip.')).toBeNull();
    await act(async () => { g.handlers.onUpdate({ x: 10, y: 420 }); }); // In the dark
    expect(say('About 2 h a trip.')).toBeTruthy();
  });
  it('release clears it', async () => {
    layout();
    await mount(SAMPLE_REVIEW);
    const g = await hold(1, 0);
    expect(say('Across 31 shows.')).toBeNull();
    await act(async () => { g.handlers.onUpdate({ x: 10, y: 320 }); });
    expect(say('Across 31 shows.')).toBeTruthy();
    await act(async () => { g.handlers.onFinalize({ x: 10, y: 320 }, true); });
    await act(async () => { await new Promise((res) => setTimeout(res, 250)); });
    expect(say('Across 31 shows.')).toBeNull();
  });
  it('the worst case holds without NaN or null', async () => {
    layout();
    await mount(WORST_CASE_REVIEW);
    await hold(1, 0);
    expect(screen.queryByText(/undefined|NaN|null/, hidden)).toBeNull();
  });
});

describe('play / pause', () => {
  it('pauses and plays', async () => {
    await mount(SAMPLE_REVIEW);
    await act(async () => { fireEvent.press(screen.getByLabelText('Pause')); });
    expect(screen.getByLabelText('Play')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByLabelText('Play')); });
    expect(screen.getByLabelText('Pause')).toBeTruthy();
  });
  it('is hidden under Reduce Motion', async () => {
    mockReduce = true;
    await mount(SAMPLE_REVIEW);
    expect(screen.queryByLabelText('Pause')).toBeNull();
  });
  it('is hidden with a screen reader on', async () => {
    jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(true));
    await mount(SAMPLE_REVIEW);
    expect(screen.queryByLabelText('Pause')).toBeNull();
  });
  it('is hidden on the last card', async () => {
    await mount(SAMPLE_REVIEW);
    expect(screen.getByLabelText('Pause')).toBeTruthy();
    await next(creditCards(SAMPLE_REVIEW, 0).length - 1);
    expect(screen.queryByLabelText('Pause')).toBeNull();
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
