// Terrain's mountains at night as one GPU shader (SkSL): six ranges, each a skyline with a lit crest, carved rock and
// mist at its foot, over a sky that brightens from night to sunrise. Every pixel finds the nearest range that covers it,
// so the UI thread only passes a few numbers per frame.
// Uniforms are vectors and 4x4 matrices, never arrays: the native Skia bridge sizes a uniform as columns * rows and
// rejects arrays. One loop with picked columns, not six copies: it compiles about ten times faster.
import type { Land } from './fields';

const card = (c: 'a' | 'b') => `
uniform float4x4 ${c}P0; uniform float4x4 ${c}P1; uniform float4x4 ${c}P2; // per range: (y, roughness, frequency, seed) (summit x, width, flat top, brightness)
uniform float4x4 ${c}H0; uniform float4x4 ${c}H1; // chart heights, 0-1
uniform float4 ${c}G; // chart range (-1 none), slots, height, first slot x
uniform float4 ${c}M; // dawn, dawn x, eclipse radius, eclipse y
`;

export const TERRAIN_SKSL = `uniform float3 uSize;  // canvas width in points, yScale, one drawn pixel in points
uniform float4 uView;  // camera shift, blend a to b, time, how far the ranges have risen 0-1
uniform float3 uTouch; // held finger x, glow 0-1, look (0 contour, 1 heat, 2 atlas)
uniform float3 uC0; uniform float3 uC1; uniform float3 uC2; uniform float3 uC3; uniform float3 uC4; uniform float3 uC5;
${card('a')}${card('b')}
// Squares are multiplied out and smoothstep edges kept in order: pow() of a negative and reversed edges are undefined, and some phones draw them wrong.
float sq(float x) { return x * x; }
float h1(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float h2(float2 p) { float3 q = fract(float3(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n1(float x) { float i = floor(x), f = x - i; return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float n2(float2 p) { float2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + float2(1.0, 0.0)), f.x), mix(h2(i + float2(0.0, 1.0)), h2(i + float2(1.0, 1.0)), f.x), f.y); }
float3 pal(float v) {
  float3 c = mix(uC0, uC1, smoothstep(0.02, 0.20, v));
  c = mix(c, uC2, smoothstep(0.18, 0.40, v));
  c = mix(c, uC3, smoothstep(0.38, 0.60, v));
  c = mix(c, uC4, smoothstep(0.58, 0.82, v));
  return mix(c, uC5, smoothstep(0.82, 1.08, v));
}
// One of the 24 heights. Runtime shaders can't index a matrix with a variable, so it is picked by comparison.
float slot(float4x4 m, float4x4 n, float k) {
  float r = floor(k * 0.25 + 0.01), i = k - 4.0 * r;
  float4 v = r < 0.5 ? m[0] : r < 1.5 ? m[1] : r < 2.5 ? m[2] : r < 3.5 ? m[3] : r < 4.5 ? n[0] : n[1];
  return i < 0.5 ? v.x : i < 1.5 ? v.y : i < 2.5 ? v.z : v.w;
}
// The chart at x: (height, roughness 0-1). Smooth between slots, exact on them, rough ground again past either end.
float2 chart(float x, float4 G, float4x4 m, float4x4 n) {
  if (G.x < 0.0) return float2(0.0);
  float s = (x - G.w) / ((1.0 - 2.0 * G.w) / (G.y - 1.0)), u = clamp(s, 0.0, G.y - 1.0), i = min(floor(u), G.y - 2.0), f = u - i;
  return float2(mix(slot(m, n, i), slot(m, n, i + 1.0), f * f * (3.0 - 2.0 * f)), 4.0 * f * (1.0 - f) + min(1.0, 2.0 * abs(s - u)));
}
float4 pick(float4x4 a, float4x4 b, float4x4 c, float k) { // column k of the three matrices as one row of 12
  float i = mod(k, 4.0); float4x4 m = k < 3.5 ? a : k < 7.5 ? b : c;
  return i < 0.5 ? m[0] : i < 1.5 ? m[1] : i < 2.5 ? m[2] : m[3];
}
// The skyline of one range at x: (top, light along the crest).
float2 range(float x, float4 A, float4 B, float id, float4 G, float2 h) {
  float s = x * A.z + A.w * 17.0;
  float n = 0.60 * n1(s) + 0.26 * n1(s * 2.7 + 5.0) + 0.14 * n1(s * 7.3 + 9.0) - 0.5;
  if (abs(G.x - id) < 0.5) return float2(A.x - G.z * h.x * uView.w - n * A.y * h.y, 0.22 + 0.95 * h.x * h.x);
  if (B.y > 0.0) { // a mountain with its summit on (B.x, A.x)
    float dx = max(0.0, abs(x - B.x) - B.z); dx = B.z > 0.0 ? dx * dx / (dx + 0.03) : dx; float e = exp(-1.25 * dx / B.y);
    return float2(A.x + (1.0 - e) * (0.24 + 0.42 * B.y) - n * A.y * smoothstep(0.0, 0.14, dx) + (1.0 - uView.w) * 0.35, 0.16 + 0.95 * exp(-dx * dx / (B.y * B.y) * 1.2));
  }
  return float2(A.x - n * A.y * 2.0 + (1.0 - uView.w) * (0.08 + 0.05 * id), 0.18 + 0.95 * n1(x * 2.3 + A.w * 5.0 + uView.z * 0.05));
}

// Carved rock: ridged noise whose spurs branch as they fall. Compared with itself one step towards the light, it shades like relief.
float spur(float2 q) { float a = 1.0 - abs(2.0 * n2(q) - 1.0), b = 1.0 - abs(2.0 * n2(q * float2(2.3, 2.0) + 9.0) - 1.0); return 0.68 * a * a + 0.32 * b * a; }

half4 main(float2 xy) {
  float W = uSize.x, t = uView.z, mixB = uView.y, look = uTouch.z;
  float2 p = xy / W / float2(1.0, uSize.y);
  bool paper = look > 1.5;
  float4 M = mix(aM, bM, mixB);

  // Sky: dark above, a breath of colour behind the farthest range, dawn growing card by card.
  float3 c = uC0;
  float low = smoothstep(0.1, 1.25, p.y), dawn = exp(-sq((p.x - M.y) * 0.9) * 2.2) * exp(-sq((p.y - 0.95) * 1.5));
  c = mix(c, uC1, (paper ? 0.30 : 0.34) * low);
  c = mix(c, mix(uC2, uC3, 0.35), clamp(M.x * dawn, 0.0, 1.0) * (paper ? 0.55 : 0.75));
  float sun = smoothstep(0.55, 1.0, M.x), sd = length((p - float2(M.y, 0.86)) * float2(0.75, 1.25)); // the sunrise: only the last cards reach it
  c = mix(c, pal((paper ? 0.40 : 0.50) + (paper ? 0.42 : 0.52) * smoothstep(0.0, 1.0, exp(-sd * 5.5))), sun * clamp(1.15 * exp(-sd * 2.6), 0.0, 1.0) * (paper ? 0.8 : 0.95));
  if (!paper) { // stars
    float2 g = p * 26.0, cell = floor(g); float r = h2(cell + 3.0);
    if (r > 0.80) { float2 o = float2(h2(cell + 11.0), h2(cell + 23.0)) * 0.7 + 0.15; float size = 0.02 + 0.05 * h2(cell + 31.0);
      float s = (1.0 - smoothstep(0.0, size, length(g - cell - o))) * (0.45 + 0.55 * sin(t * (0.5 + r) + r * 90.0)); c += s * 0.85 * (1.0 - smoothstep(0.5, 1.2, p.y)) * mix(uC5, float3(1.0), 0.6) * (1.0 - 0.7 * M.x); }
  }
  if (M.z > 0.01) { // eclipse
    float2 d = (p - float2(0.5, M.w)) * float2(1.0, uSize.y); float r = length(d), a = atan(d.y, d.x), k = (r - M.z) / M.z;
    float rays = 0.72 + 0.38 * n2(d / max(r, 0.001) * 2.6 + float2(20.0, 20.0 + t * 0.10)) + 0.16 * sin(a * 2.0 - t * 0.12);
    if (k > 0.0) c = mix(c, pal(1.12 * rays * exp(-k * 3.4) + 0.25 * exp(-k * 22.0)), clamp(exp(-k * 2.1) * 1.3, 0.0, 1.0));
    else c = mix(uC0, pal(0.9), exp(k * 46.0));
  }

  float fa = 0.55 + aG.x * 0.16, fb = 0.55 + bG.x * 0.16, cx = p.x + uView.x * fa, dx = p.x + (uView.x - 1.0) * fb;
  float2 ha = chart(cx, aG, aH0, aH1), ha2 = chart(cx + (cx < 0.0 ? -0.006 : 0.006), aG, aH0, aH1), hb = float2(0.0), hb2 = float2(0.0);
  if (mixB > 0.0) { hb = chart(dx, bG, bH0, bH1); hb2 = chart(dx + (p.x + uView.x * fb < pick(aP0, aP1, aP2, bG.x * 2.0 + 1.0).x ? -0.006 : 0.006), bG, bH0, bH1); } // the same side as sg below
  float hit = 0.0; float3 halo = float3(0.0);
  for (int n = 0; n < 6; n++) { // near to far; the first range that covers the pixel wins
    if (hit > 0.5) continue;
    float id = 5.0 - float(n), far = 0.55 + id * 0.16, xa = p.x + uView.x * far, xb = xa - far;
    float4 A = pick(aP0, aP1, aP2, id * 2.0), B = pick(aP0, aP1, aP2, id * 2.0 + 1.0), C = float4(0.0), D = C;
    float2 r = range(xa, A, B, id, aG, ha); float pw = B.w, kx = B.x, mt = step(0.0001, B.y);
    if (mixB > 0.0) {
      C = pick(bP0, bP1, bP2, id * 2.0); D = pick(bP0, bP1, bP2, id * 2.0 + 1.0);
      r = mix(r, range(xb, C, D, id, bG, hb), mixB); pw = mix(pw, D.w, mixB); kx = mix(kx, D.x, mixB); mt = mix(mt, step(0.0001, D.y), mixB);
    }
    float y = p.y - r.x;
    float touch = uTouch.y * exp(-sq((p.x - uTouch.x) / 0.10)), light = r.y * pw * (1.0 + 0.10 * sin(t * 0.5 + p.x * 4.0 + id)) + 0.45 * touch * pw;
    if (y > 0.0) {
      hit = 1.0;
      float down = y, wander = (n1(down * 8.0 + id * 5.1) - 0.5) * 0.16 * smoothstep(0.0, 0.12, down) + 0.10 * down, off = xa - kx - wander;
      // The tilt of the face: measured on open ranges, and turning smoothly round the spine on a mountain (a measured one jumps there and leaves a seam).
      float sg = xa < B.x ? -0.006 : 0.006, top = range(xa + sg, A, B, id, aG, ha2).x;
      if (mixB > 0.0) top = mix(top, range(xb + sg, C, D, id, bG, hb2).x, mixB);
      float slope = mix((top - r.x) / sg, 1.1 * clamp(off / (0.07 + 0.5 * down), -1.0, 1.0), mt), d = y / sqrt(1.0 + slope * slope * 0.7);
      float fall = (n1(p.x * 3.1 + id * 3.3) - 0.5) * 1.5;
      float across = mix(p.x * 8.5 + fall * y * 8.5, off / (0.11 + 0.55 * y) * 1.9, mt); // spurs fan out from a summit
      float2 q = float2(across + id * 7.7 + 0.4 * n1(y * 14.0 + id), p.y * 5.2 + 0.35 * across); // tilted, or a ridge can run dead level and read as a seam
      float s0 = spur(q), face = clamp(0.42 + 1.25 * (s0 - spur(q + float2(0.16, 0.10))) + 0.30 * (s0 - 0.35), 0.0, 1.0);
      float side = mix(mix(clamp(0.74 - 0.30 * slope, 0.25, 1.1), 0.72, smoothstep(0.0, 0.10, y)), 1.08 - 0.80 * smoothstep(-0.03 - 0.10 * y, 0.03 + 0.10 * y, off), mt); // sunlit left, shaded right of a wandering spine
      float reach = 0.030 + 0.150 * light;
      float v = light * (exp(-d / reach) * mix(0.16 + 1.15 * face, 1.0, exp(-d / 0.007)) * mix(1.0, side, smoothstep(0.0, 0.03, d)) + 0.26 * face * side * exp(-d / (reach * 2.6)));
      if (look < 0.5) { // Contour: hairlines that follow the crest down
        float f = fract((d + 0.016 * s0) / 0.026), w = uSize.z / W / 0.026;
        v += 0.17 * light * (1.0 - smoothstep(w * 0.4, w * 1.6, min(f, 1.0 - f))) * exp(-d / 0.16) * smoothstep(0.012, 0.03, d);
      } else if (!paper) v += 0.55 * light * sq(clamp(1.0 - s0 * 3.2, 0.0, 1.0)) * exp(-d / 0.10) * smoothstep(0.01, 0.05, d); // Heat: embers in the gullies
      c = pal(v);
      if (paper) { // Atlas: engraved strokes on the shaded side
        float st = abs(fract(p.x * 62.0 - slope * y * 22.0 + face * 0.8) - 0.5) * 2.0, shade = light * exp(-d / 0.13) * (1.25 - side) * 1.1;
        c = mix(c, uC5, clamp((shade - st) * 5.0, 0.0, 1.0) * 0.55 * smoothstep(0.0, 0.02, d));
      }
      // Mist gathers at the foot, so the next range stands clear.
      float mist = smoothstep(0.10, 0.55, y + 0.10 * (n2(float2(p.x * 2.2 + t * 0.03 + id, y * 3.0)) - 0.5));
      c = mix(c, mix(uC0, uC1, (paper ? 0.22 : 0.20) * (1.0 - id * 0.13)), mist);
    } else if (!paper) halo += pal(min(0.75, light)) * light * (0.34 * exp(y / 0.022) + 0.16 * exp(y / 0.09));
  }
  c += halo * (1.0 - hit * 0.35);
  float lum = dot(c, float3(0.3, 0.59, 0.11)), g = h2(floor(xy * 1.6) + floor(t * 12.0) * 17.0) - 0.5;
  c += g * (paper ? 0.07 : mix(0.045, 0.12, smoothstep(0.0, 0.45, lum) * (1.0 - 0.5 * smoothstep(0.55, 1.0, lum))));
  return half4(half3(clamp(c, 0.0, 1.0)), 1.0);
}`;

/** A Land as flat uniform values, built once per card. */
export interface PackedLand { P0: number[]; P1: number[]; P2: number[]; H0: number[]; H1: number[]; G: number[]; M: number[] }

export function packLand(l: Land): PackedLand {
  const p = l.ranges.flat(), h = l.chart?.values ?? [], c = l.chart;
  const fill = (a: number[], from: number) => Array.from({ length: 16 }, (_, i) => a[from + i] ?? 0);
  return { P0: fill(p, 0), P1: fill(p, 16), P2: fill(p, 32), H0: fill(h, 0), H1: fill(h, 16), G: c ? [c.range, h.length, c.height, c.first] : [-1, 2, 0, 0], M: l.light };
}

/** Which two cards the camera sits between, and how far. `camera` may overscroll past either end. */
export function blendAt(camera: number, n: number): { a: number; b: number; mix: number; shift: number } {
  'worklet';
  const c = Math.max(0, Math.min(n - 1, camera)), a = Math.floor(c);
  return { a, b: Math.min(n - 1, a + 1), mix: c - a, shift: camera - a };
}
