// Pure maths for the Terrain edition, ported from the approved mockup
// (docs/prototypes/2026-12-11-end-credits-editions.html). Every function is a
// worklet because TerrainCanvas recomputes on the UI thread.
import type { CreditCard } from '../endCredits';
import { hoursPerUnit, monthHours, scaleMax } from '../../components/endCredits/terrain/terrainScale';
import type { YearReview } from '../../store/watchStore';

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

/** Phone widths of world pan per camera unit (matches TerrainCanvas). */
export const PAN = 0.75;
// Landmark positions in phone-width units (x 0..1, y 0..2.15). Cards place their labels from these.
export const GLOBE_INTRO = { x: 0.5, y: 0.72 };
export const MONTH_Y = 1.17;
export const monthX = (i: number) => 0.06 + i * 0.08;
export const SUMMIT = { x: 0.5, y: 0.84 };
export const PEAK_XY: [number, number][] = [[0.5, 0.62], [0.22, 1.0], [0.48, 1.21], [0.3, 1.45], [0.6, 1.6]];
export const MOVIE_XY: [number, number][] = [[0.2, 0.85], [0.7, 0.95], [0.4, 1.2], [0.78, 1.35], [0.25, 1.55], [0.6, 1.7]];
export const CRATER = { x: 0.5, y: 1.0, r: 0.28 };
export const PLATEAU_XY: [number, number][] = [[0.3, 0.75], [0.7, 1.0], [0.35, 1.3], [0.68, 1.58]];
export const RHYTHM = { x: 0.5, y: 1.0, r: 0.3 };

function globe(cy: number, R: number, amp: number, lobes: number, dir: number, rip = 0.05): FieldFn {
  return (x, y, t, b) => {
    'worklet';
    const r = Math.hypot(x - 0.5, y - cy), a = Math.atan2(y - cy, x - 0.5);
    return (1 - r / R) * amp * (1 + 0.05 * b) + 0.13 * tnoise(x, y, t) + rip * Math.sin(lobes * a + dir * t) * Math.min(1, r * 3);
  };
}
/** Sum of gaussian peaks (x, y, height in units, spread). */
function peaks(pts: number[][], noise: number, extra?: FieldFn): FieldFn {
  return (x, y, t, b) => {
    'worklet';
    let v = noise * tnoise(x, y, t) + (extra ? extra(x, y, t, b) : 0);
    for (let i = 0; i < pts.length; i++) v += pts[i][2] * (1 + 0.06 * b) * TG(x, y, pts[i][0], pts[i][1], pts[i][3]);
    return v;
  };
}

const hoursOf = (r: YearReview, i: number) => ((r.watched_shows ?? [])[i]?.minutes_watched ?? 0) / 60;

/** One field per card kind, built from the review. All heights share one scale (terrainScale). */
export const FIELDS: Record<CreditCard, (r: YearReview) => FieldFn> = {
  intro: () => globe(0.72, 0.46, 1.15, 5, 0.8),
  finale: () => globe(0.62, 0.52, 1.2, 4, -0.7),
  type: () => globe(0.72, 0.5, 1.2, 7, 0.9, 0.1),
  time: (r) => {
    const u = hoursPerUnit(scaleMax(r)), h = monthHours(r) ?? [];
    return peaks(h.map((v, i) => [monthX(i), MONTH_Y, v / u, 0.036]), 0.04, (x, y) => { 'worklet'; return 0.1 * TG(x, y, 0.5, MONTH_Y, 0.3); });
  },
  topShow: (r) => {
    const u = hoursPerUnit(scaleMax(r));
    return peaks([[SUMMIT.x, SUMMIT.y, hoursOf(r, 0) / u, 0.2], [0.14, 1.5, 0.28, 0.1], [0.86, 0.42, 0.22, 0.09]], 0.06);
  },
  topShows: (r) => {
    const u = hoursPerUnit(scaleMax(r));
    return peaks(PEAK_XY.map(([x, y], i) => [x, y, hoursOf(r, i) / u, 0.1]), 0.05);
  },
  movies: (r) => {
    const u = hoursPerUnit(scaleMax(r)), m = (r.watched_movies ?? []).slice(0, MOVIE_XY.length);
    return peaks(m.map((t, i) => [MOVIE_XY[i][0], MOVIE_XY[i][1], Math.min(0.9, Math.max(0.25, (t.minutes_watched / 60) / u)), 0.06]), 0.04);
  },
  bigScreen: () => (x, y, t, b) => {
    'worklet';
    const d = (Math.hypot(x - CRATER.x, y - CRATER.y) - CRATER.r) / 0.07;
    return 0.9 * (1 + 0.06 * b) * Math.exp(-d * d) + 0.06 * tnoise(x, y, t);
  },
  taste: (r) => {
    const g = r.top_genres.slice(0, PLATEAU_XY.length), top = Math.max(1, ...g.map((x) => x.count));
    const pl = g.map((x, i) => [PLATEAU_XY[i][0], PLATEAU_XY[i][1], 0.25 + 0.55 * (x.count / top), 0.1 + 0.08 * (x.count / top)]);
    return (x, y, t, b) => {
      'worklet';
      let v = 0.05 * tnoise(x, y, t);
      for (let i = 0; i < pl.length; i++) v += pl[i][2] * (1 + 0.04 * b) * Math.exp(-Math.pow(Math.hypot(x - pl[i][0], y - pl[i][1]) / pl[i][3], 4));
      return v;
    };
  },
  rhythm: (r) => {
    const hc = r.hour_counts?.length === 24 ? r.hour_counts : new Array(24).fill(0), top = Math.max(1, ...hc);
    return (x, y, t, b) => {
      'worklet';
      const d = (Math.hypot(x - RHYTHM.x, y - RHYTHM.y) - RHYTHM.r) / 0.07;
      const k = (((Math.atan2(y - RHYTHM.y, x - RHYTHM.x) + Math.PI) / (2 * Math.PI)) * 24) % 24, k0 = Math.floor(k) % 24, f = k - Math.floor(k);
      const c = (hc[k0] * (1 - f) + hc[(k0 + 1) % 24] * f) / top;
      return (0.15 + 0.75 * c) * (1 + 0.06 * b) * Math.exp(-d * d) + 0.06 * tnoise(x, y, t);
    };
  },
};

/** The hour (0-23) with the most watches, as the angle's bump on the rhythm ring. */
export const rhythmHourXY = (hour: number): [number, number] => {
  const a = ((hour + 0.5) / 24) * 2 * Math.PI - Math.PI;
  return [RHYTHM.x + RHYTHM.r * Math.cos(a), RHYTHM.y + RHYTHM.r * Math.sin(a)];
};

/**
 * One continuous map: card i lives at world x = i * PAN, so TerrainCanvas's own
 * pan (camera * PAN) brings it on screen. Blends card floor(cam) and ceil(cam).
 * `fns` is sparse: only mounted cards have a field.
 */
export function composite(camera: { value: number }, fns: (FieldFn | undefined)[]): FieldFn {
  return (x, y, t, b) => {
    'worklet';
    const n = fns.length, c = Math.max(0, Math.min(n - 1, camera.value)), i0 = Math.floor(c), fr = c - i0, i1 = Math.min(n - 1, i0 + 1);
    const f0 = fns[i0], f1 = fns[i1];
    if (!f0 || !f1) return 0;
    return (1 - fr) * f0(x - i0 * PAN, y, t, b) + (fr > 0 ? fr * f1(x - i1 * PAN, y, t, b) : 0);
  };
}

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
