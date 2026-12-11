// Pure data for the Terrain edition, ported from the approved mockup
// (docs/prototypes/2026-12-11-end-credits-editions.html). Each card is a Land:
// a few numbers the GPU shader (lib/terrain/shader.ts) turns into a contour map.
import type { CreditCard } from '../endCredits';
import { hoursPerUnit, monthHours, scaleMax } from '../../components/endCredits/terrain/terrainScale';
import type { YearReview } from '../../store/watchStore';

/** Phone widths of world pan per camera unit. */
export const PAN = 0.75;
// Landmark positions in phone-width units (x 0..1, y 0..2.16). Cards place their labels from these, with y * yScale.
export const MONTH_Y = 1.17;
export const monthX = (i: number) => 0.06 + i * 0.08;
export const SUMMIT = { x: 0.5, y: 0.84 };
export const PEAK_XY: [number, number][] = [[0.5, 0.62], [0.22, 1.0], [0.48, 1.21], [0.3, 1.45], [0.6, 1.6]];
export const MOVIE_XY: [number, number][] = [[0.2, 0.85], [0.7, 0.98], [0.4, 1.2], [0.78, 1.35], [0.25, 1.55], [0.6, 1.7]];
export const CRATER = { x: 0.5, y: 1.0, r: 0.28 };
export const PLATEAU_XY: [number, number][] = [[0.3, 0.75], [0.7, 1.0], [0.35, 1.3], [0.68, 1.58]];
export const RHYTHM = { x: 0.5, y: 1.0, r: 0.3 };

/** Landmarks were placed on a 1 : 2.16 phone. Shorter screens pull them up by this factor so none lands under the keys at the bottom. */
export const yScale = (w: number, h: number) => Math.min(1, h / w / 2.16);

export const MAX_PEAKS = 12;
export interface Land {
  /** Peaks: x, y, height, spread. At most MAX_PEAKS. `flat` makes them flat-topped plateaus. */
  pts?: number[][]; flat?: boolean;
  noise: number;
  /** How much the heartbeat swells the land. */
  beat: number;
  /** A low wide rise under the month range. */
  hump?: number; humpY?: number;
  globe?: { cy: number; R: number; amp: number; lobes: number; dir: number; rip: number };
  /** A ridge circle; `hours` is its height at each of 24 angles. */
  ring?: { x: number; y: number; r: number; hours: number[] };
}

const globe = (cy: number, R: number, amp: number, lobes: number, dir: number, rip = 0.05): Land => ({ noise: 0.13, beat: 0.05, globe: { cy, R, amp, lobes, dir, rip } });
const hoursOf = (r: YearReview, i: number) => ((r.watched_shows ?? [])[i]?.minutes_watched ?? 0) / 60;

/** One land per card kind, built from the review. All heights share one scale (terrainScale). `k` is yScale. */
export const LANDS: Record<CreditCard, (r: YearReview, k: number) => Land> = {
  intro: (_, k) => globe(0.72 * k, 0.46, 1.15, 5, 0.8),
  finale: (_, k) => globe(0.62 * k, 0.52, 1.2, 4, -0.7),
  type: (_, k) => globe(0.72 * k, 0.5, 1.2, 7, 0.9, 0.1),
  time: (r, k) => {
    const u = hoursPerUnit(scaleMax(r)), h = monthHours(r) ?? [];
    return { noise: 0.04, beat: 0.06, hump: 0.1, humpY: MONTH_Y * k, pts: h.map((v, i) => [monthX(i), MONTH_Y * k, v / u, 0.036]) };
  },
  topShow: (r, k) => ({ noise: 0.06, beat: 0.06, pts: [[SUMMIT.x, SUMMIT.y * k, hoursOf(r, 0) / hoursPerUnit(scaleMax(r)), 0.2], [0.14, 1.5 * k, 0.28, 0.1], [0.86, 0.42 * k, 0.22, 0.09]] }),
  topShows: (r, k) => ({ noise: 0.05, beat: 0.06, pts: PEAK_XY.map(([x, y], i) => [x, y * k, hoursOf(r, i) / hoursPerUnit(scaleMax(r)), 0.1]) }),
  movies: (r, k) => ({
    noise: 0.04, beat: 0.06,
    pts: (r.watched_movies ?? []).slice(0, MOVIE_XY.length).map((t, i) => [MOVIE_XY[i][0], MOVIE_XY[i][1] * k, Math.min(0.9, Math.max(0.25, (t.minutes_watched / 60) / hoursPerUnit(scaleMax(r)))), 0.06]),
  }),
  bigScreen: (_, k) => ({ noise: 0.06, beat: 0.06, ring: { x: CRATER.x, y: CRATER.y * k, r: CRATER.r, hours: new Array(24).fill(0.9) } }),
  taste: (r, k) => {
    const g = r.top_genres.slice(0, PLATEAU_XY.length), top = Math.max(1, ...g.map((x) => x.count));
    return { noise: 0.05, beat: 0.04, flat: true, pts: g.map((x, i) => [PLATEAU_XY[i][0], PLATEAU_XY[i][1] * k, 0.25 + 0.55 * (x.count / top), 0.1 + 0.08 * (x.count / top)]) };
  },
  rhythm: (r, k) => {
    const hc = r.hour_counts?.length === 24 ? r.hour_counts : new Array(24).fill(0), top = Math.max(1, ...hc);
    return { noise: 0.06, beat: 0.06, ring: { x: RHYTHM.x, y: RHYTHM.y * k, r: RHYTHM.r, hours: hc.map((n) => 0.15 + 0.75 * (n / top)) } };
  },
};

/** The hour (0-23) with the most watches, as the angle's bump on the rhythm ring. */
export const rhythmHourXY = (hour: number, k = 1): [number, number] => {
  const a = ((hour + 0.5) / 24) * 2 * Math.PI - Math.PI;
  return [RHYTHM.x + RHYTHM.r * Math.cos(a), RHYTHM.y * k + RHYTHM.r * Math.sin(a)];
};
