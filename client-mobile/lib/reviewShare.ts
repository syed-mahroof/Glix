// client-mobile/lib/reviewShare.ts
// Pure helpers for the review card and its story share image
// (components/ReviewShareImage.tsx, components/ReviewShareSheet.tsx).

const VERDICTS = ['Unwatchable', 'Bad', 'Weak', 'Meh', 'Okay', 'Good', 'Really good', 'Great', 'Loved it', 'Masterpiece'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** One word for each half-star step (4.5 → "Loved it"); null when unrated. */
export function verdict(rating: number): string | null {
  const step = Math.round(rating * 2);
  return step >= 1 && step <= 10 ? VERDICTS[step - 1] : null;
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
