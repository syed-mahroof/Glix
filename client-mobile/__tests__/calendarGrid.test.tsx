// 2026-12-28: the Upcoming calendar.
jest.mock('../components/PressableScale', () => {
  const { Pressable } = require('react-native');
  return { __esModule: true, default: (p: any) => <Pressable accessibilityRole="button" {...p} /> };
});
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as any, { get: (t, k) => (k in t ? t[k] : () => null) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../components/TickButton', () => {
  const { Pressable } = require('react-native');
  return { __esModule: true, default: ({ label, onPress }: any) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} /> };
});

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import CalendarGrid from '../components/CalendarGrid';
import { buildUpcomingItems } from '../lib/upcoming';

const now = new Date(2026, 11, 28, 15);
const ep = (id: number, air_date: string, is_watched = false) => ({ tmdb_id: id, title: `Title ${id}`, season_number: 1, episode_number: id, air_date, is_watched });
const entries: any[] = [
  { status: 'WATCHING', show: { tmdb_id: 1, title: 'Alpha', poster_path: '/a.jpg', episodes: [ep(1, '2026-12-22'), ep(2, '2026-12-30')] } },
  { status: 'WATCHING', show: { tmdb_id: 2, title: 'Beta', poster_path: null, episodes: [ep(3, '2026-12-22', true), ep(4, '2027-01-05')] } },
];
const onMarkWatched = jest.fn();
const show = (over = {}) => render(<CalendarGrid entries={entries} upcoming={buildUpcomingItems(entries, now)} now={now} onMarkWatched={onMarkWatched} {...over} />);
const day = (name: RegExp) => screen.getByRole('button', { name });

beforeEach(() => jest.clearAllMocks());

it('opens on the next release with its episode below', async () => {
  await show();
  expect(screen.getByText('Wednesday, Dec 30')).toBeTruthy();
  expect(screen.getByText('Alpha')).toBeTruthy();
  expect(screen.getByText('Time not announced')).toBeTruthy();
  expect(screen.getByText('1 to come · 1 missed')).toBeTruthy();
  expect(screen.queryByText('Next up')).toBeNull();
});

it('lists a missed day and ticks the episode from there', async () => {
  await show();
  await fireEvent.press(day(/^Tuesday, Dec 22, 2 episodes, not watched yet/));
  expect(screen.getByText('Aired, not watched')).toBeTruthy();
  expect(screen.getByText('Watched')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Mark as watched' }));
  expect(onMarkWatched).toHaveBeenCalledWith(expect.objectContaining({ episodeId: 1 }));
});

it('offers the next release on an empty day', async () => {
  await show();
  await fireEvent.press(day(/^Thursday, Dec 31, no releases/));
  await fireEvent.press(screen.getByText('Next: Tuesday, Jan 5 · 1 episode'));
  expect(screen.getByText('Beta')).toBeTruthy();
  expect(screen.getByText(/^January/)).toBeTruthy();
});

it('names the last known date past the end, and comes back with Next up', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  expect(screen.getByText('No dates announced yet')).toBeTruthy();
  expect(screen.getByText('The last date announced so far is Tuesday, Jan 5.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next up'));
  expect(screen.getByText('Wednesday, Dec 30')).toBeTruthy();
});

it('moves by weeks once folded', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Show one week' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next week' }));
  expect(screen.getByText('Tuesday, Jan 5')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show the whole month' })).toBeTruthy();
});

it('says when the dates were saved while offline', async () => {
  await show({ offline: { savedAt: new Date(2026, 11, 27, 9, 5).getTime() } });
  expect(screen.getByText(/Showing the dates saved Dec 27, 9:05 AM/)).toBeTruthy();
});

it('still opens with no release at all', async () => {
  await render(<CalendarGrid entries={[]} upcoming={[]} now={now} onMarkWatched={onMarkWatched} />);
  expect(screen.getByText('Today, Dec 28')).toBeTruthy();
  expect(screen.getByText('Nothing releases on this day.')).toBeTruthy();
});
