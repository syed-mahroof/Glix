// 2026-12-28: Upcoming list, grid and calendar — what goes on which day.

import { calendarMonth, nextReleaseDay, releaseDays } from '../lib/calendarDays';
import { countdownParts, dayPill, gridRows, layoutUpcoming } from '../lib/upcomingLayout';
import { buildUpcomingItems, groupUpcomingItemsByDate, type UpcomingItem } from '../lib/upcoming';
import type { WatchlistEntry } from '../store/watchStore';

const now = new Date(2026, 11, 28, 15, 0, 0);

const item = (over: Partial<UpcomingItem> = {}): UpcomingItem => ({
  key: String(over.episodeId ?? 1), showTitle: 'Show', posterPath: null, backdropPath: null, episodeTitle: 'Ep',
  seasonNumber: 1, episodeNumber: 1, airDate: '2026-12-29', airDateTime: null, tmdbShowId: 1, episodeId: 1,
  airsTime: null, airsTimezone: null, ...over,
});
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m, d, h, min).toISOString();
const layout = (items: UpcomingItem[], open: string[] = []) => layoutUpcoming(groupUpcomingItemsByDate(items, now), open, now);

const entry = (id: number, episodes: any[], over: any = {}): WatchlistEntry => ({
  status: 'WATCHING', show: { tmdb_id: id, title: `Show ${id}`, poster_path: `/p${id}.jpg`, backdrop_path: `/b${id}.jpg`, episodes, ...over },
} as any);
const ep = (id: number, air_date: string | null, is_watched = false, over: any = {}) =>
  ({ tmdb_id: id, title: `E${id}`, season_number: 1, episode_number: id, air_date, is_watched, ...over });

describe('the list', () => {
  const missedMonth = item({ key: 'a', tmdbShowId: 1, airDate: '2026-12-08' });
  const missedWeek = item({ key: 'b', tmdbShowId: 2, airDate: '2026-12-25' });
  const tomorrow = item({ key: 'c', tmdbShowId: 3, airDate: '2026-12-29' });
  const friday = item({ key: 'd', tmdbShowId: 4, airDate: '2027-01-01' });

  it('puts both missed sections on one line and keeps them closed', () => {
    const rows = layout([missedMonth, missedWeek, tomorrow, friday]);
    expect(rows.map((r) => r.type)).toEqual(['past', 'day', 'item', 'day', 'item']);
    expect(rows[0]).toMatchObject({ sections: [
      { label: 'LAST MONTH', title: 'Last month', count: 1, open: false },
      { label: 'LAST WEEK', title: 'Last week', count: 1, open: false },
    ] });
  });

  it('opens one missed section without the other', () => {
    const rows = layout([missedMonth, missedWeek, tomorrow], ['LAST WEEK']);
    expect(rows.map((r) => r.key)).toEqual(['past', 'b', expect.any(String), 'c']);
    expect(rows[1]).toMatchObject({ type: 'item', past: true, next: false });
  });

  it('marks only the first coming day and its first release', () => {
    const rows = layout([missedWeek, tomorrow, friday], ['LAST WEEK']);
    expect(rows.filter((r) => r.type === 'day').map((r: any) => [r.title, r.date, r.hot])).toEqual([
      ['Tomorrow', 'Tue, Dec 29', true], ['Friday', 'Jan 1', false]]);
    expect(rows.filter((r) => r.type === 'item' && r.next).map((r) => r.key)).toEqual(['c']);
  });

  it('has no missed line when nothing was missed', () => {
    expect(layout([tomorrow])[0].type).toBe('day');
  });
});

describe('day names', () => {
  it.each([
    ['2026-12-28', 'Today', 'Mon, Dec 28'],
    ['2026-12-30', 'Wednesday', 'Dec 30'],
    ['2027-01-12', 'Tuesday', 'Jan 12'],
    ['2027-03-05', 'Later', ''],
  ])('%s', (iso, title, date) => expect(dayPill(iso, now)).toEqual({ title, date }));
});

describe('countdown', () => {
  const parts = (over: Partial<UpcomingItem>, seconds = true) => countdownParts(item(over), now, seconds);
  it('runs with seconds in the last day', () => {
    expect(parts({ airDateTime: at(2026, 11, 29, 14, 10) })).toMatchObject({ state: 'soon', parts: [['23', 'h'], ['10', 'm'], ['00', 's']] });
  });
  it('leaves the seconds out on slow phones', () => {
    expect(parts({ airDateTime: at(2026, 11, 29, 14, 10) }, false).parts).toEqual([['23', 'h'], ['10', 'm']]);
  });
  it('shows days, hours and minutes before that', () => {
    expect(parts({ airDateTime: at(2026, 11, 30, 13, 10) }).parts).toEqual([['1', 'd'], ['22', 'h'], ['10', 'm']]);
  });
  it('says a day count when the time is not known, and never "Out now"', () => {
    expect(parts({ airDate: '2027-01-01' })).toMatchObject({ state: 'days', parts: [['4', ' days']], clock: 'Time not announced' });
    expect(parts({ airDate: '2026-12-29' }).parts).toEqual([['1', ' day']]);
  });
  it('says a release today without a time is out', () => {
    expect(parts({ airDate: '2026-12-28' })).toMatchObject({ state: 'out', clock: 'Time not announced' });
  });
  it('is out once the time has passed, and marks a guessed time', () => {
    expect(parts({ airDateTime: at(2026, 11, 28, 14, 30), airDate: '2026-12-28' })).toMatchObject({ state: 'out', clock: '2:30 PM' });
    const guessed = item({ airDate: '2026-12-30', airsTime: '12:00', airsTimezone: 'UTC', airTimeSource: 'platform_estimate' });
    expect(countdownParts(guessed, now, true).clock).toMatch(/^~/);
  });
});

describe('the grid', () => {
  it.each([[1, ['wide']], [2, ['pair']], [3, ['posters']], [4, ['pair', 'pair']], [5, ['posters', 'posters']], [7, ['posters', 'posters', 'posters']]])(
    '%i shows on a day', (n, looks) => {
      const rows = gridRows(Array.from({ length: n as number }, (_, i) => i), false);
      expect(rows.map((r) => r.look)).toEqual(looks);
      expect(rows.flatMap((r) => r.cells)).toHaveLength(n as number);
    });
  it('always uses posters for missed episodes', () => {
    expect(gridRows([1], true)[0].look).toBe('posters');
  });
});

describe('the calendar', () => {
  const entries = [
    entry(1, [ep(1, '2026-12-22'), ep(2, '2026-12-29'), ep(3, '2027-01-05')]),
    entry(2, [ep(4, '2026-12-22', true), ep(5, '2026-12-30')]),
    entry(3, [ep(6, null)], { next_episode_air_date: '2027-02-24', next_episode_season_number: 2, next_episode_number: 1 }),
  ];
  const upcoming = buildUpcomingItems(entries, now);

  it('counts what is to come and what was missed in the month', () => {
    const month = calendarMonth(entries, 2026, 11, now);
    expect(month).toMatchObject({ toCome: 2, missed: 1, dated: 4 });
    expect(month.weeks).toHaveLength(5);
    expect(month.days.get('2026-12-22')).toMatchObject({ state: 'missed', items: [{ key: '1' }, { key: '4', watched: true }] });
    expect(month.days.get('2026-12-29')?.state).toBe('coming');
  });

  it('ticks a day only when everything on it is watched', () => {
    const all = [entry(1, [ep(1, '2026-12-22', true)])];
    expect(calendarMonth(all, 2026, 11, now).days.get('2026-12-22')?.state).toBe('watched');
  });

  it('shows a premiere the app knows only as a date', () => {
    expect(calendarMonth(entries, 2027, 1, now).days.get('2027-02-24')?.items[0]).toMatchObject({ episodeId: null, seasonNumber: 2 });
  });

  it('does not show one episode twice when it is also the next episode', () => {
    const same = [entry(1, [ep(1, '2026-12-29')], { next_episode_air_date: '2026-12-29', next_episode_season_number: 1, next_episode_number: 1 })];
    expect(calendarMonth(same, 2026, 11, now).days.get('2026-12-29')?.items).toHaveLength(1);
  });

  it('leaves archived shows out', () => {
    const archived = [{ ...entry(1, [ep(1, '2026-12-29')]), status: 'ARCHIVED' } as WatchlistEntry];
    expect(calendarMonth(archived, 2026, 11, now).dated).toBe(0);
  });

  it('finds the next release after a day, and knows when there is none', () => {
    const days = releaseDays(upcoming, now);
    expect(days.map((d) => d.iso)).toEqual(['2026-12-29', '2026-12-30', '2027-01-05', '2027-02-24']);
    expect(nextReleaseDay(days, '2026-12-31')?.iso).toBe('2027-01-05');
    expect(nextReleaseDay(days, '2027-03-01')).toBeUndefined();
  });

  it('puts an episode on the same day as the list, whatever its time zone', () => {
    // 23:30 local on the 29th, stored with the network's own date (the 30th).
    const odd = [entry(1, [ep(1, '2026-12-30', false, { air_datetime: at(2026, 11, 29, 23, 30) })])];
    expect([...calendarMonth(odd, 2026, 11, now).days.keys()]).toEqual(['2026-12-29']);
    expect(releaseDays(buildUpcomingItems(odd, now), now)[0].iso).toBe('2026-12-29');
  });

  it('keeps an episode whose own date is outside the month but airs inside it', () => {
    const real = [entry(1, [ep(1, '2027-01-01', false, { air_datetime: at(2026, 11, 31, 23, 30) })])];
    expect(calendarMonth(real, 2026, 11, now).days.has('2026-12-31')).toBe(true);
  });
});
