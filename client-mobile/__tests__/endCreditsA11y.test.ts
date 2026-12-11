import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import type { CreditCard } from '../lib/endCredits';
import { cardLabel } from '../lib/endCreditsA11y';

const KINDS: CreditCard[] = ['intro', 'time', 'topShow', 'topShows', 'movies', 'bigScreen', 'taste', 'rhythm', 'type', 'finale'];

it('time label states hours and days', () => {
  const t = cardLabel('time', SAMPLE_REVIEW);
  expect(t).toContain('412 hours');
  expect(t).toContain('17 days and 4 hours');
});
it('rhythm label for the worst case is clean', () => {
  const t = cardLabel('rhythm', WORST_CASE_REVIEW);
  expect(t.length).toBeGreaterThan(0);
  expect(t).not.toMatch(/undefined|NaN|null/);
});
it.each(KINDS)('%s label is clean for both fixtures', (k) => {
  for (const r of [SAMPLE_REVIEW, WORST_CASE_REVIEW]) {
    const t = cardLabel(k, r);
    expect(t.length).toBeGreaterThan(0);
    expect(t).not.toMatch(/undefined|NaN|null/);
  }
});
