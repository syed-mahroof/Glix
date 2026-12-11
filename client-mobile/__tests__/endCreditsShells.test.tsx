import React from 'react';
import { AppState, ScrollView, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

let mockReduce = false;
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => mockReduce }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => ({ X: () => null }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

import PagerShell from '../components/endCredits/shells/PagerShell';
import ScrollShell from '../components/endCredits/shells/ScrollShell';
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
  const scrolls = async () => {
    const spy = jest.spyOn(ScrollView.prototype as any, 'scrollTo').mockImplementation(() => {});
    spy.mockClear();
    const view = await render(shells[3][1]({ cards: ten, renderCard, labelFor }));
    await act(async () => { jest.advanceTimersByTime(4000); });
    const n = spy.mock.calls.length;
    await view.unmount();
    return n;
  };
  it('auto-scrolls after the idle delay', async () => expect(await scrolls()).toBeGreaterThan(0));
  it('does not auto-scroll with Reduce Motion', async () => { mockReduce = true; expect(await scrolls()).toBe(0); });
});

it('PagerShell x dots are labelled Card n of N', async () => {
  await mount(shells[1][1]);
  for (const n of [1, 2, 3]) expect(screen.getByLabelText(`Card ${n} of 3`)).toBeTruthy();
});

it('PagerShell accepts an optional scrollOffset shared value and still renders', async () => {
  const { makeMutable } = require('react-native-reanimated');
  const scrollOffset = makeMutable(0);
  await mount((p) => <PagerShell {...p} axis="x" peek scrollOffset={scrollOffset} />);
  expect(screen.getByText('card 0 on')).toBeTruthy();
  expect(screen.getByLabelText('Card 2 of 3')).toBeTruthy();
});
