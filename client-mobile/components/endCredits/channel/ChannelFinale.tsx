// Late Night finale: "now signing off" box, then Share and Full breakdown.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { primeTime, watcherType } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { Body, Scene, useCh, vt } from './channelUi';

export function ChannelFinale({ r, tint, onBreakdown, onShare, sharing }: { r: YearReview; tint: string; onBreakdown(): void; onShare(): void; sharing: boolean }) {
  const { pal, font } = useCh();
  const { bottom } = useSafeAreaInsets();
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const btn = (text: string, onPress: () => void, solid: boolean, label: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.btn, solid ? { backgroundColor: pal.bar } : { borderColor: pal.bar, borderWidth: 2 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={vt(font, 24, { color: solid ? '#000' : pal.bar })}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Scene ch={99}>
        <Body bottomPad={110}>
          <Text numberOfLines={1} style={vt(font, 22, { color: pal.k, letterSpacing: 3 })}>NOW SIGNING OFF</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={vt(font, 66, { lineHeight: 60, color: pal.h3, marginTop: 6, marginBottom: 6 })}>{watcherType(r).title.toUpperCase()}</Text>
          <View style={[styles.chip, { backgroundColor: tint }]} />
          <View style={[styles.box, { borderColor: pal.boxLine }]}>
            <Text numberOfLines={1} style={vt(font, 23, { color: pal.boxInk })}>{`${Math.round(r.hours_watched || 0)} HRS · ${r.unique_shows ?? 0} SHOW${r.unique_shows === 1 ? '' : 'S'} · ${r.movies_watched ?? 0} FILM${r.movies_watched === 1 ? '' : 'S'}`}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={vt(font, 23, { color: pal.boxInk })}>{`#1 ${(lead?.title ?? '—').toUpperCase()}`}</Text>
            <Text numberOfLines={1} style={vt(font, 23, { color: pal.boxInk })}>{`PRIME TIME ${(primeTime(r.hour_counts) ?? '—').toUpperCase()}`}</Text>
          </View>
          <Text numberOfLines={1} style={vt(font, 26, { color: pal.bye, marginTop: 18 })}>{`SEE YOU NEXT SEASON, ${r.year + 1}_`}</Text>
        </Body>
      </Scene>
      {/* outside the scene: its dark edge and tracking bar would dim the buttons */}
      <View style={[styles.buttons, { bottom: bottom + 24 }]}>
        {btn(sharing ? 'Preparing…' : 'Share', onShare, true, `Share your ${r.year} End Credits`, sharing)}
        {btn('Full breakdown', onBreakdown, false, 'Full breakdown')}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  chip: { width: 48, height: 6, marginBottom: 12 },
  box: { borderWidth: 2, padding: 10 },
  buttons: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
