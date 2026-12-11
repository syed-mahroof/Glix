// The three Late Night looks (mockup .ch, .ch.v2, .ch.v3): Broadcast, VHS, Teletext.
export interface Pal {
  bg: string; bar: string; osd: string; ink: string; k: string; hero: string; label: string; meta: string;
  gdBg: string; gdLine: string; gdHd: string; gdHdInk: string; gdT: string; gdTInk: string; gdRow: string; gdS: string; gdSub: string;
  boxLine: string; boxInk: string; bye: string; h3: string;
}
export const PALS: readonly [Pal, Pal, Pal] = [
  { bg: '#030503', bar: '#7dff7d', osd: '#5bff5b', ink: '#d8ffd0', k: '#5bff5b', hero: '#b8ff9e', label: '#d8ffd0', meta: '#9dff8a',
    gdBg: '#0d1460', gdLine: '#3346d6', gdHd: '#3346d6', gdHdInk: '#ffe14d', gdT: '#1a238f', gdTInk: '#ffe14d', gdRow: '#0a0f45', gdS: '#fff', gdSub: '#b4c2ff',
    boxLine: '#5bff5b', boxInk: '#c8ffbe', bye: '#ffe14d', h3: '#fff' },
  { bg: '#030503', bar: '#fff', osd: '#fff', ink: '#d8ffd0', k: '#00e5ff', hero: '#fff', label: '#00e5ff', meta: '#00e5ff',
    gdBg: '#1a0d2e', gdLine: '#ff2bd6', gdHd: '#ff2bd6', gdHdInk: '#fff', gdT: '#2a1450', gdTInk: '#00e5ff', gdRow: '#12081f', gdS: '#fff', gdSub: '#d9a7ff',
    boxLine: '#ff2bd6', boxInk: '#fff', bye: '#ff2bd6', h3: '#fff' },
  { bg: '#000', bar: '#ffff00', osd: '#ffff00', ink: '#d8ffd0', k: '#ff00ff', hero: '#ffff00', label: '#00ffff', meta: '#00ff00',
    gdBg: '#000', gdLine: '#000', gdHd: '#0000ff', gdHdInk: '#ffff00', gdT: '#000', gdTInk: '#00ff00', gdRow: '#000', gdS: '#fff', gdSub: '#00ffff',
    boxLine: '#00ffff', boxInk: '#fff', bye: '#00ff00', h3: '#ffff00' },
];

/** Flash budget: nothing here toggles faster than ~1.4 Hz (limit: 3 flashes/s). The mockup's 0.7 s RGB-split step becomes a smooth slide with this period. */
export const JITTER_PERIOD_MS = 800;
export const BURST_MS = 220; // static burst on a card change: one fade-out, never repeated
export const ROLL_MS = 3800;
export const TRACK_MS = 2200;
