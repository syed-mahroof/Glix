import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';
import { contrastRatio, fallbackTint, overlayAlphaForWhite, resolveTint } from '../lib/endCreditsTint';

it('contrast of black and white is 21', () => {
  expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
});
it.each(['#000000', '#ffffff', '#ffff00', '#3a6ea5'])('white on %s with the overlay is >= 4.5:1', (tint) => {
  const a = overlayAlphaForWhite(tint);
  expect(a).toBeGreaterThanOrEqual(0);
  expect(a).toBeLessThanOrEqual(0.8);
  const ch = [1, 3, 5].map((i) => Math.round(parseInt(tint.slice(i, i + 2), 16) * (1 - a)));
  const under = `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  expect(contrastRatio('#ffffff', under)).toBeGreaterThanOrEqual(4.5);
});
it('a dark tint needs no overlay', () => expect(overlayAlphaForWhite('#000000')).toBe(0));
it('fallbackTint is stable #rrggbb', () => {
  expect(fallbackTint(1399)).toBe(fallbackTint(1399));
  expect(fallbackTint(1399)).toMatch(/^#[0-9a-f]{6}$/);
  expect(fallbackTint(0)).toBe('#b23434');
});
it('resolveTint uses accent_color, else the fallback', () => {
  expect(resolveTint({ ...SAMPLE_REVIEW, accent_color: '#123456' })).toBe('#123456');
  expect(resolveTint({ ...SAMPLE_REVIEW, accent_color: undefined })).toBe(fallbackTint(1001));
  expect(resolveTint({ ...SAMPLE_REVIEW, accent_color: null, top_shows: [] })).toBe(fallbackTint(0));
});
