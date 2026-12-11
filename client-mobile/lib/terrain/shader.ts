// Terrain's contour map as one GPU shader (SkSL). Every pixel works out its own
// height and slope, and from those the distance to the nearest contour line, so
// the UI thread only passes a few numbers per frame.
// Uniforms are vectors and 4x4 matrices, never arrays: the native Skia bridge
// sizes a uniform as columns * rows and rejects arrays.
import { MAX_PEAKS, PAN, type Land } from './fields';

export const LEVELS = 30;

const card = (c: 'a' | 'b') => `
uniform float4x4 ${c}P0; uniform float4x4 ${c}P1; uniform float4x4 ${c}P2;
uniform float4x4 ${c}H0; uniform float4x4 ${c}H1;
uniform float4 ${c}M; uniform float4 ${c}G; uniform float4 ${c}Q;
`;

export const TERRAIN_SKSL = `
uniform float2 uSize;   // canvas, points
uniform float uPx;      // one device pixel, points
uniform float4 uView;   // x shift of card a, blend to card b, time, heartbeat
uniform float2 uLook;   // look, tint hue (degrees)
uniform float3 uIn; uniform float3 uOut; // ground colours
${card('a')}${card('b')}

// Each helper returns (height, d/dx, d/dy).
float3 noise(float2 p, float t) {
  float a = 3.1 * p.x + 1.3 * t, b = 2.7 * p.y - 0.9 * t;
  float c = 5.3 * p.x - 4.1 * p.y + 0.7 * t, d = 7.9 * p.y + 2.3 * p.x - 1.1 * t;
  return float3(
    0.5 * sin(a) * sin(b) + 0.3 * sin(c) + 0.2 * sin(d),
    1.55 * cos(a) * sin(b) + 1.59 * cos(c) + 0.46 * cos(d),
    1.35 * sin(a) * cos(b) - 1.23 * cos(c) + 1.58 * cos(d));
}
float3 peaks(float4x4 m, float2 p, float flatTop) {
  float3 o = float3(0);
  for (int i = 0; i < 4; i++) {
    float4 k = m[i];
    if (k.z <= 0) continue;
    float2 d = p - k.xy;
    float q = dot(d, d) / (k.w * k.w);
    if (q > 18) continue;
    float e = k.z * exp(flatTop > 0.5 ? -q * q : -0.5 * q);
    o += float3(e, -e * (flatTop > 0.5 ? 4 * q : 1) / (k.w * k.w) * d);
  }
  return o;
}
float3 globe(float2 p, float t, float beat, float4 g, float4 q) {
  float2 d = p - float2(0.5, g.x);
  float r = max(length(d), 0.0001), a = atan(d.y, d.x);
  float2 u = d / r;
  float w = g.w * a + q.x * t, k = min(1, 3 * r);
  float2 ang = float2(-u.y, u.x) / r;
  return float3(
    (1 - r / g.y) * g.z * beat + q.y * sin(w) * k,
    -g.z * beat / g.y * u + q.y * (cos(w) * g.w * k * ang + (r < 0.3333 ? 3.0 : 0.0) * sin(w) * u));
}
float2 hours(float4x4 m, float at, float from) { // height and slope per hour step, linear between hours
  float2 o = float2(0);
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
    float d = at - (from + float(i * 4 + j));
    d = d > 12 ? d - 24 : d < -12 ? d + 24 : d;
    if (abs(d) < 1) o += m[i][j] * float2(1 - abs(d), d < 0 ? 1 : -1);
  }
  return o;
}
float3 ring(float2 p, float4 g, float4x4 h0, float4x4 h1, float beat) {
  float2 d = p - g.xy;
  float r = max(length(d), 0.0001), k = (r - g.z) / 0.07;
  if (abs(k) > 3.5) return float3(0);
  float2 u = d / r;
  float at = (atan(d.y, d.x) + 3.14159265) / 6.2831853 * 24;
  float2 h = hours(h0, at, 0) + hours(h1, at, 16);
  float e = exp(-k * k) * beat;
  return float3(h.x * e, -2 * k / 0.07 * h.x * e * u + h.y * 24 / 6.2831853 / r * e * float2(-u.y, u.x));
}
float3 land(float2 p, float4x4 p0, float4x4 p1, float4x4 p2, float4x4 h0, float4x4 h1, float4 m, float4 g, float4 q) {
  float t = uView.z, beat = 1 + m.z * uView.w;
  float3 v = m.y * noise(p, t);
  if (q.z < 0.5) {
    v += beat * (peaks(p0, p, m.x) + peaks(p1, p, m.x) + peaks(p2, p, m.x));
    if (m.w > 0) { float2 d = p - float2(0.5, q.w); float e = m.w * exp(-dot(d, d) / 0.18); v += float3(e, -e / 0.09 * d); }
  } else if (q.z < 1.5) v += globe(p, t, beat, g, q);
  else v += ring(p, g, h0, h1, beat);
  return v;
}

float3 hsl(float h, float s, float l) {
  float3 k = mod(float3(0, 8, 4) + h / 30, 12);
  return l - s * min(l, 1 - l) * max(float3(-1), min(min(k - 3, 9 - k), float3(1)));
}
float3 heat(float v) {
  float3 c = mix(float3(8, 4, 24), float3(60, 10, 100), clamp(v / 0.25, 0, 1));
  c = mix(c, float3(170, 40, 95), clamp((v - 0.25) / 0.25, 0, 1));
  c = mix(c, float3(240, 110, 40), clamp((v - 0.5) / 0.22, 0, 1));
  c = mix(c, float3(252, 190, 40), clamp((v - 0.72) / 0.2, 0, 1));
  c = mix(c, float3(252, 250, 200), clamp((v - 0.92) / 0.23, 0, 1));
  return c / 255;
}

half4 main(float2 xy) {
  float W = uSize.x;
  float2 p = float2(xy.x / W + uView.x, xy.y / W);
  float3 v = (1 - uView.y) * land(p, aP0, aP1, aP2, aH0, aH1, aM, aG, aQ);
  if (uView.y > 0) v += uView.y * land(p - float2(${PAN}, 0), bP0, bP1, bP2, bH0, bH1, bM, bG, bQ);

  float3 col = mix(uIn, uOut, clamp(distance(xy, uSize * float2(0.5, 0.6)) / (uSize.y * 0.8), 0, 1));
  float li = clamp(floor((v.x - 0.04) / 0.055 + 0.5), 0, ${LEVELS - 1});
  float L = 0.04 + li * 0.055;
  float dist = abs(v.x - L) / max(length(v.yz) / W, 0.00001); // points to the line
  bool bold = mod(li, 5) > 3.5;
  float line, alpha, glow; float3 ink, halo;
  if (uLook.x < 0.5) {
    line = bold ? 1.7 : 0.9; alpha = bold ? 1 : 0.8; ink = heat(L + 0.2); halo = heat(L) * 0.16;
  } else if (uLook.x < 1.5) {
    float h = uLook.y + li * 9 + uView.z * 22, al = 0.3 + 0.7 * min(1, li / 14);
    line = bold ? 1.9 : 1; alpha = al; ink = hsl(h, 0.95, bold ? 0.74 : 0.63); halo = hsl(h, 0.95, 0.6) * 0.12 * al;
  } else {
    line = bold ? 1.7 : 0.8; alpha = bold ? 1 : 0.5; ink = bold ? hsl(uLook.y, 0.55, 0.38) : float3(80, 52, 28) / 255; halo = float3(0);
  }
  glow = bold ? 7 : 4;
  col += halo * clamp((glow * 0.5 - dist) / uPx + 0.5, 0, 1);
  col = mix(col, ink, alpha * clamp((line * 0.5 - dist) / uPx + 0.5, 0, 1));
  return half4(half3(clamp(col, 0, 1)), 1);
}`;

/** A Land as flat uniform values, built once per card. */
export interface PackedLand { P0: number[]; P1: number[]; P2: number[]; H0: number[]; H1: number[]; M: number[]; G: number[]; Q: number[] }

export function packLand(l: Land): PackedLand {
  const pts = (l.pts ?? []).slice(0, MAX_PEAKS).flat(), h = l.ring?.hours ?? [];
  const fill = (a: number[], from: number) => Array.from({ length: 16 }, (_, i) => a[from + i] ?? 0);
  const g = l.globe, r = l.ring;
  return {
    P0: fill(pts, 0), P1: fill(pts, 16), P2: fill(pts, 32), H0: fill(h, 0), H1: fill(h, 16),
    M: [l.flat ? 1 : 0, l.noise, l.beat, l.hump ?? 0],
    G: g ? [g.cy, g.R, g.amp, g.lobes] : r ? [r.x, r.y, r.r, 0] : [0, 0, 0, 0],
    Q: [g?.dir ?? 0, g?.rip ?? 0, g ? 1 : r ? 2 : 0, l.humpY ?? 0],
  };
}

/** Which two cards the camera sits between, and how far. `camera` may overscroll past either end. */
export function blendAt(camera: number, n: number): { a: number; b: number; mix: number; shift: number } {
  'worklet';
  const c = Math.max(0, Math.min(n - 1, camera)), a = Math.floor(c);
  return { a, b: Math.min(n - 1, a + 1), mix: c - a, shift: (camera - a) * PAN };
}
