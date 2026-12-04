jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('lucide-react-native', () => ({ Check: require('react-native').View, Eye: require('react-native').View }));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: {
    accentInk: '#E4FA1A', accentFill: '#E4FA1A', onAccent: '#000', glassFill: '#111', hairline: '#333',
    textPrimary: '#fff', textSecondary: '#aaa', textTertiary: '#777', bgElevated: '#0a0a0a',
  } } }),
}));

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { EpisodeRow } from '../components/EpisodeRow';
import type { Episode } from '../store/watchStore';

// A US evening episode: TMDB dates it "today" (US day), but it airs at
// 00:00Z tomorrow — still hours away for a viewer in India (2026-12-01).
const episode = {
  tmdb_id: 1, season_number: 2, episode_number: 6, title: 'Jung and the Restless', overview: '',
  still_path: null, runtime_minutes: 30, air_date: '2026-12-01', air_datetime: '2099-12-02T00:00:00Z',
  is_watched: false,
} as unknown as Episode;

const props = { onToggleWatched: jest.fn(), onPress: jest.fn() };

it('locks the watch toggle until the episode actually airs, not just its date', async () => {
  await render(<EpisodeRow episode={episode} {...props} />);
  expect(screen.getByLabelText("Hasn't aired yet")).toBeTruthy();
});

it('uses the broadcast slot when there is no exact time', async () => {
  // Dated today, broadcast 23:59 at UTC-12: hours away in every real timezone.
  const { todayLocalIso } = jest.requireActual('../lib/dateFormat');
  const noExact = { ...episode, air_date: todayLocalIso(), air_datetime: null } as Episode;
  await render(<EpisodeRow episode={noExact} airsTime="23:59" airsTimezone="Etc/GMT+12" {...props} />);
  expect(screen.getByLabelText("Hasn't aired yet")).toBeTruthy();
});

it('unlocks once aired, and a watched episode can always be un-watched', async () => {
  const aired = { ...episode, air_date: '2020-01-01', air_datetime: '2020-01-01T00:00:00Z' } as Episode;
  const { unmount } = await render(<EpisodeRow episode={aired} {...props} />);
  expect(screen.queryByLabelText("Hasn't aired yet")).toBeNull();
  await unmount();
  await render(<EpisodeRow episode={{ ...episode, is_watched: true } as Episode} {...props} />);
  expect(screen.queryByLabelText("Hasn't aired yet")).toBeNull();
});
