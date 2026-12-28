// client-mobile/components/ArtworkWash.tsx
// "Ambient wash" (2026-12-01, Apple TV / Spotify / Netflix): a title's own
// artwork, blurred, carries its colour past the art and eases into the page
// colour, so the content below sits inside the film's light instead of on a
// flat page. Shared by the Discover hero (HeroCarousel) and the title screens
// (movie, show, season, list detail, Theater watches).
//
// Two shapes:
//   • artHeight > 0 — there is a sharp photo (a backdrop) of that height at
//     the top of the same parent. Render this AFTER the photo and BEFORE the
//     content: it draws a progressive blur over the photo's bottom edge, then
//     the colour continues `washHeight` px below and fades out, underneath the
//     content that follows.
//   • artHeight = 0 — no photo (screens with only a poster): the colour starts
//     at the top of the screen. A floor of page colour keeps header text over
//     it readable.
//
// Cost: one small (w300) blurred image; every layer shares it, so on device it
// decodes once. No animation, no re-render.

import MaskedView from '@react-native-masked-view/masked-view';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useAppTheme, withAlpha } from '../lib/theme';

// Blurred, w300 looks the same as w1280 and decodes ~20x cheaper.
export const BLEED_BASE_URL = 'https://image.tmdb.org/t/p/w300';
export const BLUR = 20;
// Blurred layers run this far past each side of the screen. A blur fades to
// transparent over ~2× its radius at the image's own edges; at exactly screen
// width that showed the page through as pale bands down both sides (obvious
// on light paper). Parents clip the overscan.
export const EDGE = BLUR * 2;

export interface WashStyle {
  /** Photo-bottom fade height, and how fast it ramps (opacity exponent). */
  band: number;
  curve: number;
  /** How far the colour continues below the photo (Discover hero). */
  wash: number;
  /** Caption scrim, from `scrimTop` × photo height down to the photo's edge. */
  scrimTop: number;
  scrim: readonly [string, string, ...string[]];
  scrimStops: readonly [number, number, ...number[]];
  /** Page-colour alpha at each stop of the wash fade. */
  fade: number[];
  fadeStops: number[];
  sheen: boolean;
}

//   • dark  — the colour eases to black.
//   • light — the colour eases through a pastel tint into the paper; the
//     scrim fades to clear at the photo's edge so black never meets paper
//     (that is what turns grey), and a faint white sheen keeps the pastel
//     luminous instead of dusty.
export const DARK_WASH: WashStyle = {
  band: 150,
  curve: 1.2,
  // Same run as the title screens' washHeight (340): 220 ended the colour
  // visibly under For You (2026-12-05).
  wash: 340,
  scrimTop: 0.35,
  // Ends on the fade's first stop (0.14) so there is no step at the seam.
  scrim: ['transparent', 'rgba(0,0,0,0.34)', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.14)'],
  scrimStops: [0, 0.55, 0.85, 1],
  fade: [0.14, 0.2, 0.32, 0.5, 0.7, 0.86, 0.96, 1],
  fadeStops: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1],
  sheen: false,
};

export const LIGHT_WASH: WashStyle = {
  band: 170,
  curve: 1.15,
  wash: 340,
  scrimTop: 0.4,
  scrim: ['transparent', 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0.14)', 'rgba(0,0,0,0)'],
  scrimStops: [0, 0.5, 0.82, 1],
  // Slow start: a fast ramp right under the photo reads as a step against
  // the caption scrim just above it.
  fade: [0, 0.06, 0.2, 0.42, 0.66, 0.84, 0.96, 1],
  fadeStops: [0, 0.14, 0.3, 0.46, 0.62, 0.78, 0.92, 1],
  sheen: true,
};

// Page colour under a poster-only wash at its top edge, so a header's text
// stays readable on a busy poster's colours.
const POSTER_FLOOR = { dark: 0.3, light: 0.45 } as const;

/** One clipped window onto the blurred, low-res artwork. Every layer uses the
 *  same source and blur, so they share one cached decode. `layerH` is taller
 *  than the window so the blur's own darkened bottom edge sits below anything
 *  visible; EDGE does the same at the sides. */
export function BlurLayer({
  uri,
  top,
  h,
  layerH,
  opacity = 1,
  recyclingKey,
}: {
  uri: string;
  top: number;
  h: number;
  layerH: number;
  opacity?: number;
  recyclingKey: string;
}) {
  return (
    <View style={[styles.clip, { top, height: h }]}>
      <Image
        source={{ uri }}
        style={[styles.layer, { top: -top, height: layerH, opacity }]}
        contentFit="cover"
        blurRadius={BLUR}
        recyclingKey={recyclingKey}
        cachePolicy="memory-disk"
      />
    </View>
  );
}

// Progressive-blur band (2026-12-05): one blurred copy faded in by a smooth
// gradient mask. Replaces 12 flat-opacity strips whose edges showed as
// horizontal lines. MaskedView on device; a CSS mask on web, where the
// library renders only the mask element.
const MASK_STEPS = 16;
function maskStops(curve: number) {
  const t = Array.from({ length: MASK_STEPS + 1 }, (_, i) => i / MASK_STEPS);
  return { t, alpha: t.map((x) => Math.pow(x, curve)) };
}

/** The blurred copy over the bottom `band` px of a photo that ends at
 *  `bottom`, transparent at the top and opaque at the photo's edge, where it
 *  meets the same layer continuing below with no seam. */
export function BlurBand({
  uri,
  bottom,
  band,
  layerH,
  curve,
  recyclingKey,
}: {
  uri: string;
  bottom: number;
  band: number;
  layerH: number;
  curve: number;
  recyclingKey: string;
}) {
  const top = bottom - band;
  const { t, alpha } = maskStops(curve);
  const image = (
    <Image
      source={{ uri }}
      style={[styles.layer, { top: -top, height: layerH }]}
      contentFit="cover"
      blurRadius={BLUR}
      recyclingKey={recyclingKey}
      cachePolicy="memory-disk"
    />
  );
  if (Platform.OS === 'web') {
    const mask = `linear-gradient(${alpha.map((a, i) => `rgba(0,0,0,${a.toFixed(3)}) ${(t[i] * 100).toFixed(2)}%`).join(', ')})`;
    return (
      <View pointerEvents="none" style={[styles.clip, { top, height: band }, { maskImage: mask, WebkitMaskImage: mask } as object]}>
        {image}
      </View>
    );
  }
  return (
    <MaskedView
      pointerEvents="none"
      style={[styles.clip, { top, height: band }]}
      maskElement={
        <LinearGradient
          colors={alpha.map((a) => `rgba(0,0,0,${a})`) as unknown as readonly [string, string, ...string[]]}
          locations={t as unknown as readonly [number, number, ...number[]]}
          style={StyleSheet.absoluteFill}
        />
      }
    >
      {image}
    </MaskedView>
  );
}

interface Props {
  /** TMDB image path (backdrop or poster). Renders nothing without one. */
  path: string | null | undefined;
  /** Height of the sharp photo above (0 = poster-only, no photo). */
  artHeight: number;
  /** How far the colour runs below the photo (or from the top, if none). */
  washHeight: number;
}

function ArtworkWash({ path, artHeight, washHeight }: Props) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  if (!path) return null;

  const isDark = theme.name === 'dark';
  const wash = isDark ? DARK_WASH : LIGHT_WASH;
  const uri = `${BLEED_BASE_URL}${path}`;
  const key = `${path}-wash`;
  const layerH = artHeight + washHeight + 60;
  const band = Math.min(wash.band, artHeight * 0.5);
  const floor = artHeight > 0 ? 0 : POSTER_FLOOR[isDark ? 'dark' : 'light'];
  const fade = wash.fade.map((a) => withAlpha(c.bg, floor + (1 - floor) * a));

  return (
    <View pointerEvents="none" style={[styles.root, { height: artHeight + washHeight }]}>
      {artHeight > 0 && (
        <>
          {/* 1 px longer, under the layer below: with no overlap a hairline can
              show at the photo's edge on uneven screen densities. The colour layer
              ends 1 px before the fade over it, for the same reason. */}
          <BlurBand uri={uri} bottom={artHeight + 1} band={band + 1} layerH={layerH} curve={wash.curve} recyclingKey={key} />
          {/* Ends on the fade's first stop, so the photo meets the wash with
              no step (dark: 14% black; light: clear). */}
          <LinearGradient
            colors={[withAlpha(c.bg, 0), fade[0]]}
            style={[styles.clip, { top: artHeight - band, height: band }]}
          />
        </>
      )}
      <BlurLayer uri={uri} top={artHeight} h={washHeight - 1} layerH={layerH} recyclingKey={key} />
      {wash.sheen && (
        <LinearGradient
          colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']}
          locations={[0, 0.5, 1]}
          style={[styles.clip, { top: artHeight, height: washHeight }]}
        />
      )}
      <LinearGradient
        colors={fade as unknown as readonly [string, string, ...string[]]}
        locations={wash.fadeStops as unknown as readonly [number, number, ...number[]]}
        style={[styles.clip, { top: artHeight, height: washHeight }]}
      />
    </View>
  );
}

export default React.memo(ArtworkWash);

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  clip: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  layer: {
    position: 'absolute',
    left: -EDGE,
    right: -EDGE,
  },
});
