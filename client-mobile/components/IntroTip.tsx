// client-mobile/components/IntroTip.tsx
// A one-time "New" callout next to a feature the user hasn't met yet. Shows
// until closed (or until the caller marks it seen because the feature was
// used), then never again on this device. Hidden until the prefs store has
// rehydrated so a closed tip never flashes back on launch.

import { X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import PressableScale from './PressableScale';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme, withAlpha } from '../lib/theme';
import { usePreferencesStore } from '../store/preferencesStore';

function useHydrated() {
  const [ready, setReady] = useState(() => usePreferencesStore.persist.hasHydrated());
  useEffect(() => {
    if (ready) return;
    return usePreferencesStore.persist.onFinishHydration(() => setReady(true));
  }, [ready]);
  return ready;
}

export default function IntroTip({ id, title, body }: { id: string; title: string; body: string }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const still = usePrefersReducedMotion();
  const hydrated = useHydrated();
  const seen = usePreferencesStore((s) => !!s.seenTips[id]);
  const markTipSeen = usePreferencesStore((s) => s.markTipSeen);
  if (!hydrated || seen) return null;
  return (
    <Animated.View entering={still ? undefined : FadeIn.duration(260).delay(300)}
      style={[styles.tip, { backgroundColor: withAlpha(c.accentFill, 0.08), borderColor: withAlpha(c.accentFill, 0.35) }]}>
      <View style={[styles.chip, { backgroundColor: c.accentFill }]}><Text style={[styles.chipText, { color: c.onAccent }]}>NEW</Text></View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: c.textPrimary }]}>{title}</Text>
        <Text style={[styles.body, { color: c.textSecondary }]}>{body}</Text>
      </View>
      <PressableScale onPress={() => markTipSeen(id)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss tip">
        <X color={c.textSecondary} size={16} />
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  chip: { borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, marginTop: 1 },
  chipText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.8 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 13, fontWeight: '800' },
  body: { fontSize: 12, lineHeight: 16 },
});
