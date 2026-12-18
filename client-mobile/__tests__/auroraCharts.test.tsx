import React from 'react';
import { StyleSheet, View } from 'react-native';
import { act, render, screen, within } from '@testing-library/react-native';

let mockH = 667;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: mockH, scale: 2, fontScale: 1 }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));

import { CountUp, LightBar, Ribbon, Ranked, Rings, genreShares, monthHours, peakIndex, rankRows } from '../components/endCredits/aurora/auroraCharts';
import { AuCtx, PALS } from '../components/endCredits/aurora/auroraUi';
import { HoldCtx, type Pt } from '../components/endCredits/shells/hold';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';

const wrap = (el: React.ReactElement, reduce = false) => (
  <AuCtx.Provider value={{ active: true, reduce, look: 0, tint: '#3a6ea5', pal: PALS[0] }}>{el}</AuCtx.Provider>
);
const hidden = { includeHiddenElements: true };

describe('peakIndex', () => {
  it('first max wins; empty or all zero is -1', () => {
    expect(peakIndex([1, 5, 5, 2])).toBe(1);
    expect(peakIndex([0, 0])).toBe(-1);
    expect(peakIndex([])).toBe(-1);
  });
});

describe('Ribbon', () => {
  const values = [1, 0, 3, 9, 2, 2, 4, 1, 1, 1, 1, 1];
  it('draws one bar per value, one peak, one labelled element', async () => {
    await render(wrap(<Ribbon values={values} labels={'JFMAMJJASOND'.split('')} label="Hours by month. Apr was highest." />));
    expect(screen.getAllByTestId('au-bar', hidden)).toHaveLength(12);
    const peaks = screen.getAllByTestId('au-bar-peak', hidden);
    expect(peaks).toHaveLength(1);
    expect(within(screen.getAllByTestId('au-bar', hidden)[3]).getByTestId('au-bar-peak', hidden)).toBe(peaks[0]);
    expect(screen.getByLabelText('Hours by month. Apr was highest.')).toBeTruthy();
  });
});

describe('LightBar', () => {
  it('renders', async () => {
    await render(wrap(<LightBar share={0.5} peak />));
    expect(screen.getByTestId('au-lightbar', hidden)).toBeTruthy();
  });
});

describe('CountUp', () => {
  it('Reduce Motion shows the final value at once', async () => {
    await render(wrap(<CountUp value={1412} size={40} />, true));
    expect(screen.getByText('1,412', hidden)).toBeTruthy();
  });
  it('label is the final value before the count runs', async () => {
    await render(wrap(<CountUp value={1412} size={40} />, false));
    expect(screen.getByTestId('au-count', hidden).props.accessibilityLabel).toBe('1,412');
  });
});

describe('data helpers', () => {
  it('monthHours', () => {
    expect(monthHours({ ...SAMPLE_REVIEW, months: undefined })).toBeNull();
    const m = monthHours(SAMPLE_REVIEW)!;
    expect(m).toHaveLength(12);
    const total = SAMPLE_REVIEW.months!.reduce((a, x) => a + x.series_minutes + x.movie_minutes, 0) / 60;
    expect(m.reduce((a, b) => a + b, 0)).toBeCloseTo(total);
  });
  it('rankRows uses minutes when matched, episodes otherwise', () => {
    const base = { poster_path: null, media_type: 'tv' as const, watches: 1, rewatches: 0, first_watched: '', last_watched: '', rating: null };
    const pool = [{ ...base, tmdb_id: 1, title: 'A', episodes_watched: 5, minutes_watched: 9660 }];
    const rows = rankRows([{ tmdb_id: 1, title: 'A', poster_path: null, episodes_watched: 5 }, { tmdb_id: 2, title: 'B', poster_path: null, episodes_watched: 12 }], pool, 5);
    expect(rows[0].text).toBe('161 h');
    expect(rows[1].text).toBe('12 ep');
  });
  it('genreShares', () => {
    expect(genreShares([{ genre: 'Drama', count: 1 }])).toEqual([{ genre: 'Drama', pct: 100 }]);
    expect(genreShares(Array.from({ length: 7 }, (_, i) => ({ genre: `G${i}`, count: 1 })))).toHaveLength(5);
  });
});

/** A fake held finger, and item rects laid out by testID in render order: `lay[id] = (i) => [x, y, w, h]`. */
function holding(lay: Record<string, (i: number) => number[]>, count: Record<string, number>) {
  let p: Pt | null = null;
  const subs = new Set<() => void>(), seen: Record<string, number> = {};
  const source = { get: () => p, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
  jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation(function (this: any, cb: any) {
    const id = this?.props?.testID as string | undefined;
    if (id && lay[id]) { const i = (seen[id] = (seen[id] ?? -1) + 1) % count[id]; cb(...lay[id](i) as [number, number, number, number]); } else cb(0, 0, 400, 800);
  });
  const el = (c: React.ReactElement, reduce = false) => <HoldCtx.Provider value={source}>{wrap(c, reduce)}</HoldCtx.Provider>;
  const move = (q: Pt | null) => act(async () => { p = q; subs.forEach((f) => f()); });
  return { el, move };
}
afterEach(() => jest.restoreAllMocks());

describe('hold', () => {
  const values = [1, 0, 3, 9, 2, 2, 4, 1, 1, 1, 1, 1];
  const bars = { 'au-bar': (i: number) => [30 * i, 0, 20, 50] };
  it('Ribbon: the held bar takes the glow, the old peak goes dim, one lit at a time; reports the pick', async () => {
    const h = holding(bars, { 'au-bar': 12 }), onPick = jest.fn();
    await render(h.el(<Ribbon values={values} labels={[]} label="L" onPick={onPick} />));
    await h.move({ x: 30 * 6 + 5, y: 10 });
    const lit = screen.getAllByTestId('au-bar-peak', hidden);
    expect(lit).toHaveLength(1);
    expect(within(screen.getAllByTestId('au-bar', hidden)[6]).getByTestId('au-bar-peak', hidden)).toBe(lit[0]);
    expect(onPick).toHaveBeenLastCalledWith(6);
    await h.move({ x: 0, y: 10 });
    expect(within(screen.getAllByTestId('au-bar', hidden)[0]).getByTestId('au-bar-peak', hidden)).toBeTruthy();
    expect(screen.getAllByTestId('au-bar-peak', hidden)).toHaveLength(1);
    await h.move(null);
    expect(within(screen.getAllByTestId('au-bar', hidden)[3]).getByTestId('au-bar-peak', hidden)).toBeTruthy();
    expect(onPick).toHaveBeenLastCalledWith(-1);
  });
  it('Ranked: the held row says its held text and lights up, the others dim; a row with none keeps everything', async () => {
    const h = holding({ 'au-row': (i) => [0, 100 * i, 300, 50] }, { 'au-row': 3 });
    const rows = [{ id: 1, title: 'A', poster: null, value: 9, text: '61 h', held: '52 eps' }, { id: 2, title: 'B', poster: null, value: 5, text: '30 h', held: '1 ep' }, { id: 3, title: 'C', poster: null, value: 2, text: '9 h' }];
    await render(h.el(<Ranked rows={rows} />));
    await h.move({ x: 5, y: 110 });
    expect(screen.getByText('1 ep', hidden)).toBeTruthy();
    expect(screen.getByText('61 h', hidden)).toBeTruthy();
    const op = (t: string) => { let n: any = screen.getByText(t, hidden); while (n && StyleSheet.flatten(n.props.style)?.flexDirection !== 'row') n = n.parent; return StyleSheet.flatten(n.props.style).opacity; };
    expect(op('A')).toBe(0.3);
    expect(op('B')).toBe(1);
    await h.move({ x: 5, y: 210 });
    expect(screen.getByText('9 h', hidden)).toBeTruthy();
    expect(op('A')).toBe(1);
    await h.move(null);
    expect(op('A')).toBe(1);
    expect(screen.getByText('61 h', hidden)).toBeTruthy();
  });
  it('Rings: the held ring stays, the others fade; reports the pick', async () => {
    const h = holding({ 'au-leg': (i) => [0, 30 * i, 200, 20] }, { 'au-leg': 2 }), onPick = jest.fn();
    await render(h.el(<Rings shares={[{ genre: 'Drama', pct: 65 }, { genre: 'Sci-Fi', pct: 35 }]} label="L" onPick={onPick} />));
    await h.move({ x: 5, y: 35 });
    expect(onPick).toHaveBeenLastCalledWith(1);
    const legs = screen.getAllByTestId('au-leg', hidden).map((n) => StyleSheet.flatten(n.props.style).opacity);
    expect(legs).toEqual([0.3, 1]);
    await h.move(null);
    expect(screen.getAllByTestId('au-leg', hidden).map((n) => StyleSheet.flatten(n.props.style).opacity)).toEqual([1, 1]);
  });
  it('Reduce Motion: the highlight still moves', async () => {
    const h = holding(bars, { 'au-bar': 12 });
    await render(h.el(<Ribbon values={values} labels={[]} label="L" />, true));
    await h.move({ x: 35, y: 10 });
    expect(within(screen.getAllByTestId('au-bar', hidden)[1]).getByTestId('au-bar-peak', hidden)).toBeTruthy();
  });
  it('CountUp: held shows instead without touching the count', async () => {
    await render(wrap(<CountUp value={412} size={40} held={28} />, true));
    expect(screen.getByText('28', hidden)).toBeTruthy();
    expect(screen.getByTestId('au-count', hidden).props.accessibilityLabel).toBe('412');
  });
  it('rankRows: shows say episodes, films their dates; no date keeps the figure', () => {
    const base = { poster_path: null, media_type: 'movie' as const, watches: 1, rewatches: 0, rating: null, episodes_watched: 0 };
    const pool = [{ ...base, tmdb_id: 1, title: 'F', minutes_watched: 120, first_watched: '2026-09-14', last_watched: '2026-09-14' }, { ...base, tmdb_id: 2, title: 'G', minutes_watched: 60, first_watched: '', last_watched: '' }];
    const t = (id: number, n: number) => ({ tmdb_id: id, title: 'x', poster_path: null, episodes_watched: n });
    expect(rankRows([t(1, 1), t(9, 52)], [], 5).map((x) => x.held)).toEqual(['1 ep', '52 eps']);
    expect(rankRows([t(1, 0), t(2, 0), t(9, 0)], pool, 5, 'film').map((x) => x.held)).toEqual(['Sep 14', null, null]);
  });
});

describe('Ranked and Rings', () => {
  it('Ranked shows title and text (2 lines on a tall phone)', async () => {
    mockH = 844;
    await render(wrap(<Ranked rows={[{ id: 1, title: 'Night Shift', poster: null, value: 5, text: '61 h' }]} />));
    expect(screen.getByText('Night Shift', hidden).props.numberOfLines).toBe(2);
    expect(screen.getByText('61 h', hidden)).toBeTruthy();
    mockH = 667;
  });
  it('Rings legend', async () => {
    await render(wrap(<Rings shares={[{ genre: 'Drama', pct: 65 }, { genre: 'Sci-Fi', pct: 35 }]} label="Top genres" />));
    expect(screen.getByText('Drama', hidden)).toBeTruthy();
    expect(screen.getByText('65%', hidden)).toBeTruthy();
    expect(screen.getByLabelText('Top genres')).toBeTruthy();
  });
});
