import * as fs from 'fs';
import * as path from 'path';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';
import { LANDS, MAX_PEAKS, MONTH_Y, MOVIE_XY, PEAK_XY, PLATEAU_XY, PAN, yScale } from '../lib/terrain/fields';
import { blendAt, packLand, TERRAIN_SKSL } from '../lib/terrain/shader';

describe('terrain shader', () => {
  it('compiles in Skia, and every uniform has the size packLand sends', async () => {
    (global as any).TextDecoder = require('util').TextDecoder; // the Expo polyfill has no utf-16le
    const CanvasKit = await require('canvaskit-wasm/bin/full/canvaskit')({ locateFile: (f: string) => path.join(__dirname, '../node_modules/canvaskit-wasm/bin/full', f) });
    let err = '';
    const fx = CanvasKit.RuntimeEffect.Make(TERRAIN_SKSL, (e: string) => { err = e; });
    expect(err).toBe('');
    const sent: Record<string, number[]> = packLand(LANDS.time(SAMPLE_REVIEW, 1)) as any;
    for (let i = 0; i < fx.getUniformCount(); i++) {
      const name: string = fx.getUniformName(i), u = fx.getUniform(i);
      if (/^[ab][A-Z]/.test(name)) expect([name, sent[name.slice(1)].length]).toEqual([name, u.columns * u.rows]);
    }
  });

  it('uses no uniform arrays (the native Skia bridge rejects them)', () => {
    expect(TERRAIN_SKSL).not.toMatch(/uniform[^;]*\[/);
  });

  it('a month peak keeps its place and its height on the shared scale', () => {
    const l = LANDS.time(SAMPLE_REVIEW, 1);
    expect(l.pts!.length).toBe(MAX_PEAKS);
    expect(l.pts![9][1]).toBe(MONTH_Y);
    expect(l.pts![9][2]).toBeCloseTo(1.05); // October, the biggest month
    expect(packLand(l).P2.slice(4, 8)).toEqual(l.pts![9]);
  });

  it('blendAt picks the two cards the camera is between and survives overscroll', () => {
    expect(blendAt(1.25, 4)).toEqual({ a: 1, b: 2, mix: 0.25, shift: 0.25 * PAN });
    expect(blendAt(-0.3, 4)).toMatchObject({ a: 0, b: 1, mix: 0 });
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
