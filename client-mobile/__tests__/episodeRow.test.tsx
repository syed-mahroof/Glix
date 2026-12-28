jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('lucide-react-native', () => ({ Check: require('react-native').View, Eye: require('react-native').View }));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: {
    accentInk: '#E4FA1A', accentFill: '#E4FA1A', onAccent: '#000', glassFill: '#111', hairline: '#333',
    textPrimary: '#fff', textSecondary: '#aaa', textTertiary: '#777', bgElevated: '#0a0a0a',
  } } }),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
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

it('keeps the full title beside a separate 48-point watch control', async () => {
  const onPress = jest.fn();
  const onToggleWatched = jest.fn();
  const title = 'Finally Got the Name Right';
  const aired = { ...episode, title, overview: 'Overview text', air_datetime: '2020-01-01T00:00:00Z' };
  await render(<EpisodeRow episode={aired} onPress={onPress} onToggleWatched={onToggleWatched} />);

  const details = screen.getByRole('button', { name: `Open episode 6, ${title}` });
  const watch = screen.getByRole('checkbox', { name: `Mark episode 6, ${title} as watched`, checked: false });
  expect(watch.parent).toBe(details.parent);
  expect(StyleSheet.flatten(watch.props.style)).toMatchObject({ width: 48, height: 48 });
  expect(screen.getByText(title).props.numberOfLines).toBe(2);

  await fireEvent.press(watch);
  expect(onToggleWatched).toHaveBeenCalledWith(episode.tmdb_id);
  expect(onPress).not.toHaveBeenCalled();
  await fireEvent(details, 'accessibilityAction', { nativeEvent: { actionName: 'revealSynopsis' } });
  expect(screen.getByRole('button', { name: `Open episode 6, ${title}` }).props.accessibilityValue.text).toBe('Overview text');
  expect(onPress).not.toHaveBeenCalled();
  await fireEvent.press(details);
  expect(onPress).toHaveBeenCalledWith(episode.tmdb_id);
});

it('locks the watch toggle until the episode actually airs, not just its date', async () => {
  await render(<EpisodeRow episode={episode} {...props} />);
  expect(screen.getByRole('checkbox', { disabled: true }).props.accessibilityHint).toBe("Hasn't aired yet");
});

it('uses the broadcast slot when there is no exact time', async () => {
  // Dated today, broadcast 23:59 at UTC-12: hours away in every real timezone.
  const { todayLocalIso } = jest.requireActual('../lib/dateFormat');
  const noExact = { ...episode, air_date: todayLocalIso(), air_datetime: null } as Episode;
  await render(<EpisodeRow episode={noExact} airsTime="23:59" airsTimezone="Etc/GMT+12" {...props} />);
  expect(screen.getByRole('checkbox', { disabled: true }).props.accessibilityHint).toBe("Hasn't aired yet");
});

it('unlocks once aired, and a watched episode can always be un-watched', async () => {
  const aired = { ...episode, air_date: '2020-01-01', air_datetime: '2020-01-01T00:00:00Z' } as Episode;
  const { unmount } = await render(<EpisodeRow episode={aired} {...props} />);
  expect(screen.getByRole('checkbox', { disabled: false })).toBeTruthy();
  await unmount();
  await render(<EpisodeRow episode={{ ...episode, is_watched: true } as Episode} {...props} />);
  expect(screen.getByRole('checkbox', { checked: true, disabled: false })).toBeTruthy();
});
