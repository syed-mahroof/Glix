// client-mobile/__tests__/a11yControls.test.tsx
// 2026-12-04 audit P3 #15: ticks had no checked state, the badge popup
// ignored Android back, and half-star ratings were out of screen-reader reach.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/TiltBadge', () => require('react-native').View);
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../lib/motion', () => ({ ...jest.requireActual('../lib/motion'), usePrefersReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { BadgeUnlockModal } from '../components/BadgeUnlockModal';
import { EpisodeRow } from '../components/EpisodeRow';
import RatingReviewCard from '../components/RatingReviewCard';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';

afterEach(() => flushPersist());

it('reports the episode tick as a checkbox with its state', async () => {
  const episode = { tmdb_id: 1, episode_number: 1, title: 'Pilot', air_date: '2020-01-01', is_watched: true } as any;
  await render(<EpisodeRow episode={episode} onToggleWatched={jest.fn()} onPress={jest.fn()} />);
  expect(screen.getByRole('checkbox', { name: 'Mark episode 1, Pilot as unwatched', checked: true })).toBeTruthy();
});

it('closes the badge popup on Android back', async () => {
  const onClose = jest.fn();
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await render(<BadgeUnlockModal visible badgeName="First" badgeDescription="d" onClose={onClose} />);
  const handler = listen.mock.calls.find((call) => call[0] === 'hardwareBackPress')![1];
  expect(handler()).toBe(true);
  expect(onClose).toHaveBeenCalled();
});

it('lets a screen reader move the rating by half a star', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: { rating: 3, note: '' } });
  (api.post as jest.Mock).mockResolvedValue({ data: {} });
  await render(<RatingReviewCard mediaType="movie" tmdbId={7} canReview />);
  const stars = await screen.findByRole('adjustable', { name: 'Rating' });
  await act(async () => { await fireEvent(stars, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } }); });
  expect(api.post).toHaveBeenCalledWith('/reviews/movies/7/', { rating: 3.5, note: '' });
});
