import type { YearReview } from '../../../store/watchStore';

/** Hours per month Jan..Dec, or null when the review has no month data or every month rounds to 0. */
export function monthHours(r: YearReview): number[] | null {
  if (!r.months?.length) return null;
  const hours = Array.from({ length: 12 }, (_, i) => {
    const m = r.months!.find((x) => x.month === i + 1);
    return m ? Math.round((m.series_minutes + m.movie_minutes) / 60) : 0;
  });
  return hours.some((h) => h > 0) ? hours : null;
}
