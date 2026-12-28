import { ABSOLUTE_CINEMA, fitNote, pickReviewVerdict, reviewDate, verdict } from '../lib/reviewShare';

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

it('provides five distinct phrases per half-star score and skips the last one', () => {
  const random = jest.spyOn(Math, 'random');
  try {
    for (let step = 1; step <= 10; step += 1) {
      const rating = step / 2;
      const pool = Array.from({ length: 5 }, (_, i) => {
        random.mockReturnValue((i + 0.5) / 5);
        return pickReviewVerdict(rating);
      });
      expect(new Set(pool).size).toBe(5);
      expect(pool[0]).toBe(verdict(rating));
      expect(pool.includes(ABSOLUTE_CINEMA)).toBe(rating === 5);

      random.mockReturnValue(0);
      expect(pickReviewVerdict(rating, pool[0]!)).toBe(pool[1]);
    }
    expect(pickReviewVerdict(0)).toBeNull();
  } finally {
    random.mockRestore();
  }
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
