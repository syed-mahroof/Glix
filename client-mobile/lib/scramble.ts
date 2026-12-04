// client-mobile/lib/scramble.ts
// One frame of the "decrypt" reveal: the first `revealed` characters are
// real, the rest random glyphs. Whitespace stays whitespace so line breaks
// and word shapes hold still while the letters resolve.

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789#%&*+=?';

export function scrambleFrame(target: string, revealed: number, random: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < target.length; i++) {
    const ch = target[i];
    out += i < revealed || /\s/.test(ch) ? ch : GLYPHS[Math.floor(random() * GLYPHS.length)];
  }
  return out;
}
