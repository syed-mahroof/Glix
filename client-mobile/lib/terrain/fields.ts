// Pure data for the Terrain edition: each card is a Land, a few numbers the GPU shader (lib/terrain/shader.ts) turns
// into six mountain ranges at night. Approved mockup: docs/prototypes/2026-12-18-terrain-night-range.html.
import type { CreditCard } from '../endCredits';
import { monthHours } from '../../components/endCredits/terrain/terrainScale';
import type { YearReview } from '../../store/watchStore';

// Landmark positions in phone widths (x 0..1, y 0..2.16). Cards place their labels from these, with y * yScale.
const CHART_X = 0.06; // the first month and hour; the last sits as far from the right edge
export const MONTH_Y = 1.276, MONTH_H = 0.46;
export const monthX = (i: number) => CHART_X + i * 0.08;
export const HOUR_Y = 1.34, HOUR_H = 0.5;
export const hourX = (h: number) => CHART_X + (h * (1 - 2 * CHART_X)) / 23;
export const PEAK_XY: [number, number][] = [[0.5, 0.62], [0.22, 1.0], [0.48, 1.21], [0.3, 1.45], [0.6, 1.6]];
export const MOVIE_XY: [number, number][] = [[0.2, 0.85], [0.7, 0.98], [0.4, 1.2], [0.78, 1.35], [0.25, 1.55], [0.6, 1.7]];
export const PLATEAU_XY: [number, number][] = [[0.3, 0.75], [0.7, 1.0], [0.35, 1.3], [0.68, 1.58]];
export const ECLIPSE = { y: 1.0, r: 0.28 };

/** Landmarks were placed on a 1 : 2.16 phone. Shorter screens pull them up by this factor so none lands under the keys at the bottom. */
export const yScale = (w: number, h: number) => Math.min(1, h / w / 2.16);
/** The tallest month's height: MONTH_H, or less when the title (which ends at `headBottom` points) needs the room above its pin. */
export const monthHeight = (headBottom: number, w: number, k: number) => Math.max(0.1, Math.min(MONTH_H, MONTH_Y - 0.07 - (headBottom + 15) / (w * k)));

export const RANGES = 6;
export interface Land {
  /** Exactly RANGES, far to near: y, roughness, frequency, seed, summit x, width, flat top, brightness. Width 0 is an open skyline, else one mountain with its summit on (x, y). */
  ranges: number[][];
  /** Dawn 0-1, dawn x, eclipse radius (0: none), eclipse y. */
  light: number[];
  /** One range's skyline as a chart: `values` (0-1) at even steps from x `first` to 1 - `first`, `height` tall above its y. */
  chart?: { range: number; first: number; height: number; values: number[] };
}

const open = (y: number, rough: number, freq: number, seed: number, power: number) => [y, rough, freq, seed, 0, 0, 0, power];
const peak = (x: number, y: number, width: number, seed: number, power: number, flat = 0, rough = 0.1) => [y, rough, 7, seed, x, width, flat, power];
/** Quiet hills behind a card that has fewer mountains than ranges. */
const QUIET = [open(0.94, 0.12, 3.2, 91, 0.2), open(1.06, 0.1, 3.6, 92, 0.2), open(1.2, 0.1, 4, 93, 0.18), open(1.36, 0.08, 3.4, 94, 0.16), open(1.52, 0.08, 3.8, 95, 0.14), open(1.68, 0.06, 4.2, 96, 0.12)];
const NONE = open(9, 0, 1, 0, 0);
const behind = (near: number[][]) => [...QUIET.slice(0, RANGES - near.length), ...near];
const infront = (far: number[][]) => [...far, ...new Array(RANGES - far.length).fill(NONE)];

/** One land per card kind, built from the review. `monthH` is the tallest month's height (monthHeight). */
export const LANDS: Record<CreditCard, (r: YearReview, monthH?: number) => Land> = {
  intro: () => ({ ranges: infront([open(0.5, 0.17, 3, 1, 0.42), open(0.66, 0.17, 3.4, 2, 0.62), open(0.82, 0.15, 3.1, 3, 0.95), open(0.98, 0.12, 4, 4, 0.6), open(1.16, 0.1, 4.4, 5, 0.34)]), light: [0.1, 0.75, 0, 0] }),
  time: (r, monthH = MONTH_H) => {
    const h = monthHours(r), light = [0.16, 0.2, 0, 0];
    if (!h) return { ranges: QUIET, light };
    const top = Math.max(1, ...h);
    return {
      ranges: infront([open(0.98, 0.12, 3.4, 6, 0.22), open(1.1, 0.1, 4, 7, 0.28), open(MONTH_Y, 0.05, 16, 8, 1), open(1.62, 0.07, 4, 9, 0.16)]), light,
      chart: { range: 2, first: CHART_X, height: monthH, values: h.map((v) => v / top) },
    };
  },
  topShow: () => ({ ranges: infront([open(0.88, 0.13, 3.2, 11, 0.26), open(1.04, 0.1, 4, 12, 0.36), peak(0.5, 0.43, 0.52, 13, 1.15, 0, 0.13), open(1.34, 0.1, 3.6, 14, 0.34)]), light: [0.22, 0.5, 0, 0] }),
  topShows: (r) => {
    const s = (r.watched_shows ?? []).slice(0, PEAK_XY.length), top = Math.max(1, ...s.map((t) => t.minutes_watched));
    return { ranges: behind(s.map((t, i) => peak(...PEAK_XY[i], 0.15 + (0.22 * t.minutes_watched) / top, 20 + i, 0.55 + (0.6 * t.minutes_watched) / top))), light: [0.26, 0.8, 0, 0] };
  },
  movies: (r) => {
    const m = (r.watched_movies ?? []).slice(0, MOVIE_XY.length), top = Math.max(1, ...m.map((t) => t.minutes_watched));
    return { ranges: behind(m.map((t, i) => peak(...MOVIE_XY[i], 0.11 + (0.1 * t.minutes_watched) / top, 30 + i, 0.55 + (0.5 * t.minutes_watched) / top, 0, 0.09))), light: [0.32, 0.3, 0, 0] };
  },
  bigScreen: () => ({ ranges: infront([open(1.28, 0.1, 3.2, 41, 0.5), open(1.42, 0.1, 3.8, 42, 0.42), open(1.58, 0.08, 4.2, 43, 0.22)]), light: [0.12, 0.5, ECLIPSE.r, ECLIPSE.y] }),
  taste: (r) => {
    const g = r.top_genres.slice(0, PLATEAU_XY.length), top = Math.max(1, ...g.map((x) => x.count));
    return { ranges: behind(g.map((x, i) => peak(...PLATEAU_XY[i], 0.1, 50 + i, 0.5 + (0.55 * x.count) / top, 0.05 + (0.13 * x.count) / top, 0.05))), light: [0.42, 0.7, 0, 0] };
  },
  rhythm: (r) => {
    const hc = r.hour_counts?.length === 24 ? r.hour_counts : [], top = Math.max(0, ...hc), light = [0.5, 0.48, 0, 0];
    if (!top) return { ranges: QUIET, light };
    return {
      ranges: infront([open(0.98, 0.1, 3.4, 61, 0.2), open(1.1, 0.09, 4, 62, 0.26), open(HOUR_Y, 0.04, 22, 63, 1), open(1.66, 0.06, 4, 64, 0.14)]), light,
      chart: { range: 2, first: CHART_X, height: HOUR_H, values: hc.map((n) => n / top) },
    };
  },
  type: () => ({ ranges: infront([open(0.46, 0.16, 2.6, 71, 0.45), open(0.62, 0.18, 3, 72, 0.8), open(0.8, 0.16, 3.3, 73, 1), open(0.99, 0.12, 4, 74, 0.5), open(1.18, 0.1, 4.4, 75, 0.3)]), light: [0.62, 0.3, 0, 0] }),
  finale: () => ({ ranges: infront([open(0.93, 0.1, 2.8, 81, 0.5), open(1.12, 0.15, 3.2, 82, 1), open(1.3, 0.12, 3.6, 83, 0.7), open(1.5, 0.1, 4, 84, 0.4), open(1.7, 0.08, 4.4, 85, 0.25)]), light: [1, 0.5, 0, 0] }),
};
