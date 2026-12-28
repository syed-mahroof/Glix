jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('../store/watchStore', () => ({
  useWatchStore: (select: (store: unknown) => unknown) => select({
    addShowToWatchlist: mockAddShow,
    clearError: mockClearError,
  }),
}));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import OnboardingScreen from '../app/onboarding';
import { api } from '../lib/api';

const mockReplace = jest.fn();
const mockAddShow = jest.fn();
const mockClearError = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  (api.get as jest.Mock).mockResolvedValue({
    data: { hero: [
      { tmdb_id: 1, title: 'Breaking Bad', poster_path: null },
      { tmdb_id: 2, title: 'Arcane', poster_path: null },
      { tmdb_id: 3, title: 'Chernobyl', poster_path: null },
    ] },
  });
  mockAddShow.mockImplementation(async (id: number) => id !== 3);
});

async function submitSelection() {
  await render(<OnboardingScreen />);
  for (const title of ['Breaking Bad', 'Arcane', 'Chernobyl']) {
    await fireEvent.press(await screen.findByText(title));
  }
  await fireEvent.press(screen.getByText('Get Started (3)'));
}

it('retries only failed titles and keeps the successful count visible', async () => {
  await submitSelection();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(screen.getByText('Chernobyl couldn’t be added')).toBeTruthy();
  expect(screen.getByText('Your other 2 shows were added.')).toBeTruthy();
  expect(screen.getByTestId('onboarding-poster-picker').props.showsVerticalScrollIndicator).toBe(false);

  mockAddShow.mockResolvedValue(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(mockAddShow.mock.calls).toEqual([[1], [2], [3], [3]]);
  expect(mockReplace).not.toHaveBeenCalled();
  expect(screen.queryByText('Chernobyl couldn’t be added')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue with 3 shows' }));
  expect(mockReplace).toHaveBeenCalledWith('/tour');
});

it('continues with the successful titles without trying the failed one again', async () => {
  await submitSelection();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue with 2 shows' }));
  expect(mockAddShow.mock.calls).toEqual([[1], [2], [3]]);
  expect(mockClearError).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/tour');
});

it('goes straight to the tour when nothing is picked', async () => {
  await render(<OnboardingScreen />);
  await fireEvent.press(screen.getByText('Skip'));
  expect(mockAddShow).not.toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/tour');
});
