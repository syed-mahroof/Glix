import { previewOverride } from '../lib/endCreditsPreview';
import { endCreditsUnlocked } from '../lib/endCredits';

describe('previewOverride', () => {
  it('is null when not allowed', () => {
    expect(previewOverride({ edition: 'terrain', look: '2' }, false)).toBeNull();
  });
  it('parses edition, look and sample when allowed', () => {
    expect(previewOverride({ edition: 'terrain', look: '2' }, true)).toEqual({ edition: 'terrain', look: 2, sample: null });
    expect(previewOverride({ sample: 'worst' }, true)?.sample).toBe('worst');
    expect(previewOverride({ sample: '1' }, true)?.sample).toBe('full');
  });
  it('drops an unknown edition or look', () => {
    expect(previewOverride({ edition: 'nope' }, true)?.edition).toBeUndefined();
    expect(previewOverride({ edition: 'terrain', look: '9' }, true)?.look).toBeUndefined();
  });
  it('is null when nothing is set', () => {
    expect(previewOverride({}, true)).toBeNull();
  });
});

describe('endCreditsUnlocked', () => {
  const at = (y: number, m: number, d: number) => new Date(y, m - 1, d);
  it('finished years are always open', () => {
    expect(endCreditsUnlocked(2026, at(2027, 7, 1))).toBe(true);
  });
  it('the current year is locked before Dec 1', () => {
    expect(endCreditsUnlocked(2027, at(2027, 7, 1))).toBe(false);
    expect(endCreditsUnlocked(2027, at(2027, 11, 30))).toBe(false);
  });
  it('opens on Dec 1 and stays open into Jan 15', () => {
    expect(endCreditsUnlocked(2027, at(2027, 12, 1))).toBe(true);
    expect(endCreditsUnlocked(2027, at(2028, 1, 15))).toBe(true);
  });
  it('future years are locked', () => {
    expect(endCreditsUnlocked(2028, at(2027, 12, 20))).toBe(false);
  });
});
