import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-image', () => ({ Image: (p: object) => { const { View } = require('react-native'); return <View testID="expo-image" {...p} />; } }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: (t: any, k) => (k in t ? t[k] : () => null) }));

import { captureRef } from 'react-native-view-shot';
import EndCreditsShareImage from '../components/EndCreditsShareImage';
import ReviewShareImage, { type ReviewShareData } from '../components/ReviewShareImage';
import ReviewShareSheet from '../components/ReviewShareSheet';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';

const review: ReviewShareData = { kind: 'movie', title: 'Dune', year: 2024, posterPath: '/p.jpg', backdropPath: '/b.jpg', rating: 4, note: 'Good', username: 'a', date: null };
const t = (id: number) => ({ tmdb_id: id, title: `Show ${id}`, poster_path: `/s${id}.jpg`, backdrop_path: null, episodes_watched: 9, media_type: 'tv', minutes_watched: 60, watches: 1, rewatches: 0, first_watched: '2026-01-01', last_watched: '2026-01-02', rating: null });
const hidden = { includeHiddenElements: true };
const posters = () => screen.queryAllByTestId('share-poster', hidden).map((p) => p.props.source.uri.split('/').pop());
/** Android's capture cannot draw what expo-image decodes, unless it was blurred (that makes a plain bitmap). */
const unsafe = () => screen.queryAllByTestId('expo-image', hidden).filter((p) => !p.props.blurRadius).map((p) => p.props.source.uri);

it.each([['poster', ['p.jpg']], ['card', ['p.jpg']], ['ticket', ['b.jpg']]] as const)('review picture, %s: the art can be captured on Android', async (variant, want) => {
  await render(<ReviewShareImage data={review} variant={variant} withNote />);
  expect(unsafe()).toEqual([]);
  expect(posters()).toEqual(want);
});

it('End Credits picture: the lead and the four posters around it can be captured on Android', async () => {
  const shows = [1, 2, 3, 4, 5].map(t);
  await render(<EndCreditsShareImage r={{ ...SAMPLE_REVIEW, watched_shows: shows, watched_movies: [] } as any} />);
  expect(unsafe()).toEqual([]);
  expect(posters().sort()).toEqual(['s1.jpg', 's2.jpg', 's3.jpg', 's4.jpg', 's5.jpg']);
});

describe('sharing a review', () => {
  beforeEach(() => { jest.useFakeTimers(); (captureRef as jest.Mock).mockClear(); });
  afterEach(() => jest.useRealTimers());
  const go = async (ms: number) => { for (let i = 0; i < ms / 100; i++) await act(async () => { jest.advanceTimersByTime(100); }); };
  const open = async (data = review) => {
    await render(<ReviewShareSheet visible onClose={() => {}} data={data} />);
    await act(async () => { fireEvent.press(screen.getByLabelText('Share to story')); }); // not awaited itself: it ends only when the share does
  };
  it('waits for the poster', async () => {
    await open();
    await go(1000);
    expect(captureRef).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('share-poster', hidden), 'load');
    await go(300);
    expect(captureRef).toHaveBeenCalledTimes(1);
  });
  it('gives up waiting after about 4 s, and does not wait at all without a poster', async () => {
    await open();
    await go(4500);
    expect(captureRef).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await open({ ...review, posterPath: null });
    await go(200);
    expect(captureRef).toHaveBeenCalledTimes(2);
  });
  it('closed while waiting: nothing is captured or shared', async () => {
    await open();
    await screen.unmount();
    await go(4500);
    expect(captureRef).not.toHaveBeenCalled();
  });
});
