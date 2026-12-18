import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';
import { monthHours } from '../components/endCredits/terrain/terrainScale';

it('monthHours sums series and movie minutes into rounded hours', () => {
  expect(monthHours(SAMPLE_REVIEW)).toEqual([22, 18, 30, 26, 34, 28, 31, 40, 36, 58, 48, 41]);
});
it('monthHours is null without months', () => {
  expect(monthHours({ ...SAMPLE_REVIEW, months: undefined })).toBeNull();
});
