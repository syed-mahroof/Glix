// Marquee bulb positions: clockwise round a w x h sign, one bulb on every corner, even spacing per side.
// Ported from the mockup's [data-bulbs] block. Points are bulb CENTRES; offset a bulb view by half its size.
export function bulbPositions(w: number, h: number, inset = 11, gap = 17): { x: number; y: number }[] {
  const iw = w - 2 * inset, ih = h - 2 * inset;
  const nx = Math.max(2, Math.round(iw / gap)), ny = Math.max(2, Math.round(ih / gap));
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < nx; i++) out.push({ x: inset + (iw * i) / nx, y: inset });
  for (let j = 0; j < ny; j++) out.push({ x: inset + iw, y: inset + (ih * j) / ny });
  for (let i = 0; i < nx; i++) out.push({ x: inset + iw - (iw * i) / nx, y: inset + ih });
  for (let j = 0; j < ny; j++) out.push({ x: inset, y: inset + ih - (ih * j) / ny });
  return out;
}
