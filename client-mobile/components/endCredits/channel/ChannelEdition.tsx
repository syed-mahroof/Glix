// Late Night (2031): vertical reels, one channel per card. PagerShell does paging, dots, haptics and announcements;
// this file draws the cards (each with a static burst on arrival) and owns the chrome.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { creditCards, LOOK_NAMES } from '../../../lib/endCredits';
import { cardLabel, detailLabel, spokenLabel } from '../../../lib/endCreditsA11y';
import { useEditionFont } from '../../../lib/useEditionFont';
import Snackbar from '../../Snackbar';
import { CloseButton } from '../EditionChrome';
import PagerShell from '../shells/PagerShell';
import { useEndCreditsEnv } from '../shells/useCardChange';
import type { EditionProps } from '../types';
import { ChannelCard, infosFor } from './ChannelCards';
import { guideRows } from './ChannelGuide';
import { ShareFrame, useChannelShare } from './ChannelShare';
import { ChCtx, palFor } from './channelUi';

export default function ChannelEdition({ review: r, theater, year, vol, look, tint, onClose, onBreakdown }: EditionProps) {
  const insets = useSafeAreaInsets();
  const cards = useMemo(() => creditCards(r, theater?.stats?.visits ?? 0), [r, theater]);
  const font = useEditionFont('channel') ? 'VT323-Regular' : undefined;
  const { reduceMotion } = useEndCreditsEnv();
  const share = useChannelShare(year);
  const pal = palFor(look);
  if (!cards.length) return null;
  return (
    <View style={[styles.root, { backgroundColor: pal.bg }]}>
      <PagerShell axis="y" cards={cards} labelFor={(k) => (k === 'topShow'
          ? [cardLabel(k, r, theater), detailLabel('topShows', r, theater), guideRows(r).flatMap((x) => x.info?.lines ?? []).find((l) => l.startsWith('Longest:'))].filter(Boolean).join(' ')
          : spokenLabel(k, r, theater))}
        holdable={(k) => infosFor(k, r).some(Boolean)}
        renderCard={(kind, i, active) => (
          <ChCtx.Provider value={{ look, pal, font, active, reduce: reduceMotion, year: r.year }}>
            <View testID={`ch-card-${kind}`} style={styles.fill}>
              <ChannelCard kind={kind} r={r} tint={tint} theater={theater} ch={20 + i} onBreakdown={onBreakdown} onShare={share.share} sharing={share.capturing} />
            </View>
          </ChCtx.Provider>
        )} />
      <View pointerEvents="box-none" style={[styles.chrome, { top: insets.top + 14 }]}>
        <Text style={[styles.vol, { color: pal.bar }]}>{`VOL. ${vol} · ${LOOK_NAMES.channel[look].toUpperCase()}`}</Text>
        <CloseButton onClose={onClose} color={pal.bar} />
      </View>
      {share.capturing ? <ShareFrame r={r} look={look} vol={vol} tint={tint} font={font} frameRef={share.ref} /> : null}
      <Snackbar visible={!!share.error} message={share.error ?? ''} onDismiss={share.clearError} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  chrome: { position: 'absolute', left: 22, right: 8, zIndex: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vol: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
});
