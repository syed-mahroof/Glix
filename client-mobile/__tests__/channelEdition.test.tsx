import React from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { State } from 'react-native-gesture-handler';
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
jest.mock('expo-image', () => ({ Image: Object.assign(require('react-native').View, { prefetch: jest.fn(() => Promise.resolve(true)) }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('../lib/useEditionFont', () => ({ useEditionFont: () => true }));

import ChannelEdition from '../components/endCredits/channel/ChannelEdition';
import { claimBurst } from '../components/endCredits/channel/channelUi';
import { BURST_MS, JITTER_PERIOD_MS } from '../components/endCredits/channel/channelLook';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards } from '../lib/endCredits';
import { overlayAlphaForWhite } from '../lib/endCreditsTint';
import type { YearReview } from '../store/watchStore';

beforeEach(() => {
  mockReduce = false;
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => jest.restoreAllMocks());

const TINT = '#3a6ea5';
const hidden = { includeHiddenElements: true };
const mount = async (review: YearReview, look: 0 | 1 | 2 = 0) => {
  await render(<ChannelEdition review={review} year={2031} vol={1} look={look} tint={TINT} onClose={() => {}} onBreakdown={() => {}} />);
  await act(async () => {});
};
const goTo = async (i: number, n: number) => { await act(async () => { fireEvent.press(screen.getByLabelText(`Card ${i + 1} of ${n}`, hidden)); }); };

describe('constants', () => {
  it('RGB-split jitter period is at least 700 ms; the burst is at most 250 ms', () => {
    expect(JITTER_PERIOD_MS).toBeGreaterThanOrEqual(700);
    expect(BURST_MS).toBeLessThanOrEqual(250);
  });
});

describe('SAMPLE', () => {
  const cards = creditCards(SAMPLE_REVIEW, 0);
  it('shows HOURS ON AIR', async () => {
    await mount(SAMPLE_REVIEW);
    expect(screen.getByText('HOURS ON AIR', hidden)).toBeTruthy();
  });
  it('vertical pager', async () => {
    await mount(SAMPLE_REVIEW);
    const find = (n: any): any => (n?.type === 'RCTScrollView' ? n : (n?.children ?? []).map(find).find(Boolean));
    expect(find(screen.root).props.horizontal).toBeFalsy();
  });
  it('guide copy comes from the data; hot row scrim alpha = overlayAlphaForWhite(tint); rows are one line', async () => {
    await mount(SAMPLE_REVIEW);
    await goTo(cards.indexOf('topShow'), cards.length);
    expect(screen.getByText('TONIGHT', hidden)).toBeTruthy();
    // SAMPLE's peak hour is 8 pm (index 20), so the header derives "PRIME TIME 8 PM" rather than the mockup's 11 PM.
    expect(screen.getByText('PRIME TIME 8 PM', hidden)).toBeTruthy();
    expect(screen.getByText('★ Night Shift', hidden)).toBeTruthy();
    expect(screen.getByText('86 eps · 61 h', hidden)).toBeTruthy();
    const scrim = screen.getByTestId('ch-hot-scrim', hidden);
    expect(StyleSheet.flatten(scrim.props.style).backgroundColor).toBe(`rgba(0,0,0,${overlayAlphaForWhite(TINT)})`);
    for (const id of ['ch-guide-title', 'ch-guide-sub']) {
      const xs = screen.getAllByTestId(id, hidden);
      expect(xs.length).toBeGreaterThan(1);
      xs.forEach((t) => expect(t.props.numberOfLines).toBe(1));
    }
  });
  it('burst overlay is decorative (hidden from accessibility) and absent under Reduce Motion', async () => {
    await mount(SAMPLE_REVIEW);
    const b = screen.getAllByTestId('ch-burst', hidden)[0];
    expect(b.props.accessibilityElementsHidden).toBe(true);
    expect(b.props.importantForAccessibility).toBe('no-hide-descendants');
    await act(async () => { screen.unmount(); });
    mockReduce = true;
    await mount(SAMPLE_REVIEW);
    expect(screen.queryAllByTestId('ch-burst', hidden)).toHaveLength(0);
    expect(screen.queryAllByTestId('ch-roll', hidden)).toHaveLength(0);
  });
  it.each([0, 1, 2] as const)('look %i renders every card', async (look) => {
    await mount(SAMPLE_REVIEW, look);
    for (let i = 0; i < cards.length; i++) await goTo(i, cards.length);
    expect(screen.getByText('Full breakdown', hidden)).toBeTruthy();
    expect(screen.getByText('Share', hidden)).toBeTruthy();
    if (look === 2) expect(screen.getAllByTestId('ch-ttx', hidden).length).toBeGreaterThan(0);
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

describe('fix round 1', () => {
  it('WORST_CASE (no hour data) never shows an invented 11 PM and the guide header is just TONIGHT', async () => {
    const cards = creditCards(WORST_CASE_REVIEW, 0);
    await mount(WORST_CASE_REVIEW);
    for (let i = 0; i < cards.length; i++) {
      await goTo(i, cards.length);
      expect(screen.queryByText(/11 PM/i, hidden)).toBeNull();
    }
  });
  it('burst lockout: two activations 100 ms apart start one burst; one 350 ms later starts another', () => {
    jest.useFakeTimers();
    jest.advanceTimersByTime(10000);
    expect(claimBurst()).toBe(true);
    jest.advanceTimersByTime(100);
    expect(claimBurst()).toBe(false);
    jest.advanceTimersByTime(250);
    expect(claimBurst()).toBe(true);
    jest.useRealTimers();
  });
  it('Teletext header and VHS stamp are decorative', async () => {
    await mount(SAMPLE_REVIEW, 2);
    const ttx = screen.getAllByTestId('ch-ttx', hidden)[0];
    expect(ttx.props.accessibilityElementsHidden).toBe(true);
    expect(ttx.props.importantForAccessibility).toBe('no-hide-descendants');
    await act(async () => { screen.unmount(); });
    await mount(SAMPLE_REVIEW, 1);
    const stamp = screen.getAllByText(/DEC 31 2026 11:59 PM/, hidden)[0];
    expect(stamp.props.accessibilityElementsHidden).toBe(true);
    expect(stamp.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('hold to look closer', () => {
  const orbit = { tmdb_id: 3001, title: 'Orbit', poster_path: '/orbit.jpg', episodes_watched: 0, media_type: 'movie' as const, minutes_watched: 161, watches: 1, rewatches: 0, first_watched: '2026-03-02', last_watched: '2026-03-02', rating: null };
  const brief = { ...orbit, tmdb_id: 3002, title: 'Brief', poster_path: null, minutes_watched: 95 };
  const FILMS: YearReview = { ...SAMPLE_REVIEW, top_movies: [orbit, brief], watched_movies: [orbit, brief] };
  // Rows are 60 apart (50 high), starting `base` down the window; the hold layer starts 20 down.
  const layout = (base = 0) => jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation(function (this: any, cb: any) {
    const id = this?.props?.testID as string | undefined;
    if (id?.startsWith('ch-row-')) cb(0, 20 + base + 60 * Number(id.slice(7)), 300, 50); else cb(0, 20, 400, 800);
  });
  const gesture = () => getByGestureTestId('hold') as any;
  const hold = async (row: number, base = 0) => {
    await act(async () => { gesture().handlers.onStart({ state: State.ACTIVE, x: 10, y: base + 60 * row + 25 }); });
    await act(async () => {});
  };
  const release = () => act(async () => { gesture().handlers.onFinalize({ state: State.END, x: 10, y: 0 }, true); });
  const open = async (review: YearReview, kind: 'topShow' | 'movies' | 'taste') => {
    mockReduce = true;
    layout();
    await mount(review);
    const cards = creditCards(review, 0);
    await goTo(cards.indexOf(kind), cards.length);
  };
  const info = () => screen.queryByTestId('ch-info', hidden);

  it('guide: holding the hot row shows the show, its hours, episodes and dates', async () => {
    await open(SAMPLE_REVIEW, 'topShow');
    expect(info()).toBeNull();
    await hold(2);
    expect(screen.getByText('NIGHT SHIFT', hidden)).toBeTruthy();
    expect(screen.getByText('61 hours · 86 episodes', hidden)).toBeTruthy();
    expect(screen.getByText('Mar 3 → Nov 28', hidden)).toBeTruthy();
    expect(screen.getByText('INFO', hidden)).toBeTruthy();
    for (const t of ['NIGHT SHIFT', '61 hours · 86 episodes']) expect(screen.getByText(t, hidden).props).toMatchObject({ adjustsFontSizeToFit: true, minimumFontScale: 0.75 });
    expect(StyleSheet.flatten(info()!.props.style).bottom).toBe(20);
    expect(info()!.props.accessibilityElementsHidden).toBe(true);
  });
  it('guide: Movie night shows its totals, the longest film and its poster; Off air shows nothing', async () => {
    await open(FILMS, 'topShow');
    await hold(3);
    expect(screen.getByText('24 films · 52 hours', hidden)).toBeTruthy();
    expect(screen.getByText('Longest: Orbit, 2 h 41 min', hidden)).toBeTruthy();
    expect(screen.getByTestId('hold-poster', hidden)).toBeTruthy();
    await release();
    await hold(4);
    expect(info()).toBeNull();
  });
  it('a film shows how long it is and when it was watched, with its poster', async () => {
    await open(FILMS, 'movies');
    await hold(0);
    expect(screen.getByText('2 h 41 min long', hidden)).toBeTruthy();
    expect(screen.getByText('Watched Mar 2', hidden)).toBeTruthy();
    expect(screen.getByTestId('hold-poster', hidden)).toBeTruthy();
  });
  it('a genre shows its share and plays, and no poster', async () => {
    await open(SAMPLE_REVIEW, 'taste');
    await hold(0);
    expect(screen.getByText('65% of your top genres', hidden)).toBeTruthy();
    expect(screen.getByText('40 plays', hidden)).toBeTruthy();
    expect(screen.queryByTestId('hold-poster', hidden)).toBeNull();
  });
  it('the banner goes up when the held row is low, and release clears it', async () => {
    await open(FILMS, 'topShow');
    layout(400);
    await hold(3, 400); // Movie night, 3 rows down: its bottom is under the bottom banner
    expect(StyleSheet.flatten(info()!.props.style)).toEqual(expect.objectContaining({ top: 58 }));
    await release();
    expect(info()).toBeNull();
  });
  it('the guide card speaks the longest film', async () => {
    await open(FILMS, 'topShow');
    expect(screen.getAllByLabelText(/Longest: Orbit, 2 h 41 min/, hidden).length).toBeGreaterThan(0);
  });
  it('worst case: a long Japanese title holds with no NaN or null', async () => {
    await open(WORST_CASE_REVIEW, 'topShow');
    await hold(0);
    expect(info()).toBeTruthy();
    expect(screen.queryByText(/undefined|NaN|null/, hidden)).toBeNull();
  });
});
