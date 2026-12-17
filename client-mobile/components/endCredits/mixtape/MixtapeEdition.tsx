// Mixtape (2028): tap stories in kinetic type and flat colour blocks. TapStoryShell does the tapping,
// holding, auto-advance, dots and announcements; this file only draws cards and the chrome.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { creditCards, LOOK_NAMES } from '../../../lib/endCredits';
import { cardLabel } from '../../../lib/endCreditsA11y';
import { useEditionFont } from '../../../lib/useEditionFont';
import Snackbar from '../../Snackbar';
import { CloseButton } from '../EditionChrome';
import TapStoryShell from '../shells/TapStoryShell';
import { useEndCreditsEnv } from '../shells/useCardChange';
import type { EditionProps } from '../types';
import { chartLabel, MixtapeCard } from './MixtapeCards';
import { ShareFrame, useMixtapeShare } from './MixtapeShare';
import { blockFor, type HoldSource, MxCtx, Reveal } from './mixtapeUi';

const NO_HOLD: HoldSource = { get: () => null, subscribe: () => () => {} }; // inactive cards: never held

export default function MixtapeEdition({ review: r, theater, year, vol, look, tint, onClose, onBreakdown }: EditionProps) {
  const insets = useSafeAreaInsets();
  const cards = useMemo(() => creditCards(r, theater?.stats?.visits ?? 0), [r, theater]);
  const font = useEditionFont('mixtape') ? 'ArchivoBlack-Regular' : undefined;
  const { reduceMotion } = useEndCreditsEnv();
  const [index, setIndex] = useState(0);
  const src = useMemo(() => {
    let p: { x: number; y: number } | null = null;
    const subs = new Set<() => void>();
    return {
      get: () => p,
      subscribe: (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; },
      set: (n: { x: number; y: number } | null) => { p = n; subs.forEach((f) => f()); },
    };
  }, []);
  const share = useMixtapeShare(year);
  if (!cards.length) return null;
  const ink = cards[index] === 'topShow' ? '#fff' : blockFor(look, cards[index]).ink;
  return (
    <View style={styles.root}>
      <TapStoryShell cards={cards} labelFor={(k) => [cardLabel(k, r, theater), chartLabel(k, r, theater)].filter(Boolean).join(' ')} onIndexChange={setIndex} onHold={src.set} deck
        renderCard={(kind, _i, active, playing = false) => (
          <MxCtx.Provider value={{ active, reduce: reduceMotion, look, font, block: blockFor(look, kind), hold: active ? src : NO_HOLD, playing }}>
            <Reveal><MixtapeCard kind={kind} r={r} theater={theater} onBreakdown={onBreakdown} onShare={share.share} tint={tint} sharing={share.capturing} /></Reveal>
          </MxCtx.Provider>
        )} />
      <View pointerEvents="box-none" style={[styles.chrome, { top: insets.top + 14 }]}>
        <Text style={[styles.vol, { color: ink }]}>{`VOL. ${vol} · ${LOOK_NAMES.mixtape[look].toUpperCase()}`}</Text>
        <CloseButton onClose={onClose} color={ink} />
      </View>
      {share.capturing ? <ShareFrame r={r} look={look} vol={vol} tint={tint} font={font} frameRef={share.ref} /> : null}
      <Snackbar visible={!!share.error} message={share.error ?? ''} onDismiss={share.clearError} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1C0B3B' },
  chrome: { position: 'absolute', left: 22, right: 8, zIndex: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vol: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
});
