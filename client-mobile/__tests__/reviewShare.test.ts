import { fitNote, reviewDate, verdict } from '../lib/reviewShare';

describe('verdict', () => {
  it('names every half-star step', () => {
    expect(verdict(0.5)).toBe('Unwatchable');
    expect(verdict(2.5)).toBe('Okay');
    expect(verdict(4.5)).toBe('Loved it');
    expect(verdict(5)).toBe('Masterpiece');
  });

  it('returns null with no rating', () => {
    expect(verdict(0)).toBeNull();
  });
});

describe('fitNote', () => {
  it('keeps short notes as they are, trimmed', () => {
    expect(fitNote('  Great film.  ', 50)).toBe('Great film.');
  });

  it('cuts long notes at a word boundary with an ellipsis', () => {
    expect(fitNote('The sandworm ride alone is worth the ticket', 20)).toBe('The sandworm ride…');
  });

  it('collapses blank lines so the image layout stays predictable', () => {
    expect(fitNote('One.\n\n\nTwo.', 50)).toBe('One.\nTwo.');
  });
});

describe('reviewDate', () => {
  it('formats as day month year in local time', () => {
    expect(reviewDate('2026-11-28T10:00:00Z')).toBe('28 Nov 2026');
  });

  it('returns null for a missing date', () => {
    expect(reviewDate(undefined)).toBeNull();
  });
});
