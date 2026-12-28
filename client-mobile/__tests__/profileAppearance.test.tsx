import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { ProfileAvatar, ProfileCover, PinnedProfileBadge } from '../components/ProfileAppearance';
import PublicProfileScreen from '../app/user/[username]';
import { avatarSource, PROFILE_AVATARS, profileFrame } from '../lib/profileAppearance';

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => true }));
jest.mock('lucide-react-native', () => {
  const View = require('react-native').View;
  return { Crown: View, ArrowLeft: View, Clapperboard: View, ListChecks: View, Tv: View };
});
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ username: 'alex' }), useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View, useSafeAreaInsets: () => ({ top: 24 }),
}));
jest.mock('../components/HaloGlow', () => () => require('react').createElement(require('react-native').View, { testID: 'profile-halo' }));
jest.mock('../components/ErrorState', () => () => null);
jest.mock('../components/TasteComparison', () => () => null);
jest.mock('../components/FollowButton', () => () => null);
jest.mock('../components/GlassSurface', () => require('react-native').View);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../lib/posterFlight', () => ({ flyPoster: jest.fn() }));
const mockPublic = {
  username: 'alex', earned_badges: [], top_shows: [], recent_movies: [], public_lists: [],
  member_since: '2024-01-01', appearance: { cover: null as string | null },
};
jest.mock('../store/socialStore', () => ({
  useSocialStore: (selector: (state: unknown) => unknown) => selector({
    profiles: { alex: mockPublic }, fetchProfile: jest.fn(), isLoadingProfile: false,
  }),
}));
jest.mock('../lib/badges', () => ({ BADGE_META: { legend: { label: 'Legend' } } }));
jest.mock('../lib/theme', () => ({
  useAppTheme: () => ({ theme: { colors: { bg: '#000', accentInk: '#E4FA1A', glassFill: '#222', glassFillStrong: '#333', hairline: '#666' } } }),
  darkTheme: { colors: { bg: '#000' } },
  withAlpha: () => '#000',
}));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));

it('supports the thirteen bundled portraits, legacy URLs and initials', () => {
  expect(PROFILE_AVATARS).toHaveLength(13);
  expect(new Set(PROFILE_AVATARS.map(a => a.id)).size).toBe(13);
  expect(avatarSource('dragon', 'https://example.org/portrait')).toBe(PROFILE_AVATARS.find(a => a.id === 'dragon')?.source);
  expect(avatarSource(null, 'https://example.org/portrait')).toEqual({ uri: 'https://example.org/portrait' });
  expect(avatarSource('initials', 'https://example.org/portrait')).toBeUndefined();
  expect(profileFrame(undefined, '#fff')).toBe('#fff');
});

it('renders initials and only displays the chosen badge when earned', async () => {
  await render(<ProfileAvatar appearance={{ avatar: 'initials' }} initials="AL" url="https://example.org/portrait" />);
  expect(screen.getByText('AL')).toBeTruthy();
  await render(<PinnedProfileBadge appearance={{ badge: 'legend' }} earned={[]} />);
  expect(screen.queryByText('Legend')).toBeNull();
  await render(<PinnedProfileBadge appearance={{ badge: 'legend' }} earned={['legend']} />);
  expect(screen.getByText('Legend')).toBeTruthy();
});

it('covers the header inside the scroll surface and suppresses transitions under reduced motion', async () => {
  await render(<ScrollView testID="profile-scroll"><ProfileCover path="/still.jpg" crop={76} inset={24} /></ScrollView>);
  const cover = screen.getByTestId('profile-cover');
  expect(cover.props.style.height).toBe(287);
  expect(cover.props.style.marginBottom).toBe(-295);
  expect(screen.getByTestId('profile-cover-image').props).toMatchObject({
    contentPosition: { left: '76%', top: '50%' }, transition: 0,
  });
});

it('puts a saved cover inside the visitor scroll view and restores the halo without it', async () => {
  mockPublic.appearance.cover = '/still.jpg';
  const view = await render(<PublicProfileScreen />);
  const scroll = screen.getByTestId('public-profile-scroll');
  expect(within(scroll).getByTestId('profile-cover')).toBeTruthy();
  expect(screen.queryByTestId('profile-halo')).toBeNull();

  mockPublic.appearance.cover = null;
  await view.rerender(<PublicProfileScreen />);
  expect(screen.queryByTestId('profile-cover')).toBeNull();
  expect(screen.getByTestId('profile-halo')).toBeTruthy();
});
