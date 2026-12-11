import React, { useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { Canvas, Fill, Path, RadialGradient, Skia, vec, type SkPath } from '@shopify/react-native-skia';
import {
  useDerivedValue, useFrameCallback, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { contourSegments, INDEX_EVERY } from '../../../lib/terrain/contours';
import { sampleField, type FieldFn } from '../../../lib/terrain/fields';

// Perf-gate knobs (docs/qa/2026-12-11-end-credits-device-checklist.md): step these down in that order.
export const TERRAIN_CELL = 7;
export const TERRAIN_LEVELS = 30;
export const TERRAIN_GLOW = true;

const PAN = 0.75; // phone widths per camera unit (mockup's S)

type Props = {
  /** Must be a 'worklet' function; a plain function crashes on the UI thread. */
  field: FieldFn;
  /** 0 heat ramp + glow, 1 tint-only lines, 2 paper (dark lines on light). */
  look: 0 | 1 | 2;
  tint: string;
  camera: SharedValue<number>;
  paused?: boolean;
};

function hueOf(hex: string): number {
  const n = parseInt(hex.trim().slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

function hsla(h: number, s: number, l: number, a: number): string {
  'worklet';
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return `rgba(${Math.round(f(0) * 255)},${Math.round(f(8) * 255)},${Math.round(f(4) * 255)},${a})`;
}

const HEAT: [number, number[]][] = [[0, [8, 4, 24]], [0.25, [60, 10, 100]], [0.5, [170, 40, 95]], [0.72, [240, 110, 40]], [0.92, [252, 190, 40]], [1.15, [252, 250, 200]]];
function heat(v: number, a: number): string {
  let c = HEAT[HEAT.length - 1][1];
  if (v <= 0) c = HEAT[0][1];
  else for (let i = 1; i < HEAT.length; i++) {
    if (v <= HEAT[i][0]) {
      const [lo, ca] = HEAT[i - 1], [hi, cb] = HEAT[i], k = (v - lo) / (hi - lo);
      c = ca.map((x, j) => x + (cb[j] - x) * k);
      break;
    }
  }
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
}

type Style = { glow: string | null; glowW: number; line: string; w: number };
function levelStyle(look: 0 | 1 | 2, tint: string, li: number): Style {
  const L = 0.04 + li * 0.055, idx = li % INDEX_EVERY === INDEX_EVERY - 1, hue = hueOf(tint);
  if (look === 1) {
    const h = (hue + li * 9) % 360, al = 0.3 + 0.7 * Math.min(1, li / 14);
    return { glow: hsla(h, 95, 60, 0.12 * al), glowW: idx ? 7 : 4, line: hsla(h, 95, idx ? 74 : 63, al), w: idx ? 1.9 : 1 };
  }
  if (look === 0) return { glow: heat(L, 0.16), glowW: idx ? 7 : 4, line: heat(L + 0.2, idx ? 1 : 0.8), w: idx ? 1.7 : 0.9 };
  return { glow: null, glowW: 0, line: idx ? hsla(hue, 55, 38, 1) : 'rgba(80,52,28,.5)', w: idx ? 1.7 : 0.8 };
}

export function TerrainCanvas({ field, look, tint, camera, paused }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const gw = Math.ceil(W / TERRAIN_CELL) + 1, gh = Math.ceil(H / TERRAIN_CELL) + 1;

  // Scratch allocated once per size and reused every frame: grid, segment buffer
  // (worst case 2 segments x 4 floats per cell) and two path sets (double
  // buffered so the shared value always sees a new instance without allocating).
  const pool = useMemo(() => ({
    grid: new Float32Array(gw * gh),
    seg: new Float32Array((gw - 1) * (gh - 1) * 8),
    paths: [0, 1].map(() => Array.from({ length: TERRAIN_LEVELS }, () => Skia.Path.Make())) as SkPath[][],
    i: 0, // buffer flipped on every recompute, so each result is a new instance
  }), [gw, gh]);

  const t = useSharedValue(0);
  const frame = useFrameCallback((info) => {
    t.value += Math.min(info.timeSincePreviousFrame ?? 16, 50) / 1000;
  });
  useEffect(() => { frame.setActive(!paused); }, [paused, frame]);

  const all = useDerivedValue(() => {
    const tt = t.value, s = tt * Math.PI * 1.7;
    const beat = Math.pow(Math.max(0, Math.sin(s)), 14) + 0.6 * Math.pow(Math.max(0, Math.sin(s - 0.45)), 14);
    sampleField(field, gw, gh, tt, pool.grid, TERRAIN_CELL / W, beat, camera.value * PAN);
    pool.i = 1 - pool.i;
    const set = pool.paths[pool.i];
    for (let li = 0; li < TERRAIN_LEVELS; li++) {
      const p = set[li];
      p.reset();
      const segs = contourSegments(pool.grid, gw, gh, 0.04 + li * 0.055, TERRAIN_CELL, pool.seg);
      for (let i = 0; i < segs.length; i += 4) {
        p.moveTo(segs[i], segs[i + 1]);
        p.lineTo(segs[i + 2], segs[i + 3]);
      }
    }
    return set;
  });

  const ground = look === 2 ? ['#f6eedd', '#e9dfc8'] : look === 1 ? [hsla(hueOf(tint), 45, 12, 1), '#060608'] : ['#1a0a30', '#060408'];

  return (
    <Canvas style={{ width: W, height: H }}>
      <Fill>
        <RadialGradient c={vec(W * 0.5, H * 0.6)} r={H * 0.8} colors={ground} />
      </Fill>
      {Array.from({ length: TERRAIN_LEVELS }, (_, li) => (
        <Level key={li} all={all} t={t} li={li} look={look} hue={hueOf(tint)} style={levelStyle(look, tint, li)} />
      ))}
    </Canvas>
  );
}

function Level({ all, t, li, look, hue, style }: { all: SharedValue<SkPath[]>; t: SharedValue<number>; li: number; look: 0 | 1 | 2; hue: number; style: Style }) {
  const path = useDerivedValue(() => all.value[li]);
  // look 1 drifts the tint hue by t*22 (mockup), computed on the UI thread from t
  const idx = li % INDEX_EVERY === INDEX_EVERY - 1, al = 0.3 + 0.7 * Math.min(1, li / 14);
  const line = useDerivedValue(() => (look === 1 ? hsla((hue + li * 9 + t.value * 22) % 360, 95, idx ? 74 : 63, al) : style.line));
  const glow = useDerivedValue(() => (look === 1 ? hsla((hue + li * 9 + t.value * 22) % 360, 95, 60, 0.12 * al) : style.glow ?? 'transparent'));
  return (
    <>
      {TERRAIN_GLOW && style.glow ? (
        <Path path={path} style="stroke" strokeWidth={style.glowW} color={glow} blendMode="plus" />
      ) : null}
      <Path path={path} style="stroke" strokeWidth={style.w} color={line} />
    </>
  );
}
