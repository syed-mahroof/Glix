jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('lucide-react-native', () => ({
  Check: require('react-native').View,
  ChevronDown: require('react-native').View,
}));
jest.mock('../lib/theme', () => ({
  withAlpha: jest.requireActual('../lib/theme').withAlpha,
  useAppTheme: () => ({ theme: { name: 'light', colors: {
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
  const props = { groupKey: 'g', items, now, past: false, next: true, live: true, onToggle, onMarkWatched: jest.fn(), onMarkAllWatched: onMarkAll };

  await render(<UpcomingGroupCard {...props} expanded={false} />);
  expect(screen.getByText('3 episodes')).toBeTruthy();
  expect(screen.getByText('S02 · E01–E03')).toBeTruthy();
  expect(screen.queryByText('Denial')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /Campus Diaries, 3 episodes/ }));
  expect(onToggle).toHaveBeenCalledWith('g');

  await render(<UpcomingGroupCard {...props} expanded />);
  expect(screen.getByText('Denial')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Mark all 3 episodes watched' }));
  expect(onMarkAll).toHaveBeenCalledWith(items);
});

it('offers no watch controls before the episodes actually air', async () => {
  // Same calendar air_date as `now`, but the exact instant is tomorrow (a US
  // evening drop seen from India) — the card must not be markable yet.
  const future = items.map((i) => ({ ...i, airDateTime: '2026-11-19T00:00:00Z' }));
  await render(<UpcomingGroupCard groupKey="g" past={false} next live={false} items={future} now={new Date('2026-11-18T06:00:00Z')} expanded
    onToggle={jest.fn()} onMarkWatched={jest.fn()} onMarkAllWatched={jest.fn()} />);
  expect(screen.getByText('Denial')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Mark all/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /^Mark episode/ })).toBeNull();
});
