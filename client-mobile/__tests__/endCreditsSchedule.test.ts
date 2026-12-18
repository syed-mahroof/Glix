import { EDITIONS, editionFor, lookFor } from '../lib/endCredits';

test('block 0 runs in fixed order from 2027', () => {
  expect([2027, 2028, 2029, 2030, 2031, 2032].map(editionFor))
    .toEqual(['marquee', 'aurora', 'mixtape', 'channel', 'terrain', 'rollcredits']);
});
test('the second block of six is shuffled from the first, in the next look', () => {
  expect([2033, 2034, 2035, 2036, 2037, 2038].map(editionFor))
    .toEqual(['terrain', 'rollcredits', 'aurora', 'marquee', 'mixtape', 'channel']);
  expect(lookFor(2033)).toEqual({ vol: 2, look: 1 });
});
test('years before 2027 keep the poster wall', () => {
  expect([2020, 2025, 2026].map(editionFor)).toEqual(['posterwall', 'posterwall', 'posterwall']);
});
test('no edition two years running through 2300', () => {
  for (let y = 2028; y <= 2300; y++) expect(editionFor(y)).not.toBe(editionFor(y - 1));
});
test('each block of six uses every edition once', () => {
  for (let b = 0; b < 45; b++) {
    const ys = Array.from({ length: 6 }, (_, k) => 2027 + b * 6 + k);
    expect(new Set(ys.map(editionFor)).size).toBe(6);
  }
});
test('first 18 years are distinct (edition, look) pairs', () => {
  const pairs = Array.from({ length: 18 }, (_, k) => `${editionFor(2027 + k)}:${lookFor(2027 + k).look}`);
  expect(new Set(pairs).size).toBe(18);
});
test('deterministic', () => {
  expect(Array.from({ length: 60 }, (_, k) => editionFor(2027 + k)))
    .toEqual(Array.from({ length: 60 }, (_, k) => editionFor(2027 + k)));
  expect(EDITIONS).toHaveLength(6);
});
