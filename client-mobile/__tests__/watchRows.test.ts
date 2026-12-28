import { airLabel, watchedLabel } from '../lib/dateFormat';
import { episodeReel, parseReel, REEL_BEFORE } from '../lib/episodeReel';
import { ticketBody, ticketStub } from '../lib/ticketPath';
import type { Episode } from '../store/watchStore';

const NOW = new Date(2026, 11, 25, 12);
const ep = (season: number, number: number, extra: Partial<Episode> = {}): Episode => ({
  tmdb_id: season * 1000 + number, season_number: season, episode_number: number, title: `E${number}`,
  air_date: '2026-01-01', runtime_minutes: 30, is_watched: false, ...extra,
});

describe('episodeReel', () => {
  it('describes only the current season, with what each episode is', () => {
    const list = [ep(1, 1, { is_watched: true }), ep(2, 1, { is_watched: true }), ep(2, 2),
      ep(2, 3), ep(2, 4, { air_date: '2027-01-01' }), ep(2, 5, { air_date: null })];
    const { reel, reelIndex } = episodeReel(list, list[2], NOW);
    expect(reelIndex).toBe(1);
    expect(parseReel(reel)).toEqual([
      { number: 1, state: 'w' }, { number: 2, state: 'a' }, { number: 3, state: 'a' },
      { number: 4, state: 'u' }, { number: 5, state: 'u' },
    ]);
  });

  it('keeps a later episode that was already watched marked as seen', () => {
    const list = [ep(1, 1), ep(1, 2, { is_watched: true })];
    expect(parseReel(episodeReel(list, list[0], NOW).reel)[1]).toEqual({ number: 2, state: 'w' });
  });

  it('stays small for a 600-episode season and starts just before the current one', () => {
    const list = Array.from({ length: 600 }, (_, i) => ep(1, i + 1, { is_watched: i < 400 }));
    const { reel, reelIndex } = episodeReel(list, list[400], NOW);
    const chips = parseReel(reel);
    expect(reelIndex).toBe(400);
    expect(chips.length).toBeLessThan(30);
    expect(chips[REEL_BEFORE].number).toBe(401);
  });
});

describe('airLabel', () => {
  it.each([
    ['2026-12-25', true, 'New today', true],
    ['2026-12-25', false, 'Airs today', true],
    ['2026-12-26', false, 'Airs tomorrow', true],
    ['2027-01-01', false, 'Airs in 7 days', false],
    ['2027-03-20', false, 'Airs Mar 2027', false],
    ['2026-12-24', true, 'Yesterday', false],
    ['2026-12-20', true, '5 days ago', false],
    ['2026-12-11', true, '2 weeks ago', false],
    ['2026-11-04', true, '7 weeks ago', false],
    ['2015-03-18', true, 'Mar 2015', false],
  ])('%s (aired: %s) reads "%s"', (iso, aired, text, soon) => {
    expect(airLabel(iso as string, aired as boolean, NOW)).toEqual({ text, soon });
  });

  it('says nothing without a date', () => expect(airLabel(null, false, NOW)).toBeNull());
});

it('dates a watched movie by day this year and by month before that', () => {
  expect(watchedLabel(new Date(2026, 11, 25, 9).toISOString(), NOW)).toBe('Today');
  expect(watchedLabel(new Date(2026, 11, 12, 9).toISOString(), NOW)).toBe('Dec 12');
  expect(watchedLabel(new Date(2024, 10, 3, 9).toISOString(), NOW)).toBe('Nov 2024');
  expect(watchedLabel(null, NOW)).toBe('Seen');
});

it('draws a closed ticket whose seam edges line up at any height', () => {
  for (const h of [92, 131.5]) {
    const holes = (d: string) => (d.match(/A1\.9/g) ?? []).length;
    expect(ticketBody(264, h)).toMatch(/^M16 0.*Z$/);
    expect(ticketBody(264, h)).not.toMatch(/NaN|undefined/);
    expect(holes(ticketBody(264, h))).toBe(holes(ticketStub(h)));
  }
  expect(ticketBody(264, 184).length).toBeGreaterThan(ticketBody(264, 92).length);
});
