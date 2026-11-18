// Season-complete moment: the success haptic fires once when a `celebrate`
// ring crosses into 100%, never for plain rings or on first render.
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: { accentInk: '#434F08', accentFill: '#E4FA1A', trackRing: '#ddd' } } }),
}));

import React from 'react';
import { render } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { ProgressRing } from '../components/ProgressRing';

const mockNotify = Haptics.notificationAsync as jest.Mock;

beforeEach(() => mockNotify.mockClear());

it('celebrates only when a season ring crosses into 100%', async () => {
  const { rerender } = await render(<ProgressRing percentage={90} celebrate />);
  expect(mockNotify).not.toHaveBeenCalled();
  await rerender(<ProgressRing percentage={100} celebrate />);
  expect(mockNotify).toHaveBeenCalledTimes(1);
  await rerender(<ProgressRing percentage={100} celebrate />);
  expect(mockNotify).toHaveBeenCalledTimes(1);
});

it('stays quiet for plain rings and for rings that mount complete', async () => {
  const { rerender } = await render(<ProgressRing percentage={90} />);
  await rerender(<ProgressRing percentage={100} />);
  await render(<ProgressRing percentage={100} celebrate />);
  expect(mockNotify).not.toHaveBeenCalled();
});
