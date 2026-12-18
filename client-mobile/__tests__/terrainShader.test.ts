import * as fs from 'fs';
import * as path from 'path';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { HOUR_H, HOUR_Y, hourX, LANDS, MONTH_H, MONTH_Y, monthHeight, monthX, MOVIE_XY, PEAK_XY, PLATEAU_XY, RANGES, yScale, type Land } from '../lib/terrain/fields';
import { blendAt, packLand, TERRAIN_SKSL } from '../lib/terrain/shader';

let CK: any, fx: any, err = '';
beforeAll(async () => {
  (global as any).TextDecoder = require('util').TextDecoder; // the Expo polyfill has no utf-16le
  CK = await require('canvaskit-wasm/bin/full/canvaskit')({ locateFile: (f: string) => path.join(__dirname, '../node_modules/canvaskit-wasm/bin/full', f) });
  fx = CK.RuntimeEffect.Make(TERRAIN_SKSL, (e: string) => { err = e; });
});

const HIDDEN = [9, 0, 1, 0, 0, 0, 0, 0];
/** Draws one range alone, white on black, and returns the rows where it starts at each x (phone widths). Only those columns are painted: a whole screen takes a CPU half a minute. */
function skyline(land: Land, row: number, xs: number[], W = 390, H = 844) {
  const k = yScale(W, H), only = packLand({ ...land, light: [0, 0, 0, 0], ranges: land.ranges.map((r, i) => (i === row ? [...r.slice(0, 7), 5] : HIDDEN)) });
  const colour: Record<string, number[]> = { uC0: [0, 0, 0], uC1: [0, 0, 0], uC2: [1, 1, 1], uC3: [1, 1, 1], uC4: [1, 1, 1], uC5: [1, 1, 1] };
  const send: Record<string, number[]> = { uSize: [W, k, 1], uView: [0, 0, 0, 1], uTouch: [0, 0, 2], ...colour };
  const flat: number[] = [];
  for (let i = 0; i < fx.getUniformCount(); i++) { const n: string = fx.getUniformName(i); flat.push(...(send[n] ?? (only as any)[n.slice(1)])); }
  const surface = CK.MakeSurface(W, H), paint = new CK.Paint();
  paint.setShader(fx.makeShader(flat));
  const cols = xs.map((x) => Math.round(x * W));
  for (const c of cols) surface.getCanvas().drawRect(CK.XYWHRect(c, 0, 1, H), paint);
  const px = surface.makeImageSnapshot().readPixels(0, 0, { width: W, height: H, colorType: CK.ColorType.RGBA_8888, alphaType: CK.AlphaType.Unpremul, colorSpace: CK.ColorSpace.SRGB });
  surface.delete();
  return cols.map((c) => { for (let y = 0; y < H; y++) if (px[(y * W + c) * 4] > 128) return y; return -1; });
}

describe('terrain shader', () => {
  it('compiles in Skia, and every uniform has the size packLand sends', () => {
    expect(err).toBe('');
    const sent: Record<string, number[]> = packLand(LANDS.time(SAMPLE_REVIEW)) as any;
    for (let i = 0; i < fx.getUniformCount(); i++) {
      const name: string = fx.getUniformName(i), u = fx.getUniform(i);
      const size = /^[ab][A-Z]/.test(name) ? sent[name.slice(1)].length : name === 'uView' ? 4 : 3; // the rest are written out in TerrainCanvas
      expect([name, size]).toEqual([name, u.columns * u.rows]);
    }
  });

  it('uses no uniform arrays (the native Skia bridge rejects them)', () => {
    expect(TERRAIN_SKSL).not.toMatch(/uniform[^;]*\[/);
  });

  it('leaves nothing to the graphics chip: no pow(), and smoothstep edges in order', () => {
    const code = TERRAIN_SKSL.replace(/\/\/.*/g, '');
    expect(code).not.toMatch(/\bpow\(/);
    for (const [, lo, hi] of code.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) expect(+lo).toBeLessThan(+hi);
  });

  it.each([[390, 844], [360, 640]])('every month peaks on its own hours at %i x %i', (W, H) => {
    const k = yScale(W, H), tall = monthHeight(250, W, k), hours = [22, 18, 30, 26, 34, 28, 31, 40, 36, 58, 48, 41];
    const tops = skyline(LANDS.time(SAMPLE_REVIEW, tall), 2, hours.map((_, i) => monthX(i)), W, H);
    hours.forEach((h, i) => {
      expect(Math.abs(tops[i] - (MONTH_Y - (tall * h) / 58) * k * W)).toBeLessThanOrEqual(2);
    });
  });

  it('every hour peaks on its own watches, left to right from midnight', () => {
    const hc = SAMPLE_REVIEW.hour_counts!, most = Math.max(...hc), tops = skyline(LANDS.rhythm(SAMPLE_REVIEW), 2, hc.map((_, h) => hourX(h)));
    hc.forEach((n, h) => expect(Math.abs(tops[h] - (HOUR_Y - (HOUR_H * n) / most) * 390)).toBeLessThanOrEqual(2));
  });

  it('a summit sits on its label, and more hours make a wider mountain', () => {
    const l = LANDS.topShows(SAMPLE_REVIEW), first = RANGES - SAMPLE_REVIEW.watched_shows!.slice(0, 5).length, [top] = skyline(l, first, [PEAK_XY[0][0]]);
    expect(Math.abs(top - PEAK_XY[0][1] * 390)).toBeLessThanOrEqual(2);
    const widths = l.ranges.slice(first).map((r) => r[5]), hours = SAMPLE_REVIEW.watched_shows!.slice(0, 5).map((s) => s.minutes_watched);
    hours.forEach((h, i) => { if (i && h < hours[i - 1]) expect(widths[i]).toBeLessThan(widths[i - 1]); });
  });

  it('two shows give two mountains in front of quiet hills', () => {
    const l = LANDS.topShows({ ...SAMPLE_REVIEW, watched_shows: SAMPLE_REVIEW.watched_shows!.slice(0, 2) });
    expect(l.ranges).toHaveLength(RANGES);
    expect(l.ranges.map((r) => r[5] > 0)).toEqual([false, false, false, false, true, true]);
    expect(Math.max(...l.ranges.slice(0, 4).map((r) => r[7]))).toBeLessThan(0.25);
  });

  it('no month or hour data: scenery, not a flat chart', () => {
    expect(LANDS.time(WORST_CASE_REVIEW).chart).toBeUndefined();
    expect(LANDS.rhythm({ ...SAMPLE_REVIEW, hour_counts: new Array(24).fill(0) }).chart).toBeUndefined();
  });

  it('every land is six whole ranges of plain numbers, also with worst-case data', () => {
    for (const r of [SAMPLE_REVIEW, WORST_CASE_REVIEW]) for (const make of Object.values(LANDS)) {
      const p = packLand(make(r));
      expect(make(r).ranges.every((x) => x.length === 8)).toBe(true);
      expect(Object.values(p).map((a) => a.length)).toEqual([16, 16, 16, 16, 16, 4, 4]);
      expect(Object.values(p).flat().every(Number.isFinite)).toBe(true);
    }
  });

  it('the tallest month leaves room for its pin under the title', () => {
    expect(monthHeight(110, 390, 1)).toBe(MONTH_H);
    for (const [w, h, inset] of [[360, 640, 24], [375, 667, 20], [390, 844, 47], [430, 932, 59]]) {
      const k = yScale(w, h), head = inset + 64 + 170, pinTop = (MONTH_Y - monthHeight(head, w, k) - 0.07) * k * w - 15;
      expect(pinTop).toBeGreaterThanOrEqual(head - 0.01);
    }
  });

  it('blendAt picks the two cards the camera is between and survives overscroll', () => {
    expect(blendAt(1.25, 4)).toEqual({ a: 1, b: 2, mix: 0.25, shift: 0.25 });
    expect(blendAt(-0.3, 4)).toMatchObject({ a: 0, b: 1, mix: 0, shift: -0.3 });
    expect(blendAt(3.3, 4)).toMatchObject({ a: 3, b: 3, mix: 0 });
  });

  it('no landmark lands under the key at the bottom of a short phone', () => {
    for (const [w, h] of [[360, 640], [375, 667], [390, 844], [430, 932]]) {
      const lowest = Math.max(...[...PEAK_XY, ...MOVIE_XY, ...PLATEAU_XY].map(([, y]) => y)) * yScale(w, h) * w + 16;
      expect(lowest).toBeLessThan(h - 56 - 30); // dots' gutter + the key's height
    }
  });

  it('lib/terrain is pure: no react-native or skia imports', () => {
    for (const f of ['shader.ts', 'fields.ts']) {
      expect(fs.readFileSync(path.join(__dirname, '..', 'lib', 'terrain', f), 'utf8')).not.toMatch(/from\s+['"](react-native|@shopify)/);
    }
  });
});
