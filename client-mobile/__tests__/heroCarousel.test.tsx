// Hero colour bleed: blurred layers render in both themes, use the cheap
// w300 backdrop, and are mounted only for the visible slide and neighbours.
let mockThemeName: 'dark' | 'light' = 'dark';
jest.mock('../lib/theme', () => ({
  withAlpha: jest.requireActual('../lib/theme').withAlpha,
  useAppTheme: () => ({
    theme: {
      name: mockThemeName,
      colors: mockThemeName === 'dark'
        ? { bg: '#000000', accentFill: '#E4FA1A', accentInk: '#E4FA1A', textPrimary: '#FFFFFF' }
        : { bg: '#EDEEEA', accentFill: '#E4FA1A', accentInk: '#434F08', textPrimary: '#14170A' },
    },
  }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('lucide-react-native', () => ({ Eye: require('react-native').View }));
jest.mock('../lib/useScreenActive', () => ({ useScreenActive: () => false }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import HeroCarousel, { type HeroMedia } from '../components/HeroCarousel';

const items: HeroMedia[] = [1, 2, 3, 4].map((n) => ({
  tmdb_id: n, media_type: 'tv', title: `Show ${n}`, backdrop_path: `/b${n}.jpg`, overview: '',
}));

it('can open Quick Peek for a featured title alongside its details action', async () => {
  const onQuickPeek = jest.fn();
  await render(<HeroCarousel items={items} onQuickPeek={onQuickPeek} />);
  const peek = screen.getByRole('button', { name: 'Quick Peek for Show 1' });
  expect(peek).toHaveStyle({ width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255, 255, 255, 0.1)' });
  expect(screen.queryAllByText('Quick Peek')).toHaveLength(0);
  await fireEvent.press(peek);
  expect(onQuickPeek).toHaveBeenCalledWith(items[0], expect.any(Function));
  expect(screen.getByRole('button', { name: 'View Show 1' })).toBeTruthy();
});

function blurredSources(): string[] {
  const found = new Set<string>();
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const n = node as { props?: Record<string, unknown>; children?: unknown[] };
    if (n.props?.blurRadius === 20) {
      // expo-image's host view receives source as an array of { uri }.
      const src = n.props.source as { uri: string } | { uri: string }[];
      found.add(Array.isArray(src) ? src[0].uri : src.uri);
    }
    n.children?.forEach(walk);
  };
  walk(screen.toJSON());
  return [...found];
}

it.each(['dark', 'light'] as const)('renders the %s-theme bleed only near the active slide', async (name) => {
  mockThemeName = name;
  await render(<HeroCarousel items={items} />);
  expect(screen.getByText('Show 1')).toBeTruthy();
  const uris = blurredSources();
  expect(uris.length).toBeGreaterThan(0);
  expect(uris.every((u) => u.startsWith('https://image.tmdb.org/t/p/w300/'))).toBe(true);
  // Slide 1 is active: slides 1 and 2 get layers, 3 and 4 don't.
  expect(uris.some((u) => u.endsWith('/b2.jpg'))).toBe(true);
  expect(uris.some((u) => u.endsWith('/b3.jpg') || u.endsWith('/b4.jpg'))).toBe(false);
});

it('both themes pull the next section up into the ambient wash', async () => {
  const { StyleSheet } = require('react-native');
  for (const name of ['dark', 'light'] as const) {
    mockThemeName = name;
    const { toJSON, unmount } = await render(<HeroCarousel items={items} />);
    const root = toJSON() as unknown as { props: { style: unknown } };
    const style = StyleSheet.flatten(root.props.style);
    expect(style.marginBottom).toBe(-340);
    await unmount();
  }
});

it('wash scrolls with the page: no scroll-linked dim or drift (Discover scroll lag)', async () => {
  const { StyleSheet } = require('react-native');
  mockThemeName = 'dark';
  await render(<HeroCarousel items={items} />);
  // First child of the hero root is the wash wrapper.
  const root = screen.toJSON() as unknown as { children: { props: { style: unknown } }[] };
  const style = StyleSheet.flatten(root.children[0].props.style);
  expect(style.opacity).toBeUndefined();
  expect(style.transform).toBeUndefined();
});

it('blurred layers overscan the screen edges so the blur never fades at the sides', async () => {
  const { StyleSheet } = require('react-native');
  for (const name of ['dark', 'light'] as const) {
    mockThemeName = name;
    const { unmount } = await render(<HeroCarousel items={items} />);
    const blurred: { left?: number; right?: number }[] = [];
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      const n = node as { props?: Record<string, unknown>; children?: unknown[] };
      if (n.props?.blurRadius === 20) blurred.push(StyleSheet.flatten(n.props.style));
      n.children?.forEach(walk);
    };
    walk(screen.toJSON());
    expect(blurred.length).toBeGreaterThan(0);
    // 2 × blur radius: the blur's transparent falloff sits off-screen.
    expect(blurred.every((s) => (s.left ?? 0) <= -40 && (s.right ?? 0) <= -40)).toBe(true);
    await unmount();
  }
});
