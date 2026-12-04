// client-mobile/__tests__/hoursTrend.test.ts
// The analytics trend chip compared the last two months of a 12-month,
// zero-filled payload, so it always showed Dec vs Nov (2026-12-04 audit
// P1 #6). It must compare this month with the one before it.

import { hoursTrend } from '../lib/hoursTrend';

const year = (hours: Record<number, number>) =>
  Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, '0')}`,
    hours_watched: hours[i + 1] ?? 0,
  }));

it('compares the current month with the one before it', () => {
  expect(hoursTrend(year({ 2: 5, 3: 10, 11: 4 }), new Date(2026, 2, 15))).toEqual({ direction: 'up', label: '100% vs last month' });
});

it('shows nothing in January (December is in last year)', () => {
  expect(hoursTrend(year({ 1: 3, 12: 4 }), new Date(2026, 0, 10))).toBeNull();
});

it('shows nothing when last month had no hours', () => {
  expect(hoursTrend(year({ 3: 10 }), new Date(2026, 2, 15))).toBeNull();
});

it('says flat when the hours match', () => {
  expect(hoursTrend(year({ 2: 5, 3: 5 }), new Date(2026, 2, 15))).toEqual({ direction: 'flat', label: 'flat vs last month' });
});
