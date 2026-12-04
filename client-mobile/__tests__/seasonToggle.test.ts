import { isSeasonFullyWatched, planSeasonToggle } from '../lib/seasonToggle';

const ep = (tmdb_id: number, is_watched: boolean) => ({ tmdb_id, is_watched });

describe('planSeasonToggle', () => {
  it('never unmarks when the card showed an empty circle (new episode not aired yet today)', () => {
    // Card counted E1–E6 by date and read "5 of 6"; E6 airs tonight, so the
    // fresh air-time gate only returns E1–E5, all watched.
    const aired = [ep(1, true), ep(2, true), ep(3, true), ep(4, true), ep(5, true)];
    expect(planSeasonToggle(aired, false)).toBeNull();
  });

  it('marks the unwatched aired episodes when the card is not full', () => {
    expect(planSeasonToggle([ep(1, true), ep(2, false), ep(3, false)], false)).toEqual({ watched: true, ids: [2, 3] });
  });

  it('unmarks the watched aired episodes when the card is full', () => {
    expect(planSeasonToggle([ep(1, true), ep(2, true)], true)).toEqual({ watched: false, ids: [1, 2] });
  });

  it('does nothing when no episode has aired', () => {
    expect(planSeasonToggle([], false)).toBeNull();
    expect(planSeasonToggle([], true)).toBeNull();
  });
});

describe('isSeasonFullyWatched', () => {
  it('needs known, non-zero counts that match', () => {
    expect(isSeasonFullyWatched(6, 6)).toBe(true);
    expect(isSeasonFullyWatched(6, 5)).toBe(false);
    expect(isSeasonFullyWatched(undefined, undefined)).toBe(false);
    expect(isSeasonFullyWatched(0, 0)).toBe(false);
  });
});
