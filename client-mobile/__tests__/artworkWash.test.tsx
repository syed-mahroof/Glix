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

it('under a photo: one masked blur band plus the wash, from one w300 image, overscanned', async () => {
  mockThemeName = 'dark';
  await render(<ArtworkWash path="/b.jpg" artHeight={300} washHeight={300} />);
  const layers = blurred();
  // Was 12 flat-opacity strips, whose edges showed as horizontal lines.
  expect(layers).toHaveLength(2);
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

it('the band fades in through a smooth mask: transparent at the top, opaque at the photo edge', async () => {
  mockThemeName = 'dark';
  await render(<ArtworkWash path="/b.jpg" artHeight={300} washHeight={300} />);
  const masks = collect((n) => Array.isArray(n.props?.colors) && n.props!.colors.length === 17);
  expect(masks).toHaveLength(1);
  const alpha = (c: string | number) => (typeof c === 'number' ? ((c >>> 24) & 255) / 255 : Number(/,\s*([\d.]+)\)$/.exec(c)![1]));
  const a = masks[0].props!.colors.map(alpha);
  expect(a[0]).toBe(0);
  expect(a[16]).toBe(1);
  // No flat runs or jumps: every step rises, none by more than 12%.
  for (let i = 1; i < a.length; i++) {
    expect(a[i]).toBeGreaterThan(a[i - 1]);
    expect(a[i] - a[i - 1]).toBeLessThan(0.12);
  }
});

it('the blur band runs under the layer below it, so no hairline shows at its edges', async () => {
  mockThemeName = 'light';
  await render(<ArtworkWash path="/b.jpg" artHeight={262} washHeight={420} />);
  const clips = collect((n) => (n.children ?? []).some((k) => k.props?.blurRadius === 20)).map((n) => StyleSheet.flatten(n.props!.style));
  const below = clips.find((s) => s.top === 262)!;
  const band = StyleSheet.flatten(collect((n) => StyleSheet.flatten(n.props?.style)?.top === 262 - 131)[0].props!.style);
  expect(below).toBeTruthy();
  expect(band.top + band.height).toBeGreaterThan(below.top);
  // And the colour stops before the fade that covers it, so its end cannot show either.
  expect(below.top + below.height).toBeLessThan(262 + 420);
});
