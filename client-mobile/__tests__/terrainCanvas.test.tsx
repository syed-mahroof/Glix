import React from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

jest.mock('@shopify/react-native-skia', () => {
  const { View } = require('react-native'), { createElement } = require('react');
  return {
    Canvas: (p: any) => createElement(View, { testID: 'canvas', ...p }), Fill: View, vec: (x: number, y: number) => ({ x, y }),
    Shader: () => null, LinearGradient: (p: any) => createElement(View, { testID: 'gradient', ...p }),
    Skia: { RuntimeEffect: { Make: () => { throw new Error('Error in sksl'); } } },
  };
});

jest.mock('lucide-react-native', () => ({ X: () => null, Share2: () => null, Pause: () => null, Play: () => null }));
jest.mock('expo-sharing', () => ({}));
jest.mock('react-native-view-shot', () => ({}));

import { TerrainCanvas } from '../components/endCredits/terrain/TerrainCanvas';
import { TerrainArt } from '../components/endCredits/terrain/TerrainShare';
import { RANGE_COLORS } from '../components/endCredits/terrain/terrainLook';
import { palFor } from '../components/endCredits/terrain/terrainUi';
import { ShareStage } from '../components/endCredits/shareKit';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';
import { LANDS } from '../lib/terrain/fields';
import { packLand } from '../lib/terrain/shader';

it.each([0, 2] as const)('look %i: a phone that cannot build the shader gets a gradient in the look\'s colours', async (look) => {
  await render(<TerrainCanvas lands={[packLand(LANDS.intro(SAMPLE_REVIEW))]} look={look} camera={{ value: 0 } as any} />);
  expect(screen.getByTestId('gradient', { includeHiddenElements: true }).props.colors).toEqual([RANGE_COLORS[look][0], RANGE_COLORS[look][0], RANGE_COLORS[look][1]]);
});

it('share image: the mountains are drawn at the picture\'s own size, because Android\'s capture misplaces a scaled view', async () => {
  jest.spyOn(PixelRatio, 'get').mockReturnValue(3.75);
  await render(<ShareStage r={SAMPLE_REVIEW} top={60} bottom={100}><TerrainArt r={SAMPLE_REVIEW} look={0} pal={palFor(0)} /></ShareStage>);
  let scale = 1, node: any = screen.getByTestId('canvas', { includeHiddenElements: true });
  expect(StyleSheet.flatten(node.props.style)).toMatchObject({ width: 360, height: 640 });
  // Only views inside the captured one count: the capture never looks above it.
  for (; node.props.testID !== 'share-art'; node = node.parent) for (const t of (StyleSheet.flatten(node.props.style) as any)?.transform ?? []) scale *= t.scale ?? 1;
  expect(scale).toBe(1);
});
