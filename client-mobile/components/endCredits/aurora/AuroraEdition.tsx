// Aurora: a calm free-scrolling story on drifting light and frosted glass. ScrollShell (parallax) drifts each
// card and plays the sections as they come into view; this file draws the sky, the glass title bar and the chrome.
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { creditCards, LOOK_NAMES } from '../../../lib/endCredits';
import { spokenLabel } from '../../../lib/endCreditsA11y';
import Snackbar from '../../Snackbar';
import { CloseButton } from '../EditionChrome';
import ScrollShell from '../shells/ScrollShell';
import { useEndCreditsEnv } from '../shells/useCardChange';
import { ShareCtx, useEditionShare } from '../shareKit';
import type { EditionProps } from '../types';
import { AuroraCard, holds } from './AuroraCards';
import { AuCtx, Glass, PALS, Sky, useAu } from './auroraUi';

/** The glass title bar: fades in once you scroll past the hero, and makes room for the share picture. */
function TitleBar({ shown, year, reduce }: { shown: boolean; year: number; reduce: boolean }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = reduce ? (shown ? 1 : 0) : withTiming(shown ? 1 : 0, { duration: 350 }); }, [shown, reduce, v]);
  const { pal } = useAu();
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (v.value - 1) * 14 }] }));
  return <Animated.View testID={shown ? 'au-bar-on' : 'au-bar-off'} style={st}><Glass style={styles.barGlass}><Text numberOfLines={1} style={[styles.barText, { color: pal.ink }]}>{`End Credits · ${year}`}</Text></Glass></Animated.View>;
}

export default function AuroraEdition({ review: r, theater, year, vol, look, tint, onClose, onBreakdown }: EditionProps) {
  const insets = useSafeAreaInsets();
  const cards = useMemo(() => creditCards(r, theater?.stats?.visits ?? 0), [r, theater]);
  const { reduceMotion } = useEndCreditsEnv();
  const [index, setIndex] = useState(0);
  const label = `VOL. ${vol} · ${LOOK_NAMES.aurora[look].toUpperCase()}`;
  const share = useEditionShare(year, label, tint);
  if (!cards.length) return null;
  const pal = PALS[look];
  return (
    <ShareCtx.Provider value={share}>
    <View style={[styles.root, { backgroundColor: pal.bg }]}>
      <Sky look={look} tint={tint} />
      <ScrollShell mode="parallax" cards={cards} labelFor={(k) => spokenLabel(k, r, theater)} holdable={(k) => holds(k, r, theater)} onIndexChange={setIndex}
        renderCard={(kind, _i, active) => (
          <AuCtx.Provider value={{ active, reduce: reduceMotion, look, tint, pal }}>
            <AuroraCard kind={kind} r={r} theater={theater} onBreakdown={onBreakdown} onShare={share.share} sharing={share.capturing} />
          </AuCtx.Provider>
        )} />
      <View pointerEvents="box-none" style={[styles.chrome, { top: insets.top + 14 }]}>
        <Text style={[styles.vol, { color: pal.ink }]}>{label}</Text>
        <CloseButton onClose={onClose} color={pal.ink} />
      </View>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.barWrap, { top: insets.top + 58 }]}>
        <AuCtx.Provider value={{ active: true, reduce: reduceMotion, look, tint, pal }}><TitleBar shown={index > 0 && index < cards.length - 1} year={year} reduce={reduceMotion} /></AuCtx.Provider>
      </View>
      <Snackbar visible={!!share.error} message={share.error ?? ''} onDismiss={share.clearError} />
    </View>
    </ShareCtx.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  chrome: { position: 'absolute', left: 22, right: 8, zIndex: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vol: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5, opacity: 0.9 },
  barWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 2 },
  barGlass: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16 },
  barText: { fontSize: 13, fontWeight: '600' },
});
