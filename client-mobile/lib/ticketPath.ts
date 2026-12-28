// Outline of the movie ticket: a body and a tear-off stub that meet at a
// punched seam. Drawn from the measured size, so a row made taller by large
// system text keeps round holes and corners instead of a stretched picture.

export const STUB_WIDTH = 68;
const CORNER = 16;
const NOTCH = 8;
const HOLE = 1.9;
const PITCH = 7.6;

/** Half-punched holes down the seam at `x`; `up` draws them bottom to top. */
function holes(h: number, x: number, up = false): string {
  const span = h - NOTCH * 2;
  const n = Math.max(1, Math.round(span / PITCH));
  const gap = span / n;
  const r = up ? HOLE : -HOLE;
  return Array.from({ length: n }, (_, i) => {
    const y = NOTCH + gap * (up ? n - i - 0.5 : i + 0.5);
    return `V${(y + r).toFixed(2)}A${HOLE} ${HOLE} 0 0 0 ${x} ${(y - r).toFixed(2)}`;
  }).join('');
}

export function ticketBody(w: number, h: number): string {
  return `M${CORNER} 0H${w - NOTCH}A${NOTCH} ${NOTCH} 0 0 0 ${w} ${NOTCH}${holes(h, w)}V${h - NOTCH}` +
    `A${NOTCH} ${NOTCH} 0 0 0 ${w - NOTCH} ${h}H${CORNER}A${CORNER} ${CORNER} 0 0 1 0 ${h - CORNER}V${CORNER}` +
    `A${CORNER} ${CORNER} 0 0 1 ${CORNER} 0Z`;
}

export function ticketStub(h: number): string {
  const w = STUB_WIDTH;
  return `M${NOTCH} 0H${w - CORNER}A${CORNER} ${CORNER} 0 0 1 ${w} ${CORNER}V${h - CORNER}` +
    `A${CORNER} ${CORNER} 0 0 1 ${w - CORNER} ${h}H${NOTCH}A${NOTCH} ${NOTCH} 0 0 0 0 ${h - NOTCH}${holes(h, 0, true)}V${NOTCH}` +
    `A${NOTCH} ${NOTCH} 0 0 0 ${NOTCH} 0Z`;
}
