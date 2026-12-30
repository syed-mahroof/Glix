// Watch History > rows: a heading per day, and one card per show and day.
import { buildHistoryRows } from '../lib/historyDays';

let id = 0;
/** `at` is device time, as the viewer lived it. */
const watched = (show: number, episode: number, at: string, season = 1): any => ({
  id: `h${id++}`, show_id: show, show_title: `Show ${show}`, show_poster_path: null, watched_at: new Date(at).toISOString(),
  episode: { tmdb_id: show * 1000 + season * 100 + episode, season_number: season, episode_number: episode, title: `E${episode}` },
});
const TODAY = '2026-12-30';
const brief = (entries: any[], complete = true) => buildHistoryRows(entries, TODAY, complete).map((row) =>
  row.type === 'day' ? `${row.title} (${row.count})`
    : row.type === 'one' ? `${row.item.show_title} E${row.item.episode.episode_number}`
      : `${row.items[0].show_title} [${row.items.map((i) => i.episode.episode_number)}]`);

it('names the days, with the year only when it is not this one', () => {
  expect(brief([
    watched(1, 4, '2026-12-30T09:00'), watched(1, 3, '2026-12-29T09:00'), watched(1, 2, '2026-12-28T09:00'), watched(1, 1, '2025-12-28T09:00'),
  ])).toEqual(['Today (1)', 'Show 1 E4', 'Yesterday (1)', 'Show 1 E3', 'Monday, Dec 28 (1)', 'Show 1 E2', 'Sunday, Dec 28, 2025 (1)', 'Show 1 E1']);
});

it('splits the days at midnight on the device', () => {
  expect(brief([watched(1, 2, '2026-12-30T00:05'), watched(1, 1, '2026-12-29T23:55')]))
    .toEqual(['Today (1)', 'Show 1 E2', 'Yesterday (1)', 'Show 1 E1']);
});

it('folds a show watched twice in a day into one card, where its latest episode was', () => {
  expect(brief([watched(1, 5, '2026-12-30T21:00'), watched(2, 1, '2026-12-30T20:00'), watched(1, 4, '2026-12-30T19:00')]))
    .toEqual(['Today (3)', 'Show 1 [5,4]', 'Show 2 E1']);
});

it('lists episodes marked at the same moment from the last to the first', () => {
  const at = '2026-12-30T21:00';
  expect(brief([watched(1, 1, at), watched(1, 1, at, 2), watched(1, 2, at)])).toEqual(['Today (3)', 'Show 1 [1,2,1]']);
});

it('leaves out the number of the oldest day until everything is loaded, and lets its card grow', () => {
  const first = [watched(2, 1, '2026-12-30T21:00'), watched(1, 9, '2026-12-29T21:00'), watched(1, 8, '2026-12-29T20:00')];
  expect(brief(first, false)).toEqual(['Today (1)', 'Show 2 E1', 'Yesterday (null)', 'Show 1 [9,8]']);
  expect(brief([...first, watched(1, 7, '2026-12-29T19:00')])).toEqual(['Today (1)', 'Show 2 E1', 'Yesterday (3)', 'Show 1 [9,8,7]']);
});

it('keeps the key of a card when it folds, so the list does not jump', () => {
  const a = watched(1, 2, '2026-12-30T21:00');
  const b = watched(1, 1, '2026-12-30T20:00');
  expect(buildHistoryRows([a, b], TODAY, true)[1].key).toBe(buildHistoryRows([a], TODAY, true)[1].key);
  expect(buildHistoryRows([], TODAY, true)).toEqual([]);
});
