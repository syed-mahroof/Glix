jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => true }));

import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import AnimatedSplash from '../components/AnimatedSplash';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('shows the wordmark and status line, then exits only once ready', async () => {
  const onExit = jest.fn();
  const { rerender } = await render(
    <AnimatedSplash ready={false} onExitComplete={onExit} statusText="Waking up the server" />
  );
  ['G', 'L', 'I', 'X'].forEach((l) => expect(screen.getByText(l)).toBeTruthy());
  expect(screen.getByText('Waking up the server')).toBeTruthy();

  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(onExit).not.toHaveBeenCalled();

  await rerender(<AnimatedSplash ready onExitComplete={onExit} />);
  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(onExit).toHaveBeenCalledTimes(1);
});
