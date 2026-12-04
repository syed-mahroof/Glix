jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('lucide-react-native', () => {
  const Icon = require('react-native').View;
  return { Share2: Icon, Star: Icon, Trash2: Icon, X: Icon };
});
jest.mock('../lib/theme', () => {
  const colors = { bg: '#000', bgElevated: '#0a0a0a', accentInk: '#e4fa1a', accentFill: '#e4fa1a', onAccent: '#000', negative: '#f00',
    textPrimary: '#ffffff', textSecondary: '#aaa', textTertiary: '#888', glassFill: '#222', hairline: '#333' };
  return { useAppTheme: () => ({ theme: { colors }, name: 'dark' }), darkTheme: { colors }, withAlpha: (hex: string) => hex };
});
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn().mockResolvedValue('file:///review.png'), releaseCapture: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn().mockResolvedValue(true), shareAsync: jest.fn().mockResolvedValue(undefined) }));

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { api } from '../lib/api';
import RatingReviewCard from '../components/RatingReviewCard';
import { flushPersist } from '../lib/persistStorage';
import { useWatchStore } from '../store/watchStore';

// Write the debounced store save now, so its timer can't fire after this file tears down.
afterEach(() => flushPersist());

const share = { kind: 'movie' as const, title: 'Dune: Part Two', year: 2024, posterPath: '/p.jpg', backdropPath: '/b.jpg' };

beforeEach(() => {
  jest.clearAllMocks();
  useWatchStore.setState({ profile: { username: 'syed' } as any });
});

it('shows a saved review as verdict, quote and date, and shares it as a story image', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: { rating: 4.5, note: 'The sandworm ride.', updated_at: '2026-11-28T10:00:00Z' } });
  await render(<RatingReviewCard mediaType="movie" tmdbId={693134} canReview share={share} />);

  expect(await screen.findByText('Loved it')).toBeTruthy();
  expect(screen.getByText('“The sandworm ride.”')).toBeTruthy();
  expect(screen.getByText('Reviewed 28 Nov 2026')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Share review'));
  expect(await screen.findByText('MY REVIEW')).toBeTruthy();
  expect(screen.getByText('@syed ', { exact: false })).toBeTruthy();

  await fireEvent.press(screen.getByText('Ticket'));
  expect(await screen.findByText('ADMIT ONE · GLIX')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Share to story'));
  await screen.findByText('Share to story');
  expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///review.png', expect.objectContaining({ mimeType: 'image/png' }));
});

it('asks how it was before a rating and hides Share', async () => {
  (api.get as jest.Mock).mockRejectedValue({ response: { status: 404 } });
  await render(<RatingReviewCard mediaType="movie" tmdbId={1} canReview share={share} />);

  expect(await screen.findByText('How was it?')).toBeTruthy();
  expect(screen.queryByLabelText('Share review')).toBeNull();
});

it('never offers the stars after a failed load, so a saved note cannot be overwritten', async () => {
  (api.get as jest.Mock)
    .mockRejectedValueOnce({ response: { status: 500 } })
    .mockResolvedValueOnce({ data: { rating: 4, note: 'Keep me.', updated_at: '2026-11-28T10:00:00Z' } });
  await render(<RatingReviewCard mediaType="movie" tmdbId={7} canReview share={share} />);

  expect(await screen.findByText("Couldn't load your review.")).toBeTruthy();
  expect(screen.queryByLabelText('Rate 3 stars')).toBeNull();

  await fireEvent.press(screen.getByText('Retry'));
  expect(await screen.findByText('“Keep me.”')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
});

it('asks before deleting a review that has a note (audit P2 #10)', async () => {
  const { Alert } = require('react-native');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (api.get as jest.Mock).mockResolvedValue({ data: { rating: 4, note: 'Worth it.', updated_at: '2026-11-28T10:00:00Z' } });
  (api.delete as jest.Mock).mockResolvedValue({});
  await render(<RatingReviewCard mediaType="movie" tmdbId={693134} canReview share={share} />);
  await screen.findByText('“Worth it.”');

  await fireEvent.press(screen.getByLabelText('Delete rating'));
  expect(api.delete).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
  await act(async () => { buttons.find((b) => b.text === 'Delete')!.onPress!(); });
  expect(api.delete).toHaveBeenCalledTimes(1);
});
