import { render } from '@testing-library/react-native';
import React from 'react';

// The End Credits poster wall loops forever on the UI thread. It must stop
// while its screen is blurred or the app is backgrounded (useScreenActive),
// otherwise the Shows and Profile tabs keep committing frames in the
// background and compete with tab-switch commits.
let mockActive = false;
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => mockActive }));
jest.mock('../lib/motion', () => ({ usePrefersReducedMotion: () => false }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../lib/theme', () => ({ useAppTheme: () => ({ theme: { colors: {} } }), withAlpha: (c: string) => c }));
jest.mock('../lib/useEndCredits', () => ({ hasCredits: () => false, useEndCreditsReview: () => ({ review: null }), useEndCreditsSeason: () => null }));
jest.mock('../store/preferencesStore', () => ({ usePreferencesStore: () => undefined }));

const mockWithRepeat = jest.fn((animation: unknown) => animation);
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated/mock');
  return { ...actual, withRepeat: (a: unknown) => mockWithRepeat(a) };
});

import { PosterWall } from '../components/EndCreditsBanner';

describe('PosterWall loop pauses off-screen', () => {
  beforeEach(() => mockWithRepeat.mockClear());

  it('does not start the drift loop while the screen is inactive', async () => {
    mockActive = false;
    await render(<PosterWall posters={['/a.jpg', '/b.jpg']} />);
    expect(mockWithRepeat).not.toHaveBeenCalled();
  });

  it('starts the drift loop while the screen is active', async () => {
    mockActive = true;
    await render(<PosterWall posters={['/a.jpg', '/b.jpg']} />);
    expect(mockWithRepeat).toHaveBeenCalledTimes(4);
  });
});
