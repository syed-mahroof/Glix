// client-mobile/lib/useEndCredits.ts
// Hooks for End Credits (see lib/endCredits.ts). Kept apart from that file so
// its pure logic stays testable without the API client.

import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { api } from './api';
import { endCreditsYear, FIRST_EDITION_YEAR } from './endCredits';
import { extractErrorMessage } from './errors';
import { useWatchStore, type YearReview } from '../store/watchStore';

/** The End Credits year in season right now, or null. Re-checked whenever the
 *  app comes back to the foreground, so the banner leaves on 16 January (and
 *  returns on 1 December) without a restart. */
export function useEndCreditsSeason(): number | null {
  const [year, setYear] = useState(() => endCreditsYear(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setYear(endCreditsYear(new Date()));
    });
    return () => sub.remove();
  }, []);
  // Out of season the personal-tint reviews must not linger in memory.
  useEffect(() => {
    if (year == null) cache.clear();
  }, [year]);
  return year;
}

// One request per year shared by the Shows banner, the Profile card and the
// story. Deliberately outside watchStore's single `yearReview` slot: Year in
// Review browses other years with that slot, and two mounted tabs asking for
// different years would keep overwriting each other.
const cache = new Map<number, { at: number; promise: Promise<YearReview> }>();

/** Drop one year's cached review (End Credits closed out of season). */
export function releaseEndCreditsYear(y: number) { cache.delete(y); }

function load(year: number, after: number): Promise<YearReview> {
  const hit = cache.get(year);
  if (hit && hit.at >= after) return hit.promise;
  let timezone = 'UTC';
  try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { /* UTC fallback */ }
  const promise = api.get<YearReview>('/analytics/year-review/', { params: { year, timezone, ...(year >= FIRST_EDITION_YEAR ? { accent: 1 } : {}) } }).then((r) => r.data);
  cache.set(year, { at: Date.now(), promise });
  promise.catch(() => cache.delete(year));
  return promise;
}

/** One year's review for End Credits. Refetches after a watch changes
 *  analytics (analyticsDirtyAt), so December keeps counting live. */
export function useEndCreditsReview(year: number | null) {
  const dirtyAt = useWatchStore((s) => s.analyticsDirtyAt);
  const [result, setResult] = useState<{ year: number; review: YearReview | null; error: string | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (year == null) return;
    let live = true;
    load(year, dirtyAt).then(
      (review) => live && setResult({ year, review, error: null }),
      (err) => live && setResult({ year, review: null, error: extractErrorMessage(err) }),
    );
    return () => { live = false; };
  }, [year, dirtyAt, attempt]);

  const current = result?.year === year ? result : null;
  return { review: current?.review ?? null, error: current?.error ?? null, retry: () => setAttempt((n) => n + 1) };
}

/** True when the year has at least one watch, so there's a story to tell. */
export const hasCredits = (r: YearReview | null) => !!r && r.episodes_watched + (r.movies_watched ?? 0) > 0;
