jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('lucide-react-native', () => ({
  Check: require('react-native').View,
  ChevronDown: require('react-native').View,
}));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: {
    accentInk: '#434F08', accentFill: '#E4FA1A', onAccent: '#000', accentDim: '#eef',
    textPrimary: '#000', textSecondary: '#555', textTertiary: '#888', glassFill: '#fff', hairline: '#ddd',
    negative: '#f44', bgElevated: '#fafafa',
  } } }),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import UpcomingGroupCard from '../components/UpcomingGroupCard';
import type { UpcomingItem } from '../lib/upcoming';

const items: UpcomingItem[] = ['The Reunion', 'Denial', 'The Day After'].map((title, i) => ({
  key: String(i + 1), showTitle: 'Campus Diaries', posterPath: null, episodeTitle: title,
  seasonNumber: 2, episodeNumber: i + 1, airDate: '2026-11-18', airDateTime: null,
  tmdbShowId: 155056, episodeId: 9000 + i, airsTime: null, airsTimezone: null,
}));
const now = new Date('2026-11-18T15:00:00');

it('shows one collapsed card, expands to the episodes, and marks all', async () => {
  const onToggle = jest.fn();
  const onMarkAll = jest.fn();
  const props = { groupKey: 'g', items, now, onToggle, onMarkWatched: jest.fn(), onMarkAllWatched: onMarkAll };

  await render(<UpcomingGroupCard {...props} expanded={false} />);
  expect(screen.getByText('3 EPISODES')).toBeTruthy();
  expect(screen.getByText('S02 · E01–E03')).toBeTruthy();
  expect(screen.queryByText('Denial')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /Campus Diaries, 3 episodes/ }));
  expect(onToggle).toHaveBeenCalledWith('g');

  await render(<UpcomingGroupCard {...props} expanded />);
  expect(screen.getByText('Denial')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Mark all 3 episodes watched' }));
  expect(onMarkAll).toHaveBeenCalledWith(items);
});
