// Box Office (2030): a sideways paged carousel of marquee sign, boards, letterboard and ticket.
// PagerShell (peek) does paging, dots, haptics and announcements; this file draws the cards, tilts the neighbours
// from the shell's scroll offset (UI thread), and owns the chrome.
import React, { useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { creditCards, LOOK_NAMES } from '../../../lib/endCredits';
import { spokenLabel } from '../../../lib/endCreditsA11y';
import { useEditionFont } from '../../../lib/useEditionFont';
import Snackbar from '../../Snackbar';
import { CloseButton } from '../EditionChrome';
import PagerShell, { PEEK_STEP } from '../shells/PagerShell';
import { useEndCreditsEnv } from '../shells/useCardChange';
import type { EditionProps } from '../types';
import { isHoldable, MarqueeCard } from './MarqueeCards';
import { ShareFrame, useMarqueeShare } from './MarqueeShare';
import { MqCtx, palFor } from './marqueeUi';

/** Neighbouring cards lean away and shrink a little as they slide in; no effect under Reduce Motion. */
function Tilt({ i, step, scroll, children }: { i: number; step: number; scroll: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const p = (scroll.value - i * step) / step;
    return { transform: [{ scale: interpolate(p, [-1, 0, 1], [0.92, 1, 0.92], 'clamp') }, { rotate: `${interpolate(p, [-1, 0, 1], [4, 0, -4], 'clamp')}deg` }] };
  });
  return <Animated.View style={[styles.card, style]}>{children}</Animated.View>;
}

export default function MarqueeEdition({ review: r, theater, year, vol, look, tint, onClose, onBreakdown }: EditionProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cards = useMemo(() => creditCards(r, theater?.stats?.visits ?? 0), [r, theater]);
  const font = useEditionFont('marquee') ? 'BebasNeue-Regular' : undefined;
  const { reduceMotion } = useEndCreditsEnv();
  const scroll = useSharedValue(0);
  const share = useMarqueeShare(year);
  const pal = palFor(look);
  if (!cards.length) return null;
  return (
    <View style={[styles.root, { backgroundColor: pal.bg[1] }]}>
      <PagerShell axis="x" peek scrollOffset={scroll} cards={cards} labelFor={(k) => spokenLabel(k, r, theater)} holdable={(k) => isHoldable(k, r, theater)}
        renderCard={(kind, i, active) => {
          const body = <MarqueeCard kind={kind} r={r} tint={tint} theater={theater} onBreakdown={onBreakdown} onShare={share.share} sharing={share.capturing} />;
          return (
            <MqCtx.Provider value={{ look, pal, font, active, reduce: reduceMotion }}>
              {reduceMotion
                ? <View testID={`mq-card-${kind}`} style={styles.card}>{body}</View>
                : <Tilt i={i} step={width * PEEK_STEP} scroll={scroll}><View testID={`mq-card-${kind}`} style={styles.fill}>{body}</View></Tilt>}
            </MqCtx.Provider>
          );
        }} />
      <View pointerEvents="box-none" style={[styles.chrome, { top: insets.top + 14 }]}>
        <Text style={[styles.vol, { color: pal.bar }]}>{`VOL. ${vol} · ${LOOK_NAMES.marquee[look].toUpperCase()}`}</Text>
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
  card: { flex: 1, marginHorizontal: 6, marginTop: 4, borderRadius: 22, overflow: 'hidden' },
  chrome: { position: 'absolute', left: 22, right: 8, zIndex: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vol: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
});
