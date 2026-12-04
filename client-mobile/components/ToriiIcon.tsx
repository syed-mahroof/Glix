import React from 'react';
import Svg, { Path } from 'react-native-svg';

/** Anime icon: a minimal torii gate drawn to lucide's spec (24 viewBox,
 *  round caps/joins), so it sits beside the lucide TV/film/list icons.
 *  Lucide has no torii, hence the one custom glyph. */
export default function ToriiIcon({ color, size = 24, strokeWidth = 2 }: { color: string; size?: number; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 5c4 1 12 1 16 0" />
      <Path d="M5 9h14" />
      <Path d="M8 6v14" />
      <Path d="M16 6v14" />
      <Path d="M12 6v3" />
    </Svg>
  );
}
