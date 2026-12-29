// client-mobile/__tests__/achievementRows.test.tsx
// 2026-12-29: badge rows faded in after 60 ms times their index. The list draws
// rows as you scroll, so the 30th badge was a blank gap for almost 2 seconds.
const mockEntering: unknown[] = [];
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated/mock');
  const React = require('react');
  const View = ({ entering, ...props }: any) => { mockEntering.push(entering); return React.createElement(require('react-native').View, props); };
  return { ...actual, __esModule: true, default: { ...actual.default, View } };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => null) }));
jest.mock('../lib/theme', () => { const actual = jest.requireActual('../lib/theme'); return { ...actual, useAppTheme: () => ({ theme: actual.darkTheme }) }; });
jest.mock('../lib/motion', () => ({ ...jest.requireActual('../lib/motion'), usePrefersReducedMotion: () => false }));
for (const name of ['HaloGlow', 'AmbientGlow', 'BadgeUnlockModal', 'MilestoneCard']) jest.doMock(`../components/${name}`, () => () => null);
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/AchievementCard', () => ({ __esModule: true, default: ({ item }: any) => require('react').createElement(require('react-native').Text, null, item.label) }));

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { useWatchStore } from '../store/watchStore';

it('draws badge rows without a delayed entrance', async () => {
  useWatchStore.setState({
    achievements: Array.from({ length: 5 }, (_, i) => ({ slug: `badge-${i}`, label: `Badge ${i}`, description: '', icon: 'star', category: 'Other', earned: false, progress: 0, progress_label: '' })),
    fetchAchievements: jest.fn(),
  } as never);
  const Screen = require('../app/achievements').default;
  await render(<Screen />);
  expect(screen.getByText('Badge 4')).toBeTruthy();
  expect(mockEntering.filter(Boolean)).toEqual([]);
});
