// client-mobile/__tests__/hubTabs.test.tsx
// 2026-12-26: hub tabs at 50 high, and the Shows hub sub-menu of icons that open.

jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import IconTabs from '../components/IconTabs';
import { SegmentedControl } from '../components/SegmentedControl';

const SEGMENTS = [{ value: 'a', label: 'Watch list' }, { value: 'b', label: 'Upcoming' }];
const ITEMS = [
  { value: 'next', label: 'Watch next', Icon: View as any },
  { value: 'away', label: 'Been a while', Icon: View as any },
];
const styleOf = (el: any) => StyleSheet.flatten(el.props.style);

it('draws the large tabs 50 high with 16.5 bold words', async () => {
  await render(<SegmentedControl large segments={SEGMENTS} selectedValue="a" onValueChange={jest.fn()} />);
  expect(styleOf(screen.getByTestId('segmented-control'))).toMatchObject({ minHeight: 50, borderRadius: 14 });
  expect(styleOf(screen.getByText('Watch list'))).toMatchObject({ fontSize: 16.5, fontWeight: '700' });
  // 50 in total: the tab plus 2 of padding and one hairline on each side.
  expect(styleOf(screen.getByRole('tab', { name: 'Upcoming' })).minHeight).toBeLessThanOrEqual(46);
});

it('leaves the other screens that use the tabs as they were', async () => {
  await render(<SegmentedControl segments={SEGMENTS} selectedValue="a" onValueChange={jest.fn()} />);
  expect(styleOf(screen.getByTestId('segmented-control'))).toMatchObject({ borderRadius: 12 });
  expect(styleOf(screen.getByTestId('segmented-control')).minHeight).toBeUndefined();
  expect(styleOf(screen.getByText('Watch list'))).toMatchObject({ fontSize: 12, fontWeight: '600' });
  expect(styleOf(screen.getByRole('tab', { name: 'Upcoming' })).minHeight).toBe(48);
});

it('names every icon for screen readers and marks the open one', async () => {
  await render(<IconTabs items={ITEMS} value="next" onChange={jest.fn()} />);
  expect(screen.getByRole('tab', { name: 'Watch next', selected: true })).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Been a while', selected: false })).toBeTruthy();
});

it('opens another icon on tap, ignores the one already open, and stays 48 to touch', async () => {
  const onChange = jest.fn();
  await render(<IconTabs items={ITEMS} value="next" onChange={onChange} />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Watch next' }));
  expect(onChange).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('tab', { name: 'Been a while' }));
  expect(onChange).toHaveBeenCalledWith('away');
  expect(styleOf(screen.getByRole('tab', { name: 'Been a while' }))).toMatchObject({ height: 48, minWidth: 36 });
});

it('lets the closed icons give up space before the open name on a narrow phone', async () => {
  await render(<IconTabs items={ITEMS} value="away" onChange={jest.fn()} />);
  const open = styleOf(screen.getByRole('tab', { name: 'Been a while' }));
  const closed = styleOf(screen.getByRole('tab', { name: 'Watch next' }));
  expect(closed.flexShrink).toBeGreaterThan(open.flexShrink * 10);
});

it('keeps an extra button at the end of the row', async () => {
  await render(<IconTabs items={ITEMS} value="next" onChange={jest.fn()} end={<View testID="end" />} />);
  expect(screen.getByTestId('end')).toBeTruthy();
});
