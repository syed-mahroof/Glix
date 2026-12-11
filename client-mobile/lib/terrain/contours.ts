// Marching squares, ported from the mockup's Terrain.draw(). Pure worklets.
export const INDEX_EVERY = 5; // every 5th level is drawn heavier

// edge pairs per corner code: edges 0 top, 1 right, 2 bottom, 3 left
const SQ = [[], [3, 2], [2, 1], [3, 1], [0, 1], [0, 3, 2, 1], [0, 2], [0, 3], [0, 3], [0, 2], [0, 1, 3, 2], [0, 1], [3, 1], [2, 1], [3, 2], []];

function edgeX(e: number, x0: number, cell: number, a: number, b: number, c: number, d: number, L: number): number {
  'worklet';
  return e === 0 ? x0 + (cell * (L - a)) / (b - a) : e === 1 ? x0 + cell : e === 2 ? x0 + (cell * (L - d)) / (c - d) : x0;
}
function edgeY(e: number, y0: number, cell: number, a: number, b: number, c: number, d: number, L: number): number {
  'worklet';
  return e === 0 ? y0 : e === 1 ? y0 + (cell * (L - b)) / (c - b) : e === 2 ? y0 + cell : y0 + (cell * (L - a)) / (d - a);
}

/**
 * Segments (x1,y1,x2,y2 quads) of the iso-line at `level` over a cols x rows
 * grid with `cell` spacing. With `out` (size >= (cols-1)*(rows-1)*8) nothing is
 * allocated and a view of the used part is returned.
 */
export function contourSegments(
  grid: Float32Array, cols: number, rows: number, level: number, cell: number, out?: Float32Array,
): Float32Array {
  'worklet';
  const buf = out ?? new Float32Array((cols - 1) * (rows - 1) * 8);
  let n = 0;
  for (let gy = 0; gy < rows - 1; gy++) {
    for (let gx = 0; gx < cols - 1; gx++) {
      const i = gy * cols + gx, a = grid[i], b = grid[i + 1], c = grid[i + cols + 1], d = grid[i + cols];
      const code = ((a > level ? 1 : 0) << 3) | ((b > level ? 1 : 0) << 2) | ((c > level ? 1 : 0) << 1) | (d > level ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const x0 = gx * cell, y0 = gy * cell, sq = SQ[code];
      for (let q = 0; q < sq.length; q += 2) {
        buf[n++] = edgeX(sq[q], x0, cell, a, b, c, d, level);
        buf[n++] = edgeY(sq[q], y0, cell, a, b, c, d, level);
        buf[n++] = edgeX(sq[q + 1], x0, cell, a, b, c, d, level);
        buf[n++] = edgeY(sq[q + 1], y0, cell, a, b, c, d, level);
      }
    }
  }
  return buf.subarray(0, n);
}
