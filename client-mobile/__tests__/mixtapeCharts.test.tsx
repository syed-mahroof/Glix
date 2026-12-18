import React from 'react';
import { StyleSheet, View } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

let mockH = 667;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 375, height: mockH, scale: 2, fontScale: 1 }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));

import { Bubble, Cassette, Meter, Tracks, Wave } from '../components/endCredits/mixtape/mixtapeCharts';
import { MxCtx, blockFor } from '../components/endCredits/mixtape/mixtapeUi';
import { nearest } from '../components/endCredits/shells/hold';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';

const wrap = (el: React.ReactElement) => (
  <MxCtx.Provider value={{ active: true, reduce: false, look: 0, font: undefined, block: blockFor(0, 'intro'), playing: true }}>{el}</MxCtx.Provider>
);
const hidden = { includeHiddenElements: true };

describe('nearest', () => {
  const rects = [{ x: 0, y: 0, w: 10, h: 10 }, { x: 100, y: 50, w: 10, h: 10 }, { x: 200, y: 0, w: 10, h: 10 }];
  it('picks the closest centre on the axis', () => {
    expect(nearest(rects, { x: 190, y: 0 }, 'x')).toBe(2);
    expect(nearest(rects, { x: 190, y: 0 }, 'y')).toBe(0);
    expect(nearest(rects, { x: 0, y: 49 }, 'y')).toBe(1);
  });
  it('empty list is -1', () => expect(nearest([], { x: 1, y: 1 }, 'x')).toBe(-1));
});

describe('Bubble', () => {
  const box = () => StyleSheet.flatten(screen.getByText('x', hidden).parent!.props.style);
  it('end pins right', async () => {
    await render(wrap(<Bubble text="x" edge="end" />));
    expect(box().right).toBe(0);
    expect(box().left).toBeUndefined();
  });
  it('start pins left', async () => {
    await render(wrap(<Bubble text="x" edge="start" />));
    expect(box().left).toBe(0);
    expect(box().right).toBeUndefined();
  });
});

describe('Meter', () => {
  it('lights round(v / max * 16) segments per column', async () => {
    const vals = [40, 22, 15, 13, 10];
    const lit = vals.reduce((a, v) => a + Math.round((v / 40) * 16), 0);
    await render(wrap(<Meter cols={vals.map((v, i) => ({ label: `C${i}`, value: v, note: `${v} h` }))} label="Genres: C0 40 h" unit="h" />));
    expect(screen.getAllByTestId('mx-seg-on', hidden)).toHaveLength(lit);
    expect(screen.getByLabelText('Genres: C0 40 h')).toBeTruthy();
  });
});

describe('Meter hold source', () => {
  it('shows the bubble for the nearest column and only changes when the column does', async () => {
    let p: { x: number; y: number } | null = null;
    const subs = new Set<() => void>();
    const hold = { get: () => p, subscribe: (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; } };
    const feed = (n: { x: number; y: number } | null) => act(async () => { p = n; subs.forEach((f) => f()); });
    let k = 0;
    const spy = jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation(function (cb: any) { cb((k++ % 3) * 100, 0, 50, 50); });
    const cols = ['A', 'B', 'C'].map((l, i) => ({ label: l, value: i + 1, note: `note ${l}` }));
    await render(<MxCtx.Provider value={{ active: true, reduce: false, look: 0, font: undefined, block: blockFor(0, 'intro'), hold, playing: true }}><Meter cols={cols} unit="" label="m" /></MxCtx.Provider>);
    expect(screen.queryByText(/^note /, hidden)).toBeNull();
    await feed({ x: 110, y: 0 });
    expect(screen.getByText('note B', hidden)).toBeTruthy();
    await feed({ x: 140, y: 5 });
    expect(screen.getByText('note B', hidden)).toBeTruthy();
    await feed({ x: 210, y: 0 });
    expect(screen.queryByText('note B', hidden)).toBeNull();
    expect(screen.getByText('note C', hidden)).toBeTruthy();
    await feed(null);
    expect(screen.queryByText(/^note /, hidden)).toBeNull();
    spy.mockRestore();
  });
});

describe('Wave', () => {
  const counts = SAMPLE_REVIEW.hour_counts!;
  const peak = counts.indexOf(Math.max(...counts));
  it('24 bars, one peak at the busiest hour', async () => {
    const label = `Plays by hour. Busiest: hour ${peak}, ${counts[peak]} plays.`;
    await render(wrap(<Wave values={counts} label={label} />));
    const bars = screen.getAllByTestId('mx-wave-bar', hidden);
    expect(bars).toHaveLength(24);
    expect(screen.getAllByTestId('mx-wave-peak', hidden)).toHaveLength(1);
    expect(screen.getByLabelText(label).props.accessibilityLabel).toContain(`${counts[peak]} plays`);
    expect(screen.getAllByText('12a', hidden)).toHaveLength(2);
  });
  it('no peak when all zero', async () => {
    await render(wrap(<Wave values={Array(24).fill(0)} label="Quiet" />));
    expect(screen.queryByTestId('mx-wave-peak', hidden)).toBeNull();
  });
});

describe('Tracks', () => {
  const rows = [{ title: 'Night Shift', poster: null, minutes: 161, date: 'Mar 3' }, { title: 'Short', poster: '/a.jpg', minutes: 0, date: null }];
  it('codes, h:mm length, empty at 0 minutes', async () => {
    await render(wrap(<Tracks rows={rows} label="Top tracks: Night Shift 2:41" />));
    expect(screen.getAllByTestId('mx-track', hidden)).toHaveLength(2);
    expect(screen.getByText('B1', hidden)).toBeTruthy();
    expect(screen.getByText('B2', hidden)).toBeTruthy();
    expect(screen.getByText('2:41', hidden)).toBeTruthy();
    expect(screen.getByLabelText('Top tracks: Night Shift 2:41')).toBeTruthy();
  });
  it('title is 1 line on a short phone', async () => {
    mockH = 667;
    await render(wrap(<Tracks rows={rows} label="t" />));
    expect(screen.getByText('Night Shift', hidden).props.numberOfLines).toBe(1);
  });
  it('title is 2 lines on a tall phone', async () => {
    mockH = 844;
    await render(wrap(<Tracks rows={rows} label="t" />));
    expect(screen.getByText('Night Shift', hidden).props.numberOfLines).toBe(2);
    mockH = 667;
  });
});

describe('Cassette', () => {
  it('shows title, blurb and the three facts', async () => {
    await render(wrap(<Cassette title="The Binger" blurb="You never stop." year={2026} facts={['one', 'two', 'three']} />));
    expect(screen.getByText('The Binger', hidden)).toBeTruthy();
    expect(screen.getByText('You never stop.', hidden)).toBeTruthy();
    expect(screen.getByText('GLIX · 2026 · SIDE A+B', hidden)).toBeTruthy();
    expect(screen.getByText('A1 · one', hidden)).toBeTruthy();
    expect(screen.getByText('A2 · two', hidden)).toBeTruthy();
    expect(screen.getByText('B1 · three', hidden)).toBeTruthy();
  });
});
