let mockReduceMotion = false;
jest.mock('../lib/motion', () => ({
  ...jest.requireActual('../lib/motion'),
  prefersStill: () => mockReduceMotion,
}));

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { getAnimatedStyle } from 'react-native-reanimated';
import EaseIn from '../components/EaseIn';

// List rows live in FlashList cells, which FlashList positions and recycles
// itself. A Reanimated layout animation (`entering`) on those cells also
// drives their frames, and on a cold start that left rows scrambled (wrong
// gaps, shifted sideways) — 2026-12-01. The intro must be style-only.
function wrapper() {
  const root = screen.toJSON() as unknown as { props: Record<string, unknown> };
  const style = (StyleSheet.flatten(root.props.style as never) ?? {}) as { opacity?: number };
  return { props: root.props, style };
}

it('never hands the row to Reanimated layout animations', async () => {
  await render(<EaseIn index={0} active><Text>row</Text></EaseIn>);
  expect(wrapper().props.entering).toBeUndefined();
  expect(wrapper().props.layout).toBeUndefined();
});

it('starts hidden and lowered on first load, only for the first 8 rows', async () => {
  const { unmount } = await render(<EaseIn index={2} active><Text>row</Text></EaseIn>);
  expect(wrapper().style.opacity).toBe(0);
  await unmount();
  const late = await render(<EaseIn index={8} active><Text>row</Text></EaseIn>);
  expect(wrapper().style.opacity ?? 1).toBe(1);
  await late.unmount();
});

it('renders in place when inactive or with Reduce Motion on', async () => {
  const { unmount } = await render(<EaseIn index={0} active={false}><Text>row</Text></EaseIn>);
  expect(wrapper().style.opacity ?? 1).toBe(1);
  await unmount();
  mockReduceMotion = true;
  await render(<EaseIn index={0} active><Text>row</Text></EaseIn>);
  expect(wrapper().style.opacity ?? 1).toBe(1);
});

// Reanimated only applies the keys a style returns; a missing key keeps its
// last drawn value. A phone that freezes through the whole fade draws just the
// hidden start and the end, so the end has to say "visible" itself.
it('ends fully visible even when every frame of the fade was skipped', async () => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  let now = 1000;
  const clock = jest.spyOn(performance, 'now').mockImplementation(() => now);
  await render(<EaseIn index={0} active><Text>row</Text></EaseIn>);
  expect(wrapper().style.opacity).toBe(0);
  now += 5000;
  await act(() => jest.advanceTimersByTime(200));
  expect(getAnimatedStyle(screen.root as never)).toMatchObject({ opacity: 1, transform: [{ translateY: 0 }] });
  clock.mockRestore();
  jest.useRealTimers();
});
