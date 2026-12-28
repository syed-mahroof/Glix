// client-mobile/__tests__/settingsHelp.test.tsx
// 2026-12-26: the tour and the button guide can be opened again from Settings.

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/AvatarPickerModal', () => () => null);
jest.mock('../components/EditProfileSheet', () => () => null);
jest.mock('../components/LogoutConfirmModal', () => () => null);
jest.mock('../components/HaloGlow', () => () => null);
jest.mock('../components/ThemeReveal', () => ({ revealTheme: jest.fn() }));
jest.mock('../lib/notifications', () => ({ getLastPushToken: jest.fn() }));
jest.mock('../lib/sessionReset', () => ({ resetAccountStores: jest.fn() }));
jest.mock('../lib/api', () => ({
  api: { get: jest.fn().mockResolvedValue({ data: {} }), patch: jest.fn() },
  API_BASE_URL: '', clearTokens: jest.fn(), getRefreshToken: jest.fn(),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import SettingsScreen from '../app/settings';

it.each([
  ['Take the tour', '/tour?mode=steps'],
  ['What every button does', '/tour?mode=guide'],
])('opens "%s" from Help', async (label, path) => {
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByText(label));
  expect(mockPush).toHaveBeenCalledWith(path);
});
