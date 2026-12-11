// Pure maths for the Terrain edition, ported from the approved mockup
// (docs/prototypes/2026-12-11-end-credits-editions.html). Every function is a
// worklet because TerrainCanvas recomputes on the UI thread.
/** Must be a 'worklet' function; a plain function crashes on the UI thread. */
export type FieldFn = (x: number, y: number, t: number, beat: number) => number;

export function TG(x: number, y: number, cx: number, cy: number, s: number): number {
  'worklet';
  return Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s));
}

export function tnoise(x: number, y: number, t: number): number {
  'worklet';
  return (
    0.5 * Math.sin(3.1 * x + 1.3 * t) * Math.sin(2.7 * y - 0.9 * t) +
    0.3 * Math.sin(5.3 * x - 4.1 * y + 0.7 * t) +
    0.2 * Math.sin(7.9 * y + 2.3 * x - 1.1 * t)
  );
}

export const MONTHS = [22, 18, 30, 26, 34, 28, 31, 40, 36, 58, 48, 41]; // hours per month (412)
export const MMAX = 58;
export const HOURS_PER_UNIT = MMAX / 1.05; // a ring (0.055) is about 3 hours
export const PEAKS5: number[][] = [
  [0.5, 0.62, 61], [0.22, 1.0, 34], [0.48, 1.21, 27], [0.3, 1.45, 19], [0.6, 1.6, 16],
].map(([x, y, h]) => [x, y, h / HOURS_PER_UNIT]);

// One field per card, in units of phone width (x 0..1, y 0..2.15).
export const FIELDS: FieldFn[] = [
  // globe of rings
  (x, y, t, b) => {
    'worklet';
    const r = Math.hypot(x - 0.5, y - 0.72), a = Math.atan2(y - 0.72, x - 0.5);
    return (1 - r / 0.46) * 1.15 * (1 + 0.05 * b) + 0.13 * tnoise(x, y, t) + 0.05 * Math.sin(5 * a + t * 0.8) * Math.min(1, r * 3);
  },
  // 12-month range
  (x, y, t, b) => {
    'worklet';
    let v = 0.04 * tnoise(x, y, t) + 0.1 * TG(x, y, 0.5, 1.17, 0.3);
    for (let i = 0; i < 12; i++) v += (MONTHS[i] / HOURS_PER_UNIT) * (1 + 0.06 * b) * TG(x, y, 0.06 + i * 0.08, 1.17, 0.036);
    return v;
  },
  // one summit
  (x, y, t, b) => {
    'worklet';
    return (61 / HOURS_PER_UNIT) * (1 + 0.06 * b) * TG(x, y, 0.5, 0.84, 0.2) + 0.28 * TG(x, y, 0.14, 1.5, 0.1) + 0.22 * TG(x, y, 0.86, 0.42, 0.09) + 0.06 * tnoise(x, y, t);
  },
  // five peaks
  (x, y, t, b) => {
    'worklet';
    let v = 0.05 * tnoise(x, y, t);
    for (let i = 0; i < PEAKS5.length; i++) v += PEAKS5[i][2] * (1 + 0.06 * b) * TG(x, y, PEAKS5[i][0], PEAKS5[i][1], 0.1);
    return v;
  },
  // closes back into a globe
  (x, y, t, b) => {
    'worklet';
    const r = Math.hypot(x - 0.5, y - 0.62), a = Math.atan2(y - 0.62, x - 0.5);
    return (1 - r / 0.52) * 1.2 * (1 + 0.05 * b) + 0.13 * tnoise(x, y, t) + 0.05 * Math.sin(4 * a - t * 0.7) * Math.min(1, r * 3);
  },
];

/**
 * Samples `f` on a cols x rows lattice: x = x0 + gx*step, y = gy*step (phone-width units).
 * Fills and returns `out` when given (no allocation per frame). Defaults cover
 * the unit square.
 */
export function sampleField(
  f: FieldFn, cols: number, rows: number, t: number,
  out?: Float32Array, step: number = 1 / (cols - 1), beat: number = 0, x0: number = 0,
): Float32Array {
  'worklet';
  const g = out ?? new Float32Array(cols * rows);
  for (let gy = 0, k = 0; gy < rows; gy++) {
    const y = gy * step;
    for (let gx = 0; gx < cols; gx++, k++) g[k] = f(x0 + gx * step, y, t, beat);
  }
  return g;
}
