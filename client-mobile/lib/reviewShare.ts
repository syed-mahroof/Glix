// client-mobile/lib/reviewShare.ts
// Pure helpers for the review card and its story share image
// (components/ReviewShareImage.tsx, components/ReviewShareSheet.tsx).

export const ABSOLUTE_CINEMA = 'Absolute cinema';

const VERDICTS = [
  ['Unwatchable', 'Complete misfire', 'Total trainwreck', 'Bottom of the barrel', 'Total disaster'],
  ['Bad', 'Painful watch', 'A mess', 'Hard to sit through', 'Terrible'],
  ['Weak', 'A rough watch', 'Hard to recommend', 'Pretty poor', 'Well below par'],
  ['Meh', 'Underwhelming', 'Falls short', 'Forgettable', 'Below average'],
  ['Okay', 'Average', 'Middle of the road', 'Mixed feelings', 'Mid'],
  ['Good', 'Decent watch', 'Good overall', 'Liked it', 'Fairly good'],
  ['Really good', 'Solid watch', 'Glad I watched', 'Pretty good', 'Better than decent'],
  ['Great', 'Excellent watch', 'Easy recommend', 'Well worth it', 'Impressive'],
  ['Loved it', 'Outstanding', 'Nearly flawless', 'A standout', 'One of my favorites'],
  ['Masterpiece', ABSOLUTE_CINEMA, 'All-timer', 'Instant classic', 'Flawless'],
] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The default phrase for an existing rating or a shared review. */
export function verdict(rating: number): string | null {
  return VERDICTS[Math.round(rating * 2) - 1]?.[0] ?? null;
}

export function pickReviewVerdict(rating: number, previous?: string): string | null {
  const pool = VERDICTS[Math.round(rating * 2) - 1];
  if (!pool) return null;
  const choices = pool.filter((phrase) => phrase !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

/** A note that fits a share image: blank lines collapsed, cut at a word
 *  boundary with "…" past `max` characters. */
export function fitNote(note: string, max: number): string {
  const clean = note.trim().replace(/\n\s*\n+/g, '\n');
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:—-]+$/, '')}…`;
}

/** "28 Nov 2026" in local time, or null. */
export function reviewDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
