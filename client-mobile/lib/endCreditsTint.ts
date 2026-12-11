// Tint maths for End Credits editions: WCAG contrast and the accent fallback.
import type { YearReview } from '../store/watchStore';

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.replace(/./g, '$&$&') : h;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) as [number, number, number];
};
const lum = ([r, g, b]: [number, number, number]) => {
  const c = [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

/** WCAG contrast ratio of two #rgb / #rrggbb colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [lum(rgb(a)), lum(rgb(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Smallest black overlay alpha (0–0.8, step 0.02) that puts white text on
 *  `tint` at 4.5:1 or better. Channels are rounded like the rendered colour. */
export function overlayAlphaForWhite(tint: string): number {
  for (let k = 0; k <= 40; k++) {
    const a = k * 0.02;
    const [r, g, b] = rgb(tint).map((v) => Math.round(v * (1 - a)));
    if (contrastRatio('#ffffff', `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`) >= 4.5) return Number(a.toFixed(2));
  }
  return 0.8;
}

/** Stable per-show colour: golden-angle hue, 55% saturation, 45% lightness. */
export function fallbackTint(tmdbId: number): string {
  const h = (((tmdbId * 137.508) % 360) + 360) % 360;
  const s = 0.55, l = 0.45;
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return `#${[f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

export const resolveTint = (r: YearReview): string => r.accent_color ?? fallbackTint(r.top_shows[0]?.tmdb_id ?? 0);
