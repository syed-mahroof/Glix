let mockParams: Record<string, string> = {};
jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => true }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('../components/AmbientGlow', () => () => null);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('lucide-react-native', () => {
  const Icon = require('react-native').View;
  return { ArrowLeft: Icon, Calendar: Icon, Film: Icon, Flame: Icon, Play: Icon, Share2: Icon, Star: Icon, Trophy: Icon, X: Icon, AlertTriangle: Icon, RotateCcw: Icon, WifiOff: Icon };
});
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => true, staggerEntering: () => undefined }));
jest.mock('../lib/theme', () => ({ ...jest.requireActual('../lib/theme'), useAppTheme: () => ({ theme: { colors: {
  bg: '#000', accentInk: '#e4fa1a', accentFill: '#e4fa1a', onAccent: '#000', accentDim: '#333',
  textPrimary: '#fff', textSecondary: '#aaa', textTertiary: '#888', glassFill: '#222', hairline: '#333', trackRing: '#444',
} } }) }));
jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn().mockResolvedValue('file:///recap.png'), releaseCapture: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn().mockResolvedValue(true), shareAsync: jest.fn().mockResolvedValue(undefined) }));
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { api } from '../lib/api';
import YearReviewScreen from '../app/year-review';
import { useWatchStore, type YearReview } from '../store/watchStore';

afterEach(() => jest.useRealTimers());

const mk = (year: number): YearReview => ({ year, hours_watched: 2, episodes_watched: 3, shows_finished: 0, most_watched_show: null,
  favorite_genre: null, favorite_actor: null, longest_streak: 1, biggest_month: null, biggest_week: null, top_shows: [], top_genres: [] });

async function open(year: number) {
  jest.useFakeTimers({ now: new Date(2027, 6, 1) });
  mockParams = { year: String(year) };
  const review = mk(year);
  (api.get as jest.Mock).mockResolvedValue({ data: review });
  useWatchStore.setState({ yearReview: review, analyticsDirtyAt: 0, isLoadingYearReview: false, yearReviewError: null });
  await render(<YearReviewScreen />);
}

it('a locked year shows a plain line instead of the play button', async () => {
  await open(2027);
  expect(screen.getByText('Your 2027 End Credits arrive Dec 1')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Play your 2027 End Credits' })).toBeNull();
});
it('a finished year keeps the play button', async () => {
  await open(2026);
  expect(screen.getByRole('button', { name: 'Play your 2026 End Credits' })).toBeTruthy();
});
