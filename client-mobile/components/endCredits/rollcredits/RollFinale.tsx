// Roll Credits finale: the iris-out end frame (its glow is the personal tint), the share picture, then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { overlayAlphaForWhite } from '../../../lib/endCreditsTint';
import type { YearReview } from '../../../store/watchStore';
import { X_DOTS_BOTTOM } from '../EditionChrome';
import { ShareStage } from '../shareKit';
import { RollArt } from './RollShare';
import { Backdrop, Slow, useRc } from './rollUi';

/** The end-frame glow: stacked ellipses in the tint, a dark doorway, and an overlay that keeps light type at 4.5:1. */
export function Glow({ tint }: { tint: string }) {
  const { width: W, height: H } = useWindowDimensions();
  const ell = (k: number, o: number) => <View style={{ position: 'absolute', alignSelf: 'center', top: H * 0.38 - H * 0.3 * k, width: W * 1.5 * k, height: H * 0.6 * k, borderRadius: W, backgroundColor: tint, opacity: o }} />;
  return (
    <View testID="rc-glow" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: 'transparent' }]}>
      {ell(1, 0.22)}{ell(0.7, 0.3)}{ell(0.4, 0.4)}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${overlayAlphaForWhite(tint)})` }]} />
      <View style={[styles.door, { top: H * 0.44 }]} />
    </View>
  );
}

export function RollFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const rc = useRc();
  const { top, bottom } = useSafeAreaInsets();
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: '#efe7d6' } : { borderColor: rc.pal.ink, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.btnText, { color: solid ? '#111' : rc.pal.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Backdrop />
      <Glow tint={rc.tint} />
      <Slow delay={500} style={StyleSheet.absoluteFill}>
        <ShareStage r={r} top={top + 62} bottom={bottom + X_DOTS_BOTTOM + 62} radius={4}><RollArt r={r} /></ShareStage>
      </Slow>
      <Slow delay={1200} style={[styles.buttons, { bottom: bottom + X_DOTS_BOTTOM }]}>
        {btn(sharing ? 'Preparing…' : 'Share the poster ↗', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </Slow>
    </>
  );
}

const styles = StyleSheet.create({
  door: { position: 'absolute', alignSelf: 'center', width: 120, height: 190, borderTopLeftRadius: 60, borderTopRightRadius: 60, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, backgroundColor: '#160a04' },
  buttons: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnText: { fontSize: 16, fontWeight: '700' },
});
