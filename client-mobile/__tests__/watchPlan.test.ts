import { formatWatchMinutes, planWatch, seasonSummaries, watchChoices } from '../lib/watchPlan';
import type { Episode } from '../store/watchStore';

let nextId = 1;
const ep = (season: number, number: number, air: string | null, runtime = 60, watched = false): Episode => ({
  tmdb_id: nextId++, season_number: season, episode_number: number, title: 'Episode',
  air_date: air, runtime_minutes: runtime, is_watched: watched,
});
const EVERY_DAY = { minutes: 60, days: [true, true, true, true, true, true, true] };
const WED_EVENING = new Date(2026, 11, 2, 20, 0);
const day = (d: Date | null) => d && `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const keys = (episodes: Episode[], total = 0, season?: number) => watchChoices(episodes, total, season).map((c) => c.key);

it('waits for unaired episodes: finish lands on the release, caught-up date is reported', () => {
  const episodes = [ep(1, 1, '2026-11-01'), ep(1, 2, '2026-11-08'), ep(1, 3, '2026-11-15'), ep(1, 4, '2026-12-10')];
  const [next] = watchChoices(episodes, 4);
  const plan = planWatch(next, EVERY_DAY, {}, WED_EVENING)!;
  expect(day(plan.caughtUp)).toBe('2026-12-4');
  expect(day(plan.finish)).toBe('2026-12-10');
  expect(day(plan.lastAirs)).toBe('2026-12-10');
  expect(plan).toMatchObject({ episodes: 4, minutes: 240, upcoming: 1, watchDays: 4 });
});

it('uses the broadcast slot: an episode airing late tonight still counts today', () => {
  const episodes = [{ ...ep(1, 1, '2026-12-02'), air_datetime: '2026-12-02T21:00:00' }];
  const plan = planWatch(watchChoices(episodes, 1)[0], EVERY_DAY, {}, new Date(2026, 11, 2, 8, 0))!;
  expect(day(plan.finish)).toBe('2026-12-2');
  expect(plan.caughtUp).toBeNull();
});

it('skips specials and undated episodes, estimates missing runtimes, adds uncached episodes', () => {
  const episodes = [ep(0, 1, '2020-01-01', 30), ep(1, 1, '2020-01-01', 0), ep(1, 2, null, 50)];
  const whole = watchChoices(episodes, 1).find((c) => c.key === 'whole')!;
  expect(planWatch(whole, EVERY_DAY, {}, WED_EVENING)).toMatchObject({ episodes: 1, undated: 1, estimated: 1, minutes: 50 });

  const cached = [ep(1, 1, '2020-01-01', 30), ep(1, 2, '2020-01-01', 30)];
  const left = watchChoices(cached, 5).find((c) => c.key === 'left')!;
  expect(planWatch(left, EVERY_DAY, {}, WED_EVENING)).toMatchObject({ episodes: 5, minutes: 150, estimated: 3 });
});

it('hides choices that would repeat and defaults to what is next', () => {
  const finishedOneSeason = [ep(1, 1, '2020-01-01', 60, true)];
  expect(keys(finishedOneSeason, 1)).toEqual(['whole']);
  expect(watchChoices(finishedOneSeason, 1)[0].rewatch).toBe(true);

  const midSeasonTwo = [ep(1, 1, '2020-01-01', 60, true), ep(2, 1, '2021-01-01', 60, true), ep(2, 2, '2021-01-08')];
  expect(keys(midSeasonTwo, 3)).toEqual(['next', 'whole', 'season']);
  const choices = watchChoices(midSeasonTwo, 3);
  expect(choices[0]).toMatchObject({ season: 2, rewatch: false });
  expect(choices[0].episodes).toHaveLength(1);
  expect(choices[2]).toMatchObject({ season: 1, rewatch: true });

  const rewatchSeasonOne = watchChoices(midSeasonTwo, 3, 1).find((c) => c.key === 'season')!;
  expect(rewatchSeasonOne).toMatchObject({ season: 1, rewatch: true });
  expect(rewatchSeasonOne.episodes).toHaveLength(1);

  const twoSeasonsLeft = [...midSeasonTwo, ep(3, 1, '2022-01-01')];
  expect(keys(twoSeasonsLeft, 4)).toEqual(['next', 'left', 'whole', 'season']);
  expect(watchChoices(twoSeasonsLeft, 4)[3].season).toBe(3);
});

it('only counts the chosen days, and spans an episode across days', () => {
  const five = Array.from({ length: 5 }, (_, i) => ep(1, i + 1, '2020-01-01'));
  const weekdays = { minutes: 60, days: [true, true, true, true, true, false, false] };
  const choice = watchChoices(five, 5)[0];
  expect(day(planWatch(choice, weekdays, {}, new Date(2026, 9, 2))!.finish)).toBe('2026-10-8');
  expect(day(planWatch(choice, weekdays, {}, new Date(2026, 9, 3))!.finish)).toBe('2026-10-9');

  const two = [ep(1, 1, '2020-01-01', 45), ep(1, 2, '2020-01-01', 45)];
  expect(planWatch(watchChoices(two, 2)[0], EVERY_DAY, {}, WED_EVENING)!.watchDays).toBe(2);
});

it('rejects an impossible pace and gives up on plans that are decades away', () => {
  const choice = watchChoices([ep(1, 1, '2020-01-01')], 1)[0];
  for (const minutes of [0, -1, 1441, NaN]) expect(planWatch(choice, { ...EVERY_DAY, minutes }, {}, WED_EVENING)).toBeNull();
  expect(planWatch(choice, { minutes: 60, days: Array(7).fill(false) }, {}, WED_EVENING)).toBeNull();

  const huge = watchChoices([ep(1, 1, '2020-01-01')], 100000).find((c) => c.key === 'left')!;
  const slow = planWatch(huge, { minutes: 15, days: [true, false, false, false, false, false, false] }, {}, WED_EVENING)!;
  expect(slow.finish).toBeNull();
});

it('summarises seasons for the chips, without specials', () => {
  const episodes = [ep(0, 1, '2020-01-01'), ep(1, 1, '2020-01-01', 60, true), ep(2, 1, '2026-11-01'), ep(2, 2, '2026-12-24')];
  expect(seasonSummaries(episodes, {}, WED_EVENING)).toEqual([
    { season: 1, finished: true, airing: false },
    { season: 2, finished: false, airing: true },
  ]);
  expect(formatWatchMinutes(135)).toBe('2h 15m');
});
