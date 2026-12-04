// client-mobile/lib/theater.ts
// Pure helpers for "Theater watches" (backend: core/theater_views.py).
// Kept free of React so they're unit-tested in __tests__/theater.test.ts.

import { pad } from './dateFormat';

export type TheaterScreen = '' | 'imax' | 'pxl' | '4dx' | 'dolby' | 'screenx';

/** Same values as the backend's TheaterVisit.Screen choices. */
export const THEATER_SCREENS: { value: Exclude<TheaterScreen, ''>; label: string }[] = [
  { value: 'imax', label: 'IMAX' },
  { value: 'pxl', label: 'PXL' },
  { value: '4dx', label: '4DX' },
  { value: 'dolby', label: 'Dolby Cinema' },
  { value: 'screenx', label: 'ScreenX' },
];

export interface TheaterVisitFields {
  /** YYYY-MM-DD, or null when the user doesn't know / will add it later. */
  watched_on: string | null;
  screen: TheaterScreen;
  is_3d: boolean;
}

export interface TheaterVisit extends TheaterVisitFields {
  id: number;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  format: string;
  created_at: string;
}

/** 'IMAX 3D', 'PXL', '3D', or '' when nothing is set. Mirrors format_label(). */
export function theaterFormatLabel(screen: TheaterScreen, is3d: boolean): string {
  const parts: string[] = [];
  const found = THEATER_SCREENS.find((s) => s.value === screen);
  if (found) parts.push(found.label);
  if (is3d) parts.push('3D');
  return parts.join(' ');
}

export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Parse YYYY-MM-DD as a LOCAL date (new Date('2026-11-28') would be UTC). */
export function parseIsoDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const MONTH_INITIALS = MONTHS.map((m) => m[0]);

/** 'Sat, 28 Nov' — or 'Today' / 'Yesterday'. No Intl (Hermes ICU cost). */
export function shortVisitDate(value: string, now: Date = new Date()): string {
  const today = isoDate(now);
  const yesterday = isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  if (value === today) return 'Today';
  if (value === yesterday) return 'Yesterday';
  const d = parseIsoDate(value);
  const day = `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

export function monthLabel(year: number, month: number): string {
  return `${MONTHS_LONG[month]} ${year}`;
}

export type TheaterRow =
  | { type: 'header'; key: string; label: string; count: number }
  | { type: 'posters'; key: string; visits: TheaterVisit[] };

/**
 * Flatten visits (already newest first) into FlashList rows: a header per
 * month, then rows of `columns` posters. Undated visits go last under
 * "Date not set". Typed rows let FlashList recycle headers and poster rows
 * separately instead of re-laying-out one huge cell.
 */
export function buildTheaterRows(visits: TheaterVisit[], columns = 3): TheaterRow[] {
  const groups = new Map<string, TheaterVisit[]>();
  const undated: TheaterVisit[] = [];
  for (const visit of visits) {
    if (!visit.watched_on) {
      undated.push(visit);
      continue;
    }
    const key = visit.watched_on.slice(0, 7);
    const group = groups.get(key);
    if (group) group.push(visit);
    else groups.set(key, [visit]);
  }

  const rows: TheaterRow[] = [];
  const push = (key: string, label: string, list: TheaterVisit[]) => {
    rows.push({ type: 'header', key: `h-${key}`, label, count: list.length });
    for (let i = 0; i < list.length; i += columns) {
      rows.push({ type: 'posters', key: `p-${key}-${i}`, visits: list.slice(i, i + columns) });
    }
  };
  for (const [key, list] of groups) {
    const [y, m] = key.split('-').map(Number);
    push(key, monthLabel(y, m - 1), list);
  }
  if (undated.length) push('undated', 'Date not set', undated);
  return rows;
}
