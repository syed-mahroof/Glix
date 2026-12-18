// Aurora finale: the share picture, then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { YearReview } from '../../../store/watchStore';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { ShareStage } from '../shareKit';
import { AuroraArt } from './AuroraShare';
import { Rise, useAu } from './auroraUi';

export function AuroraFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { pal } = useAu();
  const { top, bottom } = useSafeAreaInsets();
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: pal.accent } : { borderColor: pal.ink, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.btnText, { color: solid ? '#111' : pal.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Rise delay={150} style={StyleSheet.absoluteFill}>
        <ShareStage r={r} top={top + 62} bottom={bottom + X_DOTS_BOTTOM + 62}><AuroraArt r={r} /></ShareStage>
      </Rise>
      <Rise delay={900} style={[styles.buttons, { bottom: bottom + X_DOTS_BOTTOM }]}>
        {btn(sharing ? 'Preparing…' : 'Share ↗', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </Rise>
    </>
  );
}

const styles = StyleSheet.create({
  buttons: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnText: { fontSize: 16, fontWeight: '700' },
});
