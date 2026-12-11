// Edition look -> TerrainCanvas look. Edition: 0 Contour, 1 Heat, 2 Atlas.
// Canvas: 0 heat ramp + glow, 1 tint-rainbow lines, 2 paper.
export const canvasLook = (look: 0 | 1 | 2): 0 | 1 | 2 => (look === 0 ? 1 : look === 1 ? 0 : 2);
