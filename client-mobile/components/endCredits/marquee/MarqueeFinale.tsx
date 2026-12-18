// Box Office finale: the share picture, then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { YearReview } from '../../../store/watchStore';
import { ShareStage } from '../shareKit';
import { MarqueeArt } from './MarqueeShare';
import { bebas, Scene, useMq } from './marqueeUi';

export function MarqueeFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { pal, font } = useMq();
  const { top, bottom } = useSafeAreaInsets();
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: pal.bar } : { borderColor: pal.bar, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[bebas(font, 20, { letterSpacing: 1 }), { color: solid ? '#111' : pal.bar }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Scene />
      <ShareStage r={r} top={top + 62} bottom={bottom + 86}><MarqueeArt r={r} /></ShareStage>
      <View style={[styles.buttons, { bottom: bottom + 24 }]}>
        {btn(sharing ? 'Preparing…' : 'Share', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  buttons: { position: 'absolute', left: 18, right: 18, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
