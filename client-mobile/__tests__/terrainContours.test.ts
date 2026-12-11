import * as fs from 'fs';
import * as path from 'path';
import { sampleField, TG, FieldFn } from '../lib/terrain/fields';
import { contourSegments } from '../lib/terrain/contours';

const N = 40;
const CELL = 1 / (N - 1);
const SIGMA = 0.15;
const peak: FieldFn = (x, y) => TG(x, y, 0.5, 0.5, SIGMA);
// field radius at which the Gaussian equals the level
const radiusAt = (level: number) => SIGMA * Math.sqrt(-2 * Math.log(level));

describe('terrain contours', () => {
  it('a centred Gaussian gives segments at level 0.5', () => {
    const g = sampleField(peak, N, N, 0);
    expect(contourSegments(g, N, N, 0.5, CELL).length).toBeGreaterThan(0);
  });

  it('every endpoint lies on the 0.5 radius', () => {
    const g = sampleField(peak, N, N, 0);
    const s = contourSegments(g, N, N, 0.5, CELL);
    const r = radiusAt(0.5);
    for (let i = 0; i < s.length; i += 2) {
      expect(Math.abs(Math.hypot(s[i] - 0.5, s[i + 1] - 0.5) - r)).toBeLessThan(CELL);
    }
  });

  it('a level above the peak is empty', () => {
    const g = sampleField(peak, N, N, 0);
    expect(contourSegments(g, N, N, 2, CELL).length).toBe(0);
  });

  it('a flat field is empty', () => {
    const g = sampleField(() => 0.3, N, N, 0);
    expect(contourSegments(g, N, N, 0.5, CELL).length).toBe(0);
  });

  it('sampleField fills and returns the given buffer', () => {
    const buf = new Float32Array(N * N);
    expect(sampleField(peak, N, N, 0, buf)).toBe(buf);
  });

  it('writes into a given out buffer and returns a subarray view', () => {
    const g = sampleField(peak, N, N, 0);
    const out = new Float32Array(N * N * 8);
    const s = contourSegments(g, N, N, 0.5, CELL, out);
    expect(s.buffer).toBe(out.buffer);
    expect(s.length).toBe(contourSegments(g, N, N, 0.5, CELL).length);
  });

  it('lib/terrain is pure: no react-native or skia imports', () => {
    for (const f of ['contours.ts', 'fields.ts']) {
      const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'terrain', f), 'utf8');
      expect(src).not.toMatch(/from\s+['"](react-native|@shopify)/);
    }
  });
});
