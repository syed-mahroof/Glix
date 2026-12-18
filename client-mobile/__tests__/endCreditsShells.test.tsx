import React from 'react';
import { AppState, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockReduce = false;
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

import PagerShell from '../components/endCredits/shells/PagerShell';
import ScrollShell, { rollStep } from '../components/endCredits/shells/ScrollShell';
import TapStoryShell from '../components/endCredits/shells/TapStoryShell';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';
import { creditCards, type CreditCard } from '../lib/endCredits';
import { cardLabel } from '../lib/endCreditsA11y';

const ten: CreditCard[] = ['intro', 'time', 'topShow', 'topShows', 'movies', 'bigScreen', 'taste', 'rhythm', 'type', 'finale'];
const three = creditCards(SAMPLE_REVIEW, 0).slice(0, 3);
const labelFor = (k: CreditCard) => cardLabel(k, SAMPLE_REVIEW);

const shells: [string, (p: any) => React.ReactElement][] = [
  ['TapStoryShell', (p) => <TapStoryShell {...p} />],
  ['PagerShell x', (p) => <PagerShell {...p} axis="x" />],
  ['PagerShell y', (p) => <PagerShell {...p} axis="y" />],
  ['ScrollShell roll', (p) => <ScrollShell {...p} mode="roll" />],
  ['ScrollShell parallax', (p) => <ScrollShell {...p} mode="parallax" />],
];

let sr: ((on: boolean) => void)[] = [];
let srInitial = false;
let appStateCb: (s: string) => void = () => {};
beforeEach(() => {
  jest.useFakeTimers();
  mockReduce = false;
  srInitial = false;
  sr = [];
  jest.spyOn(require('react-native').AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(() => Promise.resolve(srInitial));
  jest.spyOn(require('react-native').AccessibilityInfo, 'addEventListener').mockImplementation(((_: string, cb: any) => { sr.push(cb); return { remove: () => {} }; }) as any);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: any) => { appStateCb = cb; return { remove: () => {} }; }) as any);
  (AppState as any).currentState = 'active';
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const calls: [CreditCard, number, boolean][] = [];
const renderCard = (k: CreditCard, i: number, a: boolean) => { calls.push([k, i, a]); return <Text>{`card ${i} ${a ? 'on' : 'off'}`}</Text>; };
const mount = async (make: (p: any) => React.ReactElement, extra: object = {}) => {
  const onIndexChange = jest.fn();
  await render(make({ cards: three, renderCard, labelFor, onIndexChange, ...extra }));
  await act(async () => {});
  return onIndexChange;
};

describe('TapStoryShell timer', () => {
  it('advances after cardMs', async () => {
    const cb = await mount(shells[0][1], { cardMs: 1000 });
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(cb).toHaveBeenCalledWith(1);
  });
  it('does not advance with a screen reader on', async () => {
    srInitial = true;
    const cb = await mount(shells[0][1], { cardMs: 1000 });
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(cb).not.toHaveBeenCalled();
  });
  it('stops the timer when the screen reader is switched on mid-card', async () => {
    const cb = await mount(shells[0][1], { cardMs: 1000 });
    await act(async () => { jest.advanceTimersByTime(600); });
    await act(async () => { sr.forEach((f) => f(true)); });
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(cb).not.toHaveBeenCalled();
  });
  it('stops on background (active=false) and resumes on active', async () => {
    const cb = await mount(shells[0][1], { cardMs: 1000 });
    await act(async () => { (AppState as any).currentState = 'background'; appStateCb('background'); });
    expect(screen.getByText('card 0 off')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(cb).not.toHaveBeenCalled();
    await act(async () => { (AppState as any).currentState = 'active'; appStateCb('active'); });
    expect(screen.getByText('card 0 on')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(cb).toHaveBeenCalledWith(1);
  });
});

describe('TapStoryShell fixes', () => {
  const zone = () => screen.getByLabelText('Next card', { includeHiddenElements: true });
  it('hold at 50% then release resumes with the remaining half', async () => {
    const cb = await mount(shells[0][1], { cardMs: 1000 });
    await act(async () => { jest.advanceTimersByTime(500); });
    await act(async () => { fireEvent(zone(), 'longPress'); });
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(cb).not.toHaveBeenCalled();
    await act(async () => { fireEvent(zone(), 'pressOut'); });
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(cb).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(100); });
    expect(cb).toHaveBeenCalledWith(1);
  });
  it('an interactive finale keeps its buttons reachable and exposes the label as a header', async () => {
    const finale = (k: CreditCard) => <Text accessibilityRole="button" accessibilityLabel="Share">{k}</Text>;
    await render(<TapStoryShell cards={['intro', 'finale']} renderCard={finale} labelFor={labelFor} />);
    await act(async () => {});
    await step('increment');
    expect(screen.getByLabelText('Share')).toBeTruthy();
    expect(screen.getByRole('header', { name: labelFor('finale') })).toBeTruthy();
  });
  it('the previous card is visible during the transition, then hidden', async () => {
    await mount(shells[0][1]);
    await step('increment');
    const opacity = () => {
      let n: any = screen.getByText('card 0 off', { includeHiddenElements: true });
      while (n) { const o = require('react-native').StyleSheet.flatten(n.props.style)?.opacity; if (o !== undefined) return o; n = n.parent; }
    };
    expect(opacity()).toBe(1);
    await act(async () => { jest.advanceTimersByTime(300); });
    expect(opacity()).toBe(0);
    expect(screen.queryByText('card 0 off')).toBeNull();
  });
});

const step = (actionName: string) => act(async () => {
  const el = screen.getAllByLabelText(/./).find((e) => e.props.accessibilityActions)!;
  fireEvent(el, 'accessibilityAction', { nativeEvent: { actionName } });
});

describe.each(shells)('%s', (_name, make) => {
  it('increment / decrement actions move the index', async () => {
    const cb = await mount(make);
    await step('increment');
    expect(cb).toHaveBeenLastCalledWith(1);
    await step('decrement');
    expect(cb).toHaveBeenLastCalledWith(0);
  });
  it('the active card is one accessible element with the card label', async () => {
    await mount(make);
    expect(screen.getAllByLabelText(labelFor(three[0]))).toHaveLength(1);
    expect(screen.queryAllByLabelText(labelFor(three[1]))).toHaveLength(0);
  });
  it('mounts only the active card and its neighbours', async () => {
    calls.length = 0;
    await render(make({ cards: ten, renderCard, labelFor }));
    await act(async () => {});
    expect([...new Set(calls.map((c) => c[1]))].sort()).toEqual([0, 1]);
    for (let n = 0; n < 5; n++) await step('increment');
    calls.length = 0;
    await screen.rerender(make({ cards: ten, renderCard, labelFor }));
    await act(async () => {});
    expect([...new Set(calls.map((c) => c[1]))].sort()).toEqual([4, 5, 6]);
  });
});

describe('ScrollShell roll', () => {
  const run = (ms: number, dt: number, from = { pos: 0, idle: 0 }, y = 0, busy = false, max = 1000) => {
    let s = from; const steps: number[] = [];
    for (let t = 0; t < ms; t += dt) { const n = rollStep(s, dt, s.idle + dt < 1500 ? y : s.pos, max, busy); steps.push(n.pos - s.pos); s = n; }
    return { ...s, biggest: Math.max(...steps) };
  };
  it('waits 1.5 s, then moves every frame in sub-point steps at 45 pt/s', () => {
    expect(run(1400, 16).pos).toBe(0);
    const r = run(3500, 16);
    expect(r.pos).toBeGreaterThan(85);
    expect(r.pos).toBeLessThan(95);
    expect(r.biggest).toBeLessThan(1); // the old 50 ms timer jumped 2.25 pt at a time
  });
  it('follows a long fling instead of snapping back, then rolls on from where it stopped', () => {
    const flung = run(3000, 16, { pos: 100, idle: 5000 }, 700, true);
    expect(flung).toMatchObject({ pos: 700, idle: 0 });
    expect(run(2500, 16, flung, 700).pos).toBeGreaterThan(740);
  });
  it('gives way when the list moves without a drag (status-bar tap, mouse wheel)', () => {
    expect(rollStep({ pos: 700, idle: 5000 }, 16, 0, 1000, false)).toEqual({ pos: 0, idle: 0 });
  });
  it('stops at the last card', () => expect(run(60000, 16).pos).toBe(1000));
});

it('PagerShell mounts the next card when a swipe interrupts the one before it', async () => {
  await render(shells[1][1]({ cards: ten, renderCard, labelFor }));
  calls.length = 0;
  const { width } = require('react-native').Dimensions.get('window');
  await act(async () => { fireEvent(screen.getByTestId('pager'), 'scrollBeginDrag', { nativeEvent: { contentOffset: { x: width, y: 0 } } }); });
  expect(calls.map((c) => c[1])).toContain(2);
});

it('PagerShell x dots are labelled Card n of N', async () => {
  await mount(shells[1][1]);
  for (const n of [1, 2, 3]) expect(screen.getByLabelText(`Card ${n} of 3`)).toBeTruthy();
});

it('PagerShell peek: the last page is as wide as the screen, so the swipe can finish on it', async () => {
  await mount((p) => <PagerShell {...p} axis="x" peek />);
  const widths = screen.getByTestId('pager').children.flatMap((c: any) => (c.props.style?.width ? [c] : c.children)).map((c: any) => c.props.style.width);
  const { width } = require('react-native').Dimensions.get('window');
  expect(widths).toHaveLength(3);
  // the furthest it scrolls (content less one screen) is the last card's own place
  expect(widths.reduce((n: number, w: number) => n + w, 0) - width).toBeCloseTo(widths[0] * 2);
});

it('PagerShell accepts an optional scrollOffset shared value and still renders', async () => {
  const { makeMutable } = require('react-native-reanimated');
  const scrollOffset = makeMutable(0);
  await mount((p) => <PagerShell {...p} axis="x" peek scrollOffset={scrollOffset} />);
  expect(screen.getByText('card 0 on')).toBeTruthy();
  expect(screen.getByLabelText('Card 2 of 3')).toBeTruthy();
});

it('Mixtape decor stays between the headline and the stack on every phone', () => {
  const { decorBand } = require('../components/endCredits/mixtape/mixtapeUi');
  for (const [H, top, bottom] of [[640, 24, 0], [667, 20, 0], [844, 47, 34], [932, 59, 34]]) {
    const { cy, k } = decorBand(H, top, bottom);
    expect(cy - 171 * k).toBeGreaterThanOrEqual(top + 152); // under the two headline lines
    expect(cy + 171 * k).toBeLessThanOrEqual(H - bottom - 300); // over the tallest stack
  }
});

describe('TapStoryShell hold and deck', () => {
  const zones = () => screen.getByTestId('story-zones', { includeHiddenElements: true });
  const zone = () => screen.getByLabelText('Next card', { includeHiddenElements: true });
  const press = (label: string) => act(async () => { fireEvent.press(screen.getByLabelText(label)); });
  const ms = (n: number) => act(async () => { jest.advanceTimersByTime(n); });
  const lastIndex = (cb: jest.Mock) => (cb.mock.calls.length ? cb.mock.calls[cb.mock.calls.length - 1][0] : 0);

  it('hold reports points and null, and does not step', async () => {
    const onHold = jest.fn();
    const cb = await mount(shells[0][1], { cardMs: 1000, onHold });
    await act(async () => { fireEvent(zone(), 'longPress', { nativeEvent: { pageX: 1, pageY: 2 } }); });
    await act(async () => { fireEvent(zones(), 'touchMove', { nativeEvent: { pageX: 10, pageY: 20 } }); });
    expect(onHold).toHaveBeenLastCalledWith({ x: 10, y: 20 });
    await act(async () => { fireEvent(zones(), 'touchEnd'); });
    expect(onHold).toHaveBeenLastCalledWith(null);
    expect(lastIndex(cb)).toBe(0);
  });
  it('a hold reports its first point before any move', async () => {
    const onHold = jest.fn();
    await mount(shells[0][1], { cardMs: 1000, onHold });
    await act(async () => { fireEvent(zone(), 'longPress', { nativeEvent: { pageX: 5, pageY: 6 } }); });
    expect(onHold).toHaveBeenCalledWith({ x: 5, y: 6 });
  });
  it('stepping the card ends an active hold and the tape resumes', async () => {
    const onHold = jest.fn();
    const cb = await mount(shells[0][1], { cardMs: 1000, onHold, deck: true });
    await act(async () => { fireEvent(screen.getAllByLabelText('Next card', { includeHiddenElements: true })[0], 'longPress', { nativeEvent: { pageX: 1, pageY: 2 } }); });
    await ms(3000);
    expect(cb).not.toHaveBeenCalled();
    await press('Next card');
    expect(onHold).toHaveBeenLastCalledWith(null);
    await ms(1000);
    expect(cb).toHaveBeenLastCalledWith(2);
  });
  it('a plain tap still steps and never calls onHold', async () => {
    const onHold = jest.fn();
    const cb = await mount(shells[0][1], { cardMs: 1000, onHold });
    await act(async () => { fireEvent(zone(), 'press'); });
    expect(cb).toHaveBeenLastCalledWith(1);
    expect(onHold).not.toHaveBeenCalled();
  });
  it('deck pause stops auto-advance and survives skipping', async () => {
    const cb = await mount(shells[0][1], { cardMs: 1000, deck: true });
    await press('Pause');
    await ms(2000);
    expect(cb).not.toHaveBeenCalled();
    await press('Next card');
    expect(cb).toHaveBeenLastCalledWith(1);
    await ms(2000);
    expect(lastIndex(cb)).toBe(1);
    await press('Play');
    await ms(1000);
    expect(cb).toHaveBeenLastCalledWith(2);
  });
  it('deck is hidden on the last card', async () => {
    const cb = await mount(shells[0][1], { cardMs: 1000, deck: true });
    await press('Next card');
    await press('Next card');
    expect(lastIndex(cb)).toBe(2);
    expect(screen.queryByLabelText('Pause')).toBeNull();
  });
  it('deck is hidden with a screen reader', async () => {
    srInitial = true;
    await mount(shells[0][1], { cardMs: 1000, deck: true });
    expect(screen.queryByLabelText('Pause')).toBeNull();
  });
  it('renderCard gets playing', async () => {
    const seen: [number, boolean | undefined][] = [];
    const rc = (_k: CreditCard, i: number, _a: boolean, playing?: boolean) => { seen.push([i, playing]); return <Text>{`c${i}`}</Text>; };
    await mount(shells[0][1], { cardMs: 1000, deck: true, renderCard: rc });
    expect(seen[seen.length - 1]).toEqual([1, false]);
    expect(seen.some(([i, p]) => i === 0 && p === true)).toBe(true);
    await press('Pause');
    expect(seen.filter(([i]) => i === 0).pop()![1]).toBe(false);
  });
});
