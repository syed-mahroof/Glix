let mockThemeName: 'dark' | 'light' = 'dark';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(async () => {}) }));
jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('lucide-react-native', () => {
  const Icon = require('react-native').View;
  return { Share2: Icon, Star: Icon, Trash2: Icon, X: Icon };
});
jest.mock('../lib/theme', () => {
  const colors = { bg: '#000', bgElevated: '#0a0a0a', accentInk: '#e4fa1a', accentFill: '#e4fa1a', onAccent: '#000', negative: '#f00',
    textPrimary: '#ffffff', textSecondary: '#aaa', textTertiary: '#888', glassFill: '#222', hairline: '#333' };
  return { useAppTheme: () => ({ theme: { colors }, name: mockThemeName }), darkTheme: { colors }, withAlpha: (hex: string) => hex };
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

afterEach(() => {
  // Write the debounced store save now, so its timer can't fire after teardown.
  flushPersist();
  jest.restoreAllMocks();
});

const share = { kind: 'movie' as const, title: 'Dune: Part Two', year: 2024, posterPath: '/p.jpg', backdropPath: '/b.jpg' };

beforeEach(() => {
  jest.clearAllMocks();
  mockThemeName = 'dark';
  useWatchStore.setState({ profile: { username: 'syed' } as any });
});

it('previews a horizontal drag and saves a half star only on release', async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: { rating: 4.5, note: 'Keep' } });
  (api.post as jest.Mock).mockResolvedValue({ data: {} });
  await render(<RatingReviewCard mediaType="movie" tmdbId={7} canReview />);
  const row = await screen.findByLabelText('Rating');
  const touch = (x: number) => ({ nativeEvent: { pageX: x, pageY: 30, locationX: x } });
  await fireEvent(row, 'responderGrant', touch(50));
  await fireEvent(row, 'responderMove', touch(145));
  expect(screen.getByText('3.5 of 5')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
  await fireEvent(row, 'responderRelease', touch(145));
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith('/reviews/movies/7/', { rating: 3.5, note: 'Keep' });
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

it.each(['dark', 'light'] as const)('rotates phrases and shows the reaction only for Absolute cinema in %s mode', async (theme) => {
  mockThemeName = theme;
  jest.spyOn(Math, 'random').mockReturnValue(0);
  (api.get as jest.Mock).mockResolvedValue({ data: { rating: 5, note: 'Worth it.' } });
  (api.post as jest.Mock).mockResolvedValue({ data: {} });
  await render(<RatingReviewCard mediaType="show" tmdbId={7} canReview />);
  expect(await screen.findByText('Masterpiece')).toBeTruthy();
  expect(screen.queryByTestId('absolute-cinema-reaction')).toBeNull();

  await fireEvent.press(screen.getByLabelText('Rate 4 stars'), { nativeEvent: { locationX: 4 } });
  expect(screen.getByText('Really good')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Rate 5 stars'), { nativeEvent: { locationX: 28 } });
  expect(screen.getByText('Absolute cinema')).toBeTruthy();
  expect(screen.getByTestId('absolute-cinema-reaction', { includeHiddenElements: true })).toBeTruthy();
  expect(api.post).toHaveBeenLastCalledWith('/reviews/shows/7/', { rating: 5, note: 'Worth it.' });

  await fireEvent.press(screen.getByLabelText('Rate 5 stars'), { nativeEvent: { locationX: 28 } });
  expect(screen.getByText('Absolute cinema')).toBeTruthy();
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(api.delete).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByLabelText('Rate 4 stars'), { nativeEvent: { locationX: 4 } });
  expect(screen.getByText('Solid watch')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Rate 5 stars'), { nativeEvent: { locationX: 28 } });
  expect(screen.getByText('Masterpiece')).toBeTruthy();
  expect(screen.queryByTestId('absolute-cinema-reaction', { includeHiddenElements: true })).toBeNull();
});

it('restores the previous phrase after a failed rating save and clears a bare rating on re-tap', async () => {
  jest.spyOn(Math, 'random').mockReturnValue(0);
  (api.get as jest.Mock).mockResolvedValue({ data: { rating: 5, note: '' } });
  (api.post as jest.Mock)
    .mockResolvedValueOnce({ data: {} })
    .mockResolvedValueOnce({ data: {} })
    .mockRejectedValueOnce(new Error('Rating failed'));
  (api.delete as jest.Mock).mockResolvedValue({});
  await render(<RatingReviewCard mediaType="movie" tmdbId={7} canReview />);

  await fireEvent.press(await screen.findByLabelText('Rate 4 stars'), { nativeEvent: { locationX: 28 } });
  await fireEvent.press(screen.getByLabelText('Rate 5 stars'), { nativeEvent: { locationX: 28 } });
  expect(screen.getByText('Absolute cinema')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Rate 4 stars'), { nativeEvent: { locationX: 28 } });
  expect(screen.getByText('Absolute cinema')).toBeTruthy();
  expect(screen.getByText('5 of 5', { exact: false })).toBeTruthy();
  expect(screen.getByTestId('absolute-cinema-reaction', { includeHiddenElements: true })).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Rate 5 stars'), { nativeEvent: { locationX: 28 } });
  expect(api.delete).toHaveBeenCalledWith('/reviews/movies/7/');
  expect(screen.getByText('How was it?')).toBeTruthy();
  expect(screen.queryByTestId('absolute-cinema-reaction', { includeHiddenElements: true })).toBeNull();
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
