// client-mobile/lib/upcomingLayout.ts
// Upcoming > List and Grid: which rows are drawn, the name of each day, and
// the words of a countdown. Grouping by day stays in lib/upcoming.ts.

import {
  comingDay,
  formatLocalAirTime,
  monthDay,
  pad,
  resolveAirInstant,
  resolveDisplayDateIso,
  todayLocalIso,
  weekdayLong,
  weekdayShort,
} from './dateFormat';
import type { UpcomingItem, UpcomingListEntry } from './upcoming';

const DAY_MS = 86400000;

export const displayDay = (item: UpcomingItem): string =>
  resolveDisplayDateIso(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone);

/** Whole calendar days from today to a display date; negative in the past. */
export function daysAway(dayIso: string, now: Date): number {
  return Math.round((new Date(`${dayIso}T00:00:00`).getTime() - new Date(`${todayLocalIso(now)}T00:00:00`).getTime()) / DAY_MS);
}

/** The pill above a day. Past 30 days every release shares one "Later" pill,
 *  and each row says its own date instead. */
export function dayPill(dayIso: string, now: Date): { title: string; date: string } {
  const away = daysAway(dayIso, now);
  const day = new Date(`${dayIso}T00:00:00`);
  if (away > 30) return { title: 'Later', date: '' };
  if (away === 0 || away === 1) return { title: away ? 'Tomorrow' : 'Today', date: `${weekdayShort(day)}, ${monthDay(day)}` };
  return { title: weekdayLong(day), date: monthDay(day) };
}

export interface PastSection { label: string; title: string; count: number; open: boolean }

type Release = { type: 'item'; data: UpcomingItem } | { type: 'group'; items: UpcomingItem[] };

export type UpcomingRowEntry =
  /** Every missed section on one line, each a button. */
  | { type: 'past'; key: string; sections: PastSection[] }
  | { type: 'day'; key: string; title: string; date: string; hot: boolean; shows: number }
  /** `next`: the first release still to come (or out today), drawn larger. */
  | (Release & { key: string; past: boolean; next: boolean });

export type UpcomingRelease = Extract<UpcomingRowEntry, { type: 'item' | 'group' }>;

export const leadItem = (row: UpcomingRelease): UpcomingItem => (row.type === 'group' ? row.items[0] : row.data);

const sentence = (label: string) => label[0] + label.slice(1).toLowerCase();

export function layoutUpcoming(entries: UpcomingListEntry[], open: string[], now: Date): UpcomingRowEntry[] {
  const sections: PastSection[] = [];
  const missed: UpcomingRowEntry[] = [];
  const coming: UpcomingRowEntry[] = [];
  let section: PastSection | null = null;
  let day: Extract<UpcomingRowEntry, { type: 'day' }> | null = null;
  let newDay = false;

  for (const entry of entries) {
    if (entry.type === 'header') {
      section = entry.collapsible
        ? { label: entry.label, title: sentence(entry.label), count: entry.count, open: open.includes(entry.label) }
        : null;
      if (section) sections.push(section);
      newDay = !section;
      continue;
    }
    const release: Release = entry.type === 'group' ? { type: 'group', items: entry.items } : { type: 'item', data: entry.data };
    if (section) {
      if (section.open) missed.push({ ...release, key: entry.key, past: true, next: false });
      continue;
    }
    const first = coming.length === 0;
    if (newDay || !day) {
      const pill = dayPill(displayDay(entry.type === 'group' ? entry.items[0] : entry.data), now);
      day = { type: 'day', key: `day-${pill.title}-${pill.date}`, ...pill, hot: first, shows: 0 };
      coming.push(day);
      newDay = false;
    }
    day.shows += 1;
    coming.push({ ...release, key: entry.key, past: false, next: first });
  }
  return [...(sections.length ? [{ type: 'past' as const, key: 'past', sections }] : []), ...missed, ...coming];
}

// ─── Grid ────────────────────────────────────────────────────────────────────

export type GridLook = 'wide' | 'pair' | 'posters';

/** One release fills the row, two and four stand in pairs, three and five or
 *  more are posters, three to a row. Missed episodes are always posters. */
export function gridRows<T>(cells: T[], past: boolean): { look: GridLook; cells: T[] }[] {
  const n = cells.length;
  const look: GridLook = past || n === 3 || n > 4 ? 'posters' : n === 1 ? 'wide' : 'pair';
  const per = look === 'posters' ? 3 : look === 'pair' ? 2 : 1;
  const rows: { look: GridLook; cells: T[] }[] = [];
  for (let i = 0; i < n; i += per) rows.push({ look, cells: cells.slice(i, i + per) });
  return rows;
}

export type UpcomingGridEntry =
  | Extract<UpcomingRowEntry, { type: 'past' | 'day' }>
  | { type: 'cells'; key: string; look: GridLook; cells: UpcomingRelease[] };

/** The list's rows with each day's releases gathered into grid rows. */
export function gridDays(rows: UpcomingRowEntry[]): UpcomingGridEntry[] {
  const out: UpcomingGridEntry[] = [];
  let cells: UpcomingRelease[] = [];
  const flush = () => {
    for (const row of gridRows(cells, !!cells[0]?.past)) out.push({ type: 'cells', key: `cells-${row.cells[0].key}`, ...row });
    cells = [];
  };
  for (const row of rows) {
    if (row.type === 'item' || row.type === 'group') { cells.push(row); continue; }
    flush();
    out.push(row);
  }
  flush();
  return out;
}

// ─── Countdown ───────────────────────────────────────────────────────────────

export interface Countdown {
  /** out: aired. soon: under a day. later: known time. days: only the day is
   *  worth counting (no known time, or more than 30 days away). */
  state: 'out' | 'soon' | 'later' | 'days';
  parts: [value: string, unit: string][];
  /** The line beside it: the local time, "~" when it is a guess. */
  clock: string;
}

export function countdownParts(item: UpcomingItem, now: Date, seconds: boolean): Countdown {
  const dayIso = displayDay(item);
  const away = daysAway(dayIso, now);
  const time = formatLocalAirTime(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone,
    !item.airDateTime && item.airTimeSource === 'platform_estimate');
  const clock = away > 30 ? comingDay(dayIso, now) : time ?? 'Time not announced';
  const ms = resolveAirInstant(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone).getTime() - now.getTime();

  if (ms <= 0) return { state: 'out', parts: [], clock };
  if (!time || away > 30) return { state: 'days', parts: [[String(away), away === 1 ? ' day' : ' days']], clock };

  const total = Math.floor(ms / 1000);
  const [d, h, m, s] = [Math.floor(total / 86400), Math.floor((total % 86400) / 3600), Math.floor((total % 3600) / 60), total % 60];
  if (d > 0) return { state: 'later', parts: [[String(d), 'd'], [pad(h), 'h'], [pad(m), 'm']], clock };
  return { state: 'soon', parts: [[pad(h), 'h'], [pad(m), 'm'], ...(seconds ? [[pad(s), 's'] as [string, string]] : [])], clock };
}
