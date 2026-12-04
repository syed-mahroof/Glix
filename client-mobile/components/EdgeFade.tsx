// client-mobile/components/EdgeFade.tsx
// Soft fade at the left/right edges of a horizontal rail, so posters dissolve
// into the background instead of being hard-cut by the screen edge (the
// "scroll shadow" pattern). Two gradient overlays in the screen's background
// colour — no masking, no blur, no cost while scrolling. Place inside a
// relative wrapper around the list.

import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { withAlpha } from '../lib/theme';

export default function EdgeFade({ color, left = 16, right = 36 }: { color: string; left?: number; right?: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[color, withAlpha(color, 0)]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.edge, { left: 0, width: left }]} />
      <LinearGradient colors={[withAlpha(color, 0), color]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.edge, { right: 0, width: right }]} />
    </View>
  );
}

const styles = StyleSheet.create({ edge: { position: 'absolute', top: 0, bottom: 0 } });
