import React from 'react';
import { AppState, Text, View } from 'react-native';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { State } from 'react-native-gesture-handler';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => false }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null, Pause: () => null, Play: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-image', () => ({ Image: Object.assign(require('react-native').View, { prefetch: jest.fn(() => Promise.resolve(true)) }) }));

import { PlayPause } from '../components/endCredits/EditionChrome';
import { HoldPoster, nearest, useHoldPick, usePosters } from '../components/endCredits/shells/hold';
import PagerShell from '../components/endCredits/shells/PagerShell';
import ScrollShell, { rollStep } from '../components/endCredits/shells/ScrollShell';
import type { CreditCard } from '../lib/endCredits';

const cards: CreditCard[] = ['time', 'topShows', 'finale'];
const { height: H } = require('react-native').Dimensions.get('window');

let srInitial = false;
beforeEach(() => {
  srInitial = false;
  const RN = require('react-native');
  jest.spyOn(RN.AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(srInitial));
  jest.spyOn(RN.AccessibilityInfo, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((() => ({ remove: () => {} })) as any);
  (AppState as any).currentState = 'active';
});
afterEach(() => jest.restoreAllMocks());

/** Three rows per card, 50 high: row n sits at y = 100 n. The layer itself starts 20 down the window. */
function Rows({ kind }: { kind: string }) {
  const { refs, picked } = useHoldPick(3, 'y');
  return <View>{refs.map((ref, i) => <View key={i} ref={ref} testID={`row-${i}`} />)}<Text>{`${kind} ${picked}`}</Text></View>;
}
const layout = () => jest.spyOn(View.prototype as any, 'measureInWindow').mockImplementation(function (this: any, cb: any) {
  const id = this?.props?.testID as string | undefined;
  if (id?.startsWith('row-')) cb(0, 20 + 100 * Number(id.slice(4)), 300, 50); else cb(0, 20, 400, 800);
});
const pan = (events: object[]) => act(async () => { fireGestureHandler(getByGestureTestId('hold') as any, events as any); });
const at = (y: number, state: State = State.ACTIVE) => ({ state, x: 10, y });
const open = async (el: React.ReactElement) => { await render(el); await act(async () => {}); };
const shown = (t: string) => screen.queryByText(t, { includeHiddenElements: true });
const holdable = (k: CreditCard) => k !== 'finale';
const base = { cards, labelFor: (k: CreditCard) => k, renderCard: (k: CreditCard) => <Rows kind={k} /> };

describe('nearest', () => {
  const rects = [{ x: 0, y: 0, w: 10, h: 10 }, { x: 100, y: 0, w: 10, h: 10 }, { x: 0, y: 90, w: 10, h: 10 }];
  it('picks along one axis, or by straight distance', () => {
    expect(nearest(rects, { x: 90, y: 90 }, 'x')).toBe(1);
    expect(nearest(rects, { x: 90, y: 90 }, 'y')).toBe(2);
    expect(nearest(rects, { x: 60, y: 8 }, 'xy')).toBe(1);
    expect(nearest([], { x: 0, y: 0 }, 'xy')).toBe(-1);
  });
});

describe('PagerShell hold', () => {
  it('has no hold layer unless the edition asks for one', async () => {
    await open(<PagerShell {...base} axis="y" />);
    expect(() => getByGestureTestId('hold')).toThrow();
  });
  it('picks rows relative to the layer, locks the pages while held, and clears on release', async () => {
    const spy = layout();
    await open(<PagerShell {...base} axis="y" holdable={holdable} />);
    const picked: string[] = [];
    const seen = () => { for (const i of [-1, 0, 1, 2]) if (shown(`time ${i}`)) picked.push(`${i}`); };
    const g = getByGestureTestId('hold') as any;
    await act(async () => { g.handlers.onStart(at(125)); });
    seen();
    expect(screen.getByTestId('pager').props.scrollEnabled).toBe(false);
    await act(async () => { g.handlers.onUpdate(at(230)); });
    seen();
    expect(shown('topShows -1')).toBeTruthy(); // the next card, already mounted, is not held
    await act(async () => { g.handlers.onFinalize(at(230), true); });
    seen();
    expect(picked).toEqual(['1', '2', '-1']);
    expect(screen.getByTestId('pager').props.scrollEnabled).toBe(true);
    spy.mockRestore();
  });
  it('a full gesture ends with nothing picked and the pages unlocked', async () => {
    layout();
    await open(<PagerShell {...base} axis="y" holdable={holdable} />);
    await pan([at(125, State.BEGAN), at(125), at(230), at(230, State.END)]);
    expect(shown('time -1')).toBeTruthy();
    expect(screen.getByTestId('pager').props.scrollEnabled).toBe(true);
  });
  it('leaves the touch alone on a card with nothing to hold, so its buttons keep their long press', async () => {
    await open(<PagerShell {...base} axis="y" holdable={holdable} />);
    const fail = jest.fn(), down = () => (getByGestureTestId('hold') as any).handlers.onTouchesDown({ numberOfTouches: 1, allTouches: [{ x: 5, y: 5 }] }, { fail });
    down();
    expect(fail).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(screen.getByLabelText('Card 3 of 3')); });
    down();
    expect(fail).toHaveBeenCalledTimes(1);
    await act(async () => { (getByGestureTestId('hold') as any).handlers.onStart(at(125)); });
    expect(screen.getByTestId('pager').props.scrollEnabled).toBe(true);
  });
  it('is off with a screen reader on', async () => {
    srInitial = true;
    await open(<PagerShell {...base} axis="y" holdable={holdable} />);
    expect((getByGestureTestId('hold') as any).config.enabled).toBe(false);
  });
});

describe('ScrollShell hold', () => {
  it('holds the card under the finger when two are half visible', async () => {
    layout();
    await open(<ScrollShell {...base} mode="roll" holdable={holdable} />);
    const g = getByGestureTestId('hold') as any;
    await act(async () => { g.handlers.onStart(at(H + 125)); }); // the second card starts at H
    expect(shown('topShows 2')).toBeTruthy();
    expect(shown('time -1')).toBeTruthy();
    await act(async () => { g.handlers.onFinalize(at(0), true); });
    expect(shown('topShows -1')).toBeTruthy();
  });
  it('Play rolls on at once from where the list was left', () => {
    const s = rollStep({ pos: 300, idle: 1500 }, 16, 300, 1000, false);
    expect(s.pos).toBeGreaterThan(300);
  });
});

it('PlayPause says what it will do', async () => {
  const onToggle = jest.fn();
  await open(<PlayPause playing onToggle={onToggle} />);
  await act(async () => { fireEvent.press(screen.getByLabelText('Pause')); });
  expect(onToggle).toHaveBeenCalledTimes(1);
  await act(async () => { screen.rerender(<PlayPause playing={false} onToggle={onToggle} />); });
  expect(screen.getByLabelText('Play')).toBeTruthy();
});

it('posters: no path draws nothing; prefetch runs once the card is active', async () => {
  const { Image } = require('expo-image');
  const Warm = ({ on }: { on: boolean }) => { usePosters(on, ['/a.jpg', null, '/b.jpg']); return <HoldPoster path={null} w={50} />; };
  Image.prefetch.mockClear();
  await open(<Warm on={false} />);
  expect(screen.queryByTestId('hold-poster')).toBeNull();
  expect(Image.prefetch).not.toHaveBeenCalled();
  await act(async () => { screen.rerender(<Warm on />); });
  expect(Image.prefetch).toHaveBeenCalledWith(['https://image.tmdb.org/t/p/w185/a.jpg', 'https://image.tmdb.org/t/p/w185/b.jpg'], 'memory-disk');
  await act(async () => { screen.rerender(<HoldPoster path="/a.jpg" w={50} />); });
  expect(screen.getByTestId('hold-poster').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ width: 50, height: 75 })]));
});
