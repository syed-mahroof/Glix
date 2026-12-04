// client-mobile/__tests__/episodeProvidersRegion.test.tsx
// Episode page asked for watch providers with no region, so the backend's
// US default showed to everyone (2026-12-04 audit P1 #5). It must send the
// user's watch region, as the show page does.

jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => ({ id: '55' }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme, name: 'dark' }) }; });
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/CascadeModal', () => () => null);
jest.mock('../components/Snackbar', () => () => null);
jest.mock('../components/CastCard', () => ({ CastCard: () => null }));
jest.mock('../components/EmotionPicker', () => ({ EmotionPicker: () => null }));
jest.mock('../components/MVPVotingSheet', () => ({ MVPVotingSheet: () => null }));
jest.mock('../components/ProviderBadge', () => ({ ProviderBadge: () => null }));

import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

import EpisodeDetailScreen from '../app/episode/[id]';
import { api } from '../lib/api';
import { flushPersist } from '../lib/persistStorage';
import { useDiscoverStore } from '../store/discoverStore';
import { useWatchStore } from '../store/watchStore';

afterEach(() => flushPersist());

it('asks for watch providers in the user region', async () => {
  useDiscoverStore.setState({ watchRegion: 'IN' } as any);
  useWatchStore.setState({ fetchProfile: jest.fn(), fetchWatchlist: jest.fn().mockResolvedValue(undefined) } as any);
  (api.get as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({
      data: url === '/episodes/55/'
        ? {
            tmdb_id: 55, season_number: 1, episode_number: 1, title: 'Pilot', overview: '', air_date: '2020-01-01',
            runtime_minutes: 40, still_path: null, is_watched: false, interaction: null,
            show: { tmdb_id: 7, title: 'Show' }, credits: { cast: [], guest_stars: [], directors: [], writers: [] },
          }
        : [],
    }));

  await render(<EpisodeDetailScreen />);

  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith('/shows/7/watch-providers/', { params: { region: 'IN' } })
  );
});
