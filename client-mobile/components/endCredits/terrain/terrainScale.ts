// One height scale per user for every Terrain card: the biggest month maps to
// the top contour level, so a ring means the same hours everywhere.
import type { YearReview } from '../../../store/watchStore';

export const hoursPerUnit = (maxMonthHours: number): number => maxMonthHours / 1.05;
/** A contour ring is 0.055 of a unit. */
export const hoursPerRing = (maxMonthHours: number): number => hoursPerUnit(maxMonthHours) * 0.055;

/** Hours per month Jan..Dec, or null when the review has no month data. */
export function monthHours(r: YearReview): number[] | null {
  if (!r.months?.length) return null;
  return Array.from({ length: 12 }, (_, i) => {
    const m = r.months!.find((x) => x.month === i + 1);
    return m ? Math.round((m.series_minutes + m.movie_minutes) / 60) : 0;
  });
}

/** The scale's anchor: the biggest month, or (no month data) a plain twelfth of the year, at least 1 h. */
export function scaleMax(r: YearReview): number {
  const m = monthHours(r);
  return Math.max(1, m ? Math.max(...m) : Math.round((r.hours_watched || 0) / 6));
}
