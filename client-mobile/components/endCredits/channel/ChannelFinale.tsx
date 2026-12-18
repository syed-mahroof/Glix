// Late Night finale: the share picture, then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { YearReview } from '../../../store/watchStore';
import { ShareStage } from '../shareKit';
import { ChannelArt } from './ChannelShare';
import { Scene, useCh, vt } from './channelUi';

export function ChannelFinale({ r, onBreakdown, onShare, sharing }: { r: YearReview; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { pal, font } = useCh();
  const { top, bottom } = useSafeAreaInsets();
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: pal.bar } : { borderColor: pal.bar, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={vt(font, 24, { color: solid ? '#000' : pal.bar })}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Scene ch={99} />
      {/* outside the scene: its dark edge and tracking bar would dim the picture and the buttons */}
      <ShareStage r={r} top={top + 62} bottom={bottom + 86}><ChannelArt r={r} /></ShareStage>
      <View style={[styles.buttons, { bottom: bottom + 24 }]}>
        {btn(sharing ? 'Preparing…' : 'Share', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  buttons: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
