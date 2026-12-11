import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';
import { hoursPerRing, hoursPerUnit, monthHours } from '../components/endCredits/terrain/terrainScale';

it('a ring of the biggest month (58 h) is about 3 h', () => {
  expect(Math.round(hoursPerRing(58))).toBe(3);
  expect(hoursPerUnit(58)).toBeCloseTo(58 / 1.05);
});
it('monthHours sums series and movie minutes into rounded hours', () => {
  expect(monthHours(SAMPLE_REVIEW)).toEqual([22, 18, 30, 26, 34, 28, 31, 40, 36, 58, 48, 41]);
});
it('monthHours is null without months', () => {
  expect(monthHours({ ...SAMPLE_REVIEW, months: undefined })).toBeNull();
});
