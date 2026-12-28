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

it('skips specials and keeps the finish pending for undated or uncached episodes', () => {
  const episodes = [ep(0, 1, '2020-01-01', 30), ep(1, 1, '2020-01-01', 0), ep(1, 2, null, 50)];
  const whole = watchChoices(episodes, 1).find((c) => c.key === 'whole')!;
  expect(planWatch(whole, EVERY_DAY, {}, WED_EVENING)).toMatchObject({ episodes: 2, available: 1, undated: 1, estimated: 1, minutes: 100, finish: null });
  expect(day(planWatch(whole, EVERY_DAY, {}, WED_EVENING)!.caughtUp)).toBe('2026-12-2');

  const cached = [ep(1, 1, '2020-01-01', 30), ep(1, 2, '2020-01-01', 30)];
  const left = watchChoices(cached, 5).find((c) => c.key === 'left')!;
  expect(planWatch(left, EVERY_DAY, {}, WED_EVENING)).toMatchObject({ episodes: 5, available: 2, minutes: 150, estimated: 3, undated: 3, finish: null });
});

it('schedules whole episodes by count at any runtime and respects release and watch days', () => {
  const episodes = Array.from({ length: 8 }, (_, i) => ep(1, i + 1, '2020-01-01', i % 2 ? 31 : 51));
  const pace = { ...EVERY_DAY, mode: 'episodes' as const, episodes: 2 };
  const [choice] = watchChoices(episodes, 8);
  expect(planWatch(choice, pace, {}, WED_EVENING)).toMatchObject({ watchDays: 4, minutes: 328 });
  expect(day(planWatch(choice, pace, {}, WED_EVENING)!.finish)).toBe('2026-12-5');

  const friday = { ...episodes[7], air_date: '2026-12-11' };
  const [airing] = watchChoices([...episodes.slice(0, 7), friday], 8);
  const weekends = { ...pace, days: [false, false, false, false, false, true, true] };
  const plan = planWatch(airing, weekends, {}, WED_EVENING)!;
  expect(day(plan.finish)).toBe('2026-12-13');
  expect(day(plan.caughtUp)).toBe('2026-12-13');
  expect(plan.available).toBe(7);
  expect(planWatch(airing, { ...pace, episodes: 1.5 }, {}, WED_EVENING)).toBeNull();
});

it('counts a valid air instant without a date and keeps malformed dates pending', () => {
  const exact = { ...ep(1, 1, null), air_datetime: '2026-12-02T08:00:00' };
  const [choice] = watchChoices([exact, ep(1, 2, 'unknown')], 2);
  expect(planWatch(choice, EVERY_DAY, {}, WED_EVENING)).toMatchObject({ episodes: 2, available: 1, undated: 1, finish: null });
});

it('counts unloaded episodes toward Up next when the show has only one season', () => {
  const choices = watchChoices([ep(1, 1, '2020-01-01')], 8, undefined, 1);
  expect(choices.map((choice) => choice.key)).toEqual(['next', 'whole']);
  expect(planWatch(choices[0], EVERY_DAY, {}, WED_EVENING)).toMatchObject({ episodes: 8, undated: 7, finish: null });
});

it('reports catch-up only after the available episodes are actually completed', () => {
  const [choice] = watchChoices([ep(1, 1, '2026-12-03'), ep(1, 2, '2026-12-02')], 2);
  const plan = planWatch(choice, { ...EVERY_DAY, mode: 'episodes', episodes: 1 }, {}, WED_EVENING)!;
  expect(day(plan.caughtUp)).toBe('2026-12-4');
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

  const huge = { ...choice, episodes: Array(2000).fill(choice.episodes[0]) };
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
