let mockThemeName: 'dark' | 'light' = 'dark';
jest.mock('../lib/theme', () => ({
  withAlpha: jest.requireActual('../lib/theme').withAlpha,
  useAppTheme: () => ({
    theme: { name: mockThemeName, colors: { bg: mockThemeName === 'dark' ? '#000000' : '#EDEEEA' } },
  }),
}));

import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import ArtworkWash from '../components/ArtworkWash';

type Node = { type?: string; props?: Record<string, any>; children?: Node[] };

function collect(pred: (n: Node) => boolean): Node[] {
  const out: Node[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const node = n as Node;
    if (pred(node)) out.push(node);
    node.children?.forEach(walk);
  };
  walk(screen.toJSON());
  return out;
}
const blurred = () => collect((n) => n.props?.blurRadius === 20);

it('renders nothing without artwork', async () => {
  await render(<ArtworkWash path={null} artHeight={300} washHeight={300} />);
  expect(screen.toJSON()).toBeNull();
});

it('under a photo: 12-strip blur band plus the wash, from one w300 image, overscanned', async () => {
  mockThemeName = 'dark';
  await render(<ArtworkWash path="/b.jpg" artHeight={300} washHeight={300} />);
  const layers = blurred();
  expect(layers).toHaveLength(13);
  for (const l of layers) {
    const src = l.props!.source;
    expect((Array.isArray(src) ? src[0] : src).uri).toBe('https://image.tmdb.org/t/p/w300/b.jpg');
    const style = StyleSheet.flatten(l.props!.style);
    expect(style.left).toBeLessThanOrEqual(-40);
    expect(style.right).toBeLessThanOrEqual(-40);
  }
});

it('poster-only: one layer, and a page-colour floor at the top keeps header text readable', async () => {
  for (const [name, floor] of [['dark', 0.3], ['light', 0.45]] as const) {
    mockThemeName = name;
    const { unmount } = await render(<ArtworkWash path="/p.jpg" artHeight={0} washHeight={460} />);
    expect(blurred()).toHaveLength(1);
    const fades = collect((n) => Array.isArray(n.props?.colors) && n.props!.colors.length === 8);
    expect(fades).toHaveLength(1);
    // The gradient mock may hand colours over processed (ARGB ints).
    const first = fades[0].props!.colors[0];
    const firstAlpha = typeof first === 'number'
      ? ((first >>> 24) & 255) / 255
      : Number(/,([\d.]+)\)$/.exec(first)![1]);
    // dark fade starts at 0.14, light at 0 — both lifted to at least the floor.
    expect(firstAlpha).toBeGreaterThanOrEqual(floor);
    await unmount();
  }
});
