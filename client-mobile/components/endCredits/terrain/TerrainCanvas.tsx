import React, { useEffect } from 'react';
import { PixelRatio, useWindowDimensions } from 'react-native';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { blendAt, TERRAIN_SKSL, type PackedLand } from '../../../lib/terrain/shader';

const effect = Skia.RuntimeEffect.Make(TERRAIN_SKSL);

type Props = {
  /** One packed land per card, in card order. */
  lands: PackedLand[];
  /** 0 heat ramp + glow, 1 tint-only lines, 2 paper (dark lines on light). */
  look: 0 | 1 | 2;
  tint: string;
  camera: SharedValue<number>;
  paused?: boolean;
};

const rgb = (hex: string) => { const n = parseInt(hex.trim().slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
function hueOf(hex: string): number {
  const [r, g, b] = rgb(hex);
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
function hsl(h: number, s: number, l: number): number[] {
  const k = (n: number) => (n + h / 30) % 12, f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

/** The live contour map. The GPU draws it (lib/terrain/shader.ts); this only feeds it time and the camera. */
export function TerrainCanvas({ lands, look, tint, camera, paused }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const px = 1 / PixelRatio.get(), hue = hueOf(tint);
  const [inner, outer] = look === 2 ? ['#f6eedd', '#e9dfc8'].map(rgb) : look === 1 ? [hsl(hue, 0.45, 0.12), rgb('#060608')] : ['#1a0a30', '#060408'].map(rgb);

  const t = useSharedValue(0);
  const frame = useFrameCallback((info) => {
    t.value += Math.min(info.timeSincePreviousFrame ?? 16, 50) / 1000;
  }, false);
  useEffect(() => { frame.setActive(!paused); }, [paused, frame]);

  const uniforms = useDerivedValue(() => {
    const s = t.value * Math.PI * 1.7;
    const beat = Math.pow(Math.max(0, Math.sin(s)), 14) + 0.6 * Math.pow(Math.max(0, Math.sin(s - 0.45)), 14);
    const at = blendAt(camera.value, lands.length), a = lands[at.a], b = lands[at.b];
    return {
      uSize: [W, H], uPx: px, uView: [at.shift, at.mix, t.value, beat], uLook: [look, hue], uIn: inner, uOut: outer,
      aP0: a.P0, aP1: a.P1, aP2: a.P2, aH0: a.H0, aH1: a.H1, aM: a.M, aG: a.G, aQ: a.Q,
      bP0: b.P0, bP1: b.P1, bP2: b.P2, bH0: b.H0, bH1: b.H1, bM: b.M, bG: b.G, bQ: b.Q,
    };
  }, [lands, look, hue, W, H]);

  return (
    <Canvas style={{ width: W, height: H }}>
      {effect ? <Fill><Shader source={effect} uniforms={uniforms} /></Fill> : null}
    </Canvas>
  );
}
