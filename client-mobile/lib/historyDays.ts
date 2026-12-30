// Watch History: the loaded episodes as list rows. A heading per day, and
// under it one card per show; two or more episodes of a show fold together.
import type { HistoryEntry } from '../store/watchStore';
import { pastDay, todayLocalIso } from './dateFormat';

export type HistoryListRow =
  /** `count` is null while more of this day may still have to load. */
  | { type: 'day'; key: string; title: string; count: number | null }
  | { type: 'one'; key: string; item: HistoryEntry }
  /** Latest first. `partial`: more of them may still have to load. */
  | { type: 'group'; key: string; items: HistoryEntry[]; partial: boolean };

const latestFirst = (a: HistoryEntry, b: HistoryEntry) =>
  Date.parse(b.watched_at) - Date.parse(a.watched_at)
  || b.episode.season_number - a.episode.season_number
  || b.episode.episode_number - a.episode.episode_number;

/** `entries` come latest first. `today` is the device's date (todayLocalIso);
 *  `complete` means there is no older page left to load. */
export function buildHistoryRows(entries: HistoryEntry[], today: string, complete: boolean): HistoryListRow[] {
  const days = new Map<string, Map<number, HistoryEntry[]>>();
  for (const entry of entries) {
    const day = todayLocalIso(new Date(entry.watched_at));
    if (!days.has(day)) days.set(day, new Map());
    const shows = days.get(day)!;
    if (!shows.has(entry.show_id)) shows.set(entry.show_id, []);
    shows.get(entry.show_id)!.push(entry);
  }

  const rows: HistoryListRow[] = [];
  let left = days.size;
  for (const [day, shows] of days) {
    left -= 1;
    const groups = [...shows.values()];
    const partial = left === 0 && !complete;
    const count = groups.reduce((sum, items) => sum + items.length, 0);
    rows.push({ type: 'day', key: day, title: pastDay(day, today), count: partial ? null : count });
    for (const items of groups) {
      const key = `${day}-${items[0].show_id}`;
      rows.push(items.length === 1 ? { type: 'one', key, item: items[0] } : { type: 'group', key, items: items.sort(latestFirst), partial });
    }
  }
  return rows;
}
