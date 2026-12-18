// Roll Credits (2029): one vertical credit roll that rolls by itself. ScrollShell does the rolling
// (finger scrubs, rolls on again 1.5 s after release), and the announcements; this
// file draws the credit cards and the chrome.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { creditCards, LOOK_NAMES } from '../../../lib/endCredits';
import { spokenLabel } from '../../../lib/endCreditsA11y';
import { useEditionFont } from '../../../lib/useEditionFont';
import Snackbar from '../../Snackbar';
import { CloseButton, PlayPause } from '../EditionChrome';
import ScrollShell from '../shells/ScrollShell';
import { useEndCreditsEnv } from '../shells/useCardChange';
import type { EditionProps } from '../types';
import { holdable, RollCard } from './RollCards';
import { ShareFrame, useRollShare } from './RollShare';
import { PALS, RcCtx, Subtitle, useSaid } from './rollUi';

export default function RollCreditsEdition({ review: r, theater, year, vol, look, tint, onClose, onBreakdown }: EditionProps) {
  const insets = useSafeAreaInsets();
  const cards = useMemo(() => creditCards(r, theater?.stats?.visits ?? 0), [r, theater]);
  const loaded = useEditionFont('rollcredits');
  const font = loaded ? 'CormorantGaramond-Medium' : undefined;
  const italic = loaded ? 'CormorantGaramond-MediumItalic' : undefined;
  const { reduceMotion, screenReader } = useEndCreditsEnv();
  const share = useRollShare(year);
  const said = useSaid();
  const [playing, setPlaying] = useState(true);
  const [index, setIndex] = useState(0);
  if (!cards.length) return null;
  const pal = PALS[look];
  return (
    <View style={[styles.root, { backgroundColor: pal.bg }]}>
      <ScrollShell mode="roll" cards={cards} playing={playing} onIndexChange={setIndex} labelFor={(k) => spokenLabel(k, r, theater)} holdable={(k) => holdable(k, r, theater)}
        renderCard={(kind, _i, active) => (
          <RcCtx.Provider value={{ active, reduce: reduceMotion, look, font, italic, tint, pal, say: said.say }}>
            <RollCard kind={kind} r={r} theater={theater} onBreakdown={onBreakdown} onShare={share.share} sharing={share.capturing} />
          </RcCtx.Provider>
        )} />
      <Subtitle store={said} reduce={reduceMotion} italic={italic} />
      <View pointerEvents="box-none" style={[styles.chrome, { top: insets.top + 14 }]}>
        <Text style={[styles.vol, { color: pal.ink }]}>{`VOL. ${vol} · ${LOOK_NAMES.rollcredits[look].toUpperCase()}`}</Text>
        <View style={styles.buttons}>
          {reduceMotion || screenReader || index >= cards.length - 1 ? null : <PlayPause playing={playing} onToggle={() => setPlaying((p) => !p)} color={pal.ink} />}
          <CloseButton onClose={onClose} color={pal.ink} />
        </View>
      </View>
      {share.capturing ? <ShareFrame r={r} look={look} vol={vol} tint={tint} font={font} italic={italic} frameRef={share.ref} /> : null}
      <Snackbar visible={!!share.error} message={share.error ?? ''} onDismiss={share.clearError} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  chrome: { position: 'absolute', left: 22, right: 8, zIndex: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttons: { flexDirection: 'row' },
  vol: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5, opacity: 0.9 },
});
