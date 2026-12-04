// client-mobile/lib/hoursTrend.ts
// Trend verdict on hours watched vs. the previous month, for the analytics
// TrendChip. Reuses the Monthly Summary payload (12 zero-filled months).

export type HoursTrend = { direction: 'up' | 'down' | 'flat'; label: string } | null;

export function hoursTrend(months: { month: string; hours_watched: number }[], now: Date = new Date()): HoursTrend {
  // Months by local date. In January, last month is in last year's payload,
  // which isn't loaded here, so no chip.
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const last = months.find((m) => m.month === key(now));
  const prev = months.find((m) => m.month === key(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  if (!last || !prev?.hours_watched) return null;
  const pct = Math.round(((last.hours_watched - prev.hours_watched) / prev.hours_watched) * 100);
  if (pct === 0) return { direction: 'flat', label: 'flat vs last month' };
  return { direction: pct > 0 ? 'up' : 'down', label: `${Math.abs(pct)}% vs last month` };
}
