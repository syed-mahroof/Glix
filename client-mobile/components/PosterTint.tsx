// client-mobile/components/PosterTint.tsx
// The colour of a poster behind a card: a very small copy, blurred, under a
// wash that keeps the words readable (white on the brightest poster stays
// above 4.5:1). Slow phones and Reduce Motion get nothing here, so the card's
// own glass shows and no second image is decoded.

import { Image } from 'expo-image';
import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme, withAlpha } from '../lib/theme';

/** Quiet text on a tinted card: the theme's own grey is too faint there. */
export const TINT_QUIET = { dark: 'rgba(255, 255, 255, 0.88)', light: 'rgba(17, 19, 8, 0.8)' } as const;

function PosterTint({ path }: { path: string | null | undefined }) {
  const { theme } = useAppTheme();
  const still = usePrefersReducedMotion();
  if (!path || still) return null;
  return (
    <View pointerEvents="none" style={styles.clip}>
      <Image
        source={{ uri: `https://image.tmdb.org/t/p/w92${path}` }}
        style={styles.image}
        contentFit="cover"
        blurRadius={14}
        recyclingKey={path}
        cachePolicy="memory-disk"
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.colors.bg, theme.name === 'dark' ? 0.58 : 0.78) }]} />
    </View>
  );
}

export default memo(PosterTint);

const styles = StyleSheet.create({
  clip: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  // Past the edges, so the blur's own dark rim stays outside the card.
  image: { position: 'absolute', left: -24, right: -24, top: -24, bottom: -24 },
});
