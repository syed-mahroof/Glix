// Mixtape finale: the share picture, then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { YearReview } from '../../../store/watchStore';
import { ShareStage } from '../shareKit';
import { MixtapeArt } from './MixtapeShare';
import { Blobs, display, Fade, Pop, useMx } from './mixtapeUi';

const SOLID = ['#E4FA1A', '#FF5A1F', '#E4FA1A'] as const;

export function MixtapeFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { look, font, block } = useMx();
  const { top, bottom } = useSafeAreaInsets();
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: SOLID[look] } : { borderColor: block.ink, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[display(font, 17, { letterSpacing: -0.3 }), { color: solid ? '#111' : block.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: block.bg }]} />
      <Blobs />
      {/* none: a tap on the picture still reaches the tap zones behind it */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Pop delay={150} style={StyleSheet.absoluteFill}>
          <ShareStage r={r} top={top + 62} bottom={bottom + 102} radius={0}><MixtapeArt r={r} /></ShareStage>
        </Pop>
      </View>
      <Fade delay={1000} style={[styles.buttons, { bottom: bottom + 40 }]}>
        {btn(sharing ? 'Preparing…' : 'Share', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </Fade>
    </>
  );
}

const styles = StyleSheet.create({
  buttons: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
