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
import { cardLabel } from '../lib/endCreditsA11y';
import { watcherType } from '../lib/endCredits';
import { chartLabel } from '../components/endCredits/mixtape/MixtapeCards';
import type { TheaterYear } from '../store/listsStore';
import type { YearReview } from '../store/watchStore';

beforeEach(() => {
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(false));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
});
afterEach(() => { mockReduce = false; jest.restoreAllMocks(); });

const mount = async (review: YearReview, look: 0 | 1 | 2 = 0, theater?: TheaterYear) => {
  await render(<MixtapeEdition review={review} theater={theater} year={2028} vol={1} look={look} tint="#3a6ea5" onClose={() => {}} onBreakdown={() => {}} />);
  await act(async () => {});
};
const next = async (k = 1) => {
  for (let i = 0; i < k; i++) await act(async () => { fireEvent.press(screen.getAllByLabelText('Next card', { includeHiddenElements: true })[0]); });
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

describe('Side B cards', () => {
  const film = (i: number, minutes: number) => ({ tmdb_id: i, title: `Film ${i}`, poster_path: null, episodes_watched: 0, media_type: 'movie' as const, minutes_watched: minutes, watches: 1, rewatches: 0, first_watched: '2026-09-14', last_watched: '2026-09-14', rating: null });
  const withFilms: YearReview = { ...SAMPLE_REVIEW, watched_movies: [1, 2, 3, 4, 5, 6].map((i) => film(i, 161)) };
  const theater = (visits: number, by_month: number[]) => ({ stats: { visits, films: 2, by_month, favorite_weekday: 'Friday' } }) as unknown as TheaterYear;
  const goTo = async (r: YearReview, kind: string, th?: TheaterYear) => {
    await mount(r, 0, th);
    await next(creditCards(r, th?.stats.visits ?? 0).indexOf(kind as any));
  };

  it('movies: Side B tracklist of 5 and the small line', async () => {
    await goTo(withFilms, 'movies');
    expect(screen.getByText('Side B:')).toBeTruthy();
    expect(screen.getAllByTestId('mx-track', hidden)).toHaveLength(5);
    expect(screen.getByText('24 films · 52 hours of film')).toBeTruthy();
  });
  it('movies: label carries the numbers', async () => {
    await goTo(withFilms, 'movies');
    expect(screen.getByLabelText(/^Side B tracklist\. B1 Film 1, 2 h 41 min, watched Sep 14\./)).toBeTruthy();
  });
  it('taste: equaliser, shares of the listed genres', async () => {
    await goTo(SAMPLE_REVIEW, 'taste');
    expect(screen.getByText('Your taste,')).toBeTruthy();
    expect(screen.getAllByTestId('mx-seg-on', hidden)).toHaveLength(25); // Drama 65% -> 16, Sci-Fi 35% -> round(35/65*16) = 9
    expect(screen.getByLabelText(/^Genre levels\. Drama 65%, 40 plays\. Sci-Fi 35%, 22 plays/)).toBeTruthy();
  });
  it('taste: the chart note and label say plays, not titles', async () => {
    await goTo(SAMPLE_REVIEW, 'taste');
    expect(screen.getAllByLabelText(/Genre levels/, hidden).some((n) => /plays/.test(n.props.accessibilityLabel) && !/titles?\./.test(n.props.accessibilityLabel))).toBe(true);
    expect(chartLabel('taste', SAMPLE_REVIEW)).not.toMatch(/titles?/);
  });
  it('movies: a film watched twice shows one viewing, not the sum', async () => {
    const r: YearReview = { ...withFilms, watched_movies: [{ ...film(1, 322), watches: 2 }, ...withFilms.watched_movies!.slice(1)] };
    await goTo(r, 'movies');
    expect(screen.getByLabelText(/^Side B tracklist\. B1 Film 1, 2 h 41 min, /)).toBeTruthy();
  });
  it('taste: the card element carries the chart numbers for screen readers', async () => {
    await goTo(SAMPLE_REVIEW, 'taste');
    const card = cardLabel('taste', SAMPLE_REVIEW);
    const labels = screen.getAllByLabelText(/Genre levels/, hidden).map((n) => n.props.accessibilityLabel as string);
    expect(labels.some((l) => l.includes(card) && l.includes('Genre levels') && l.includes('Drama'))).toBe(true);
  });
  it('rhythm: 24 bars and the prime time', async () => {
    await goTo(SAMPLE_REVIEW, 'rhythm');
    expect(screen.getAllByTestId('mx-wave-bar', hidden)).toHaveLength(24);
    expect(screen.getAllByText('8 pm', hidden).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^Hours of the day\. Busiest 8 pm, 52 plays\. 12 am \d+ plays?, /)).toBeTruthy();
  });
  it('type: cassette with the title and blurb', async () => {
    await goTo(SAMPLE_REVIEW, 'type');
    const w = watcherType(SAMPLE_REVIEW);
    expect(screen.getByText('Your tape')).toBeTruthy();
    expect(screen.getByText(w.title)).toBeTruthy();
    expect(screen.getByText(w.blurb)).toBeTruthy();
  });
  it('bigScreen: 12 meter columns and a singular visit', async () => {
    await goTo(SAMPLE_REVIEW, 'bigScreen', theater(1, [0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 1]));
    expect(screen.getAllByText(/^[JFMASOND]$/, hidden)).toHaveLength(12);
    expect(screen.getByText(/^1 cinema visit · 2 films · Favourite night: Friday$/)).toBeTruthy();
    expect(screen.getByLabelText(/^Cinema trips by month\. Oct 3 trips\. Dec 1 trip/)).toBeTruthy();
  });
  it('bigScreen: falls back to the plain card when every month is zero', async () => {
    await goTo(SAMPLE_REVIEW, 'bigScreen', theater(2, new Array(12).fill(0)));
    expect(screen.getByText('Seats in')).toBeTruthy();
  });
  it('rhythm and taste fall back to Plain without data', async () => {
    const r = { ...SAMPLE_REVIEW, hour_counts: undefined, top_genres: [] } as YearReview;
    await mount(r);
    for (let i = 0; i < creditCards(r, 0).indexOf('rhythm'); i++) await next();
    expect(screen.getByText('active days.')).toBeTruthy();
    expect(screen.queryAllByTestId('mx-wave-bar', hidden)).toHaveLength(0);
  });
  it('Pause fires the selection haptic', async () => {
    await mount(SAMPLE_REVIEW);
    const sel = require('expo-haptics').selectionAsync as jest.Mock;
    sel.mockClear();
    await act(async () => { fireEvent.press(screen.getByLabelText('Pause')); });
    expect(sel).toHaveBeenCalled();
  });
  it('deck: Pause on the first card, gone on the finale', async () => {
    await mount(SAMPLE_REVIEW);
    expect(screen.getByLabelText('Pause')).toBeTruthy();
    await next(creditCards(SAMPLE_REVIEW, 0).length - 1);
    expect(screen.queryByLabelText('Pause')).toBeNull();
  });
});

describe('finale touches', () => {
  it('a tap outside the buttons falls through to the tap zones, so left still goes back', async () => {
    await mount(SAMPLE_REVIEW);
    await next(creditCards(SAMPLE_REVIEW, 0).length - 1);
    // Views that would catch a touch, honouring pointerEvents like native hit testing does.
    const catchers: any[] = [];
    const walk = (n: any) => {
      if (!n || typeof n === 'string') return;
      const pe = n.props.pointerEvents ?? StyleSheet.flatten(n.props.style)?.pointerEvents ?? 'auto';
      if (pe === 'none') return;
      if (pe !== 'box-none') { catchers.push(n); return; }
      (n.children ?? []).forEach(walk);
    };
    let card: any = screen.getByText("That's a wrap");
    while (card.parent && card.props.pointerEvents !== 'box-none') card = card.parent;
    while (card.parent?.props?.pointerEvents === 'box-none') card = card.parent;
    walk(card);
    expect(catchers.length).toBe(2); // the hidden 1 pt header label and the button row
    expect(catchers.some((c) => StyleSheet.flatten(c.props.style)?.flexDirection === 'row')).toBe(true);
  });
});
