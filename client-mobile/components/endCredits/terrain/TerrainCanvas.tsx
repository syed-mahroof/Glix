import React, { useEffect } from 'react';
import { PixelRatio, useWindowDimensions, View } from 'react-native';
import { Canvas, Fill, LinearGradient, Shader, Skia, vec } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { yScale } from '../../../lib/terrain/fields';
import { blendAt, TERRAIN_SKSL, type PackedLand } from '../../../lib/terrain/shader';
import { RANGE_COLORS } from './terrainLook';

// The native Make throws when a phone can't build the shader; the card then shows a plain gradient.
const effect = (() => { try { return Skia.RuntimeEffect.Make(TERRAIN_SKSL); } catch { return null; } })();

type Props = {
  /** One packed land per card, in card order. */
  lands: PackedLand[];
  look: 0 | 1 | 2;
  camera: SharedValue<number>;
  /** Where the held finger is (0-1 across) and how brightly the crests there glow (0-1). */
  finger?: SharedValue<number>;
  glow?: SharedValue<number>;
  paused?: boolean;
  /** Reduce Motion and the share image: the finished picture, with no rise or drift. */
  still?: boolean;
  /** Pixels drawn per point, at most. More is sharper and slower. */
  density?: number;
  /** The drawing's size in points; the window when left out. */
  size?: { width: number; height: number };
};

const RISE = 1.8, STEP = 0.03; // seconds: the ranges rise once, then the drift moves 30 times a second (just under two 60 Hz frames, so timing jitter never costs a third)
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/** The mountains. The GPU draws them (lib/terrain/shader.ts); this only feeds it time, the camera and the finger. */
export function TerrainCanvas({ lands, look, camera, finger, glow, paused, still, density = 2, size }: Props) {
  const win = useWindowDimensions(), { width: W, height: H } = size ?? win;
  const s = Math.min(1, density / PixelRatio.get()), w = W * s, h = H * s, px = 1 / PixelRatio.get(), k = yScale(W, H);
  const colors = RANGE_COLORS[look];
  const [c0, c1, c2, c3, c4, c5] = colors.map(rgb);

  const t = useSharedValue(0), due = useSharedValue(0);
  const frame = useFrameCallback((info) => {
    due.value += Math.min(info.timeSincePreviousFrame ?? 16, 50) / 1000;
    if (t.value > RISE && due.value < STEP) return;
    t.value += due.value;
    due.value = 0;
  }, false);
  useEffect(() => { frame.setActive(!paused && !still); }, [paused, still, frame]);

  const uniforms = useDerivedValue(() => {
    const at = blendAt(camera.value, lands.length), a = lands[at.a], b = lands[at.b];
    const rise = still ? 1 : 1 - Math.pow(1 - Math.min(1, t.value / RISE), 3);
    return {
      uSize: [w, k, px], uView: [at.shift, at.mix, t.value, rise], uTouch: [finger?.value ?? 0, glow?.value ?? 0, look],
      uC0: c0, uC1: c1, uC2: c2, uC3: c3, uC4: c4, uC5: c5,
      aP0: a.P0, aP1: a.P1, aP2: a.P2, aH0: a.H0, aH1: a.H1, aG: a.G, aM: a.M,
      bP0: b.P0, bP1: b.P1, bP2: b.P2, bH0: b.H0, bH1: b.H1, bG: b.G, bM: b.M,
    };
  }, [lands, look, w, k, px, still]);

  return (
    <View style={{ width: W, height: H, overflow: 'hidden', backgroundColor: colors[0] }}>
      <Canvas style={{ width: w, height: h, transform: [{ scale: 1 / s }], transformOrigin: 'top left' }}>
        <Fill>{effect ? <Shader source={effect} uniforms={uniforms} /> : <LinearGradient start={vec(0, 0)} end={vec(0, h)} colors={[colors[0], colors[0], colors[1]]} />}</Fill>
      </Canvas>
    </View>
  );
}
