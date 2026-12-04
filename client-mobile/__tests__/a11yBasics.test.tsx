// client-mobile/__tests__/a11yBasics.test.tsx
// 2026-12-04 audit P3 #15/#16: PressableScale had no default button role,
// and the time-watched counter animated even with Reduce Motion on.

jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../lib/motion', () => ({ ...jest.requireActual('../lib/motion'), usePrefersReducedMotion: () => true }));

import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import PressableScale from '../components/PressableScale';
import TimeWatchedCard from '../components/TimeWatchedCard';

it('is a button to screen readers unless told otherwise', async () => {
  await render(<><PressableScale><Text>Go</Text></PressableScale><PressableScale accessibilityRole="tab"><Text>Tab</Text></PressableScale></>);
  expect(screen.getByRole('button', { name: 'Go' })).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Tab' })).toBeTruthy();
});

it('shows the final numbers at once with Reduce Motion on', async () => {
  await render(<TimeWatchedCard days={12} hours={7} minutes={45} />);
  for (const value of ['12', '7', '45']) expect(screen.getByText(value)).toBeTruthy();
});
