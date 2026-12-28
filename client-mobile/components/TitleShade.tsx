// client-mobile/components/TitleShade.tsx
// Light theme only: the dark shade behind a title that lies on its own artwork
// (show, movie and episode pages), and the colours for the words on it.
// Without it, near-black titles sat on dark blurred art (about 1.1:1).
// Dark theme and pages without artwork draw nothing and keep their colours.

import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';

import { darkTheme, useAppTheme, withAlpha, type AppTheme, type ThemeColors } from '../lib/theme';

/** Black behind the words. The smallest text still reads at 4.5:1 over white art. */
export const SHADE = 0.72;
const RISE = 106;
// Dark turns to page colour within the gap above the next section, so that
// section's dark heading never lies on the shade.
const TAIL = 150;

/** Colours for words that lie on the shade. */
export function titleInk(theme: AppTheme, path: string | null | undefined): ThemeColors {
  return theme.name === 'light' && path ? darkTheme.colors : theme.colors;
}

/** Render first inside the title block. `start`: how far down the block the
 *  words begin. `extend`: how far below the block the shade stays dark. */
export default function TitleShade({ path, start = 0, extend = 0 }: { path: string | null | undefined; start?: number; extend?: number }) {
  const { theme } = useAppTheme();
  // One gradient over the measured height: stacked pieces can leave a hairline
  // where they meet. The first value is only a guess for the first frame.
  const [height, setHeight] = useState(420);
  if (theme.name === 'dark' || !path) return null;
  const black = (a: number) => withAlpha('#000000', SHADE * a);
  const end = Math.max(RISE, height - TAIL);
  return (
    <LinearGradient
      testID="title-shade"
      pointerEvents="none"
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      colors={[black(0), black(0.18), black(0.58), black(0.88), black(1), black(1), withAlpha(theme.colors.bg, 0.8), withAlpha(theme.colors.bg, 0)]}
      locations={[0, (0.25 * RISE) / height, (0.55 * RISE) / height, (0.8 * RISE) / height, RISE / height, end / height, (end + 0.2 * TAIL) / height, 1]}
      style={[styles.shade, { top: start - RISE, bottom: -extend - TAIL }]}
    />
  );
}

const styles = StyleSheet.create({
  // Wider than the page: the episode title block slides sideways with a swipe.
  shade: { position: 'absolute', left: -140, right: -140 },
});
