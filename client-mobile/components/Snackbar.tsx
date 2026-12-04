// client-mobile/components/Snackbar.tsx
// Toast with an optional action button (e.g. "UNDO") and an auto-dismiss
// timer. Used first by the Catch-Up cascade's undo affordance (marking many
// prior episodes watched in one confirm is the hardest action in the app to
// reverse by hand) — kept generic so any bulk/hard-to-reverse action reuses it.
//
// 2026-12-03: restyled as a "Dynamic Island" — a black pill that springs open
// from a capsule at the top of the screen (under the status bar), with an
// optional poster thumbnail. Always black with a hairline, in both themes,
// like the hardware island it echoes. Reduce Motion = appears fully open.

import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeOutUp, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PressableScale from './PressableScale';
import { usePrefersReducedMotion } from '../lib/motion';
import { darkTheme, withAlpha } from '../lib/theme';

const c = darkTheme.colors;
const CAPSULE = 120;
const THUMB = 'https://image.tmdb.org/t/p/w92';

export interface SnackbarProps {
  visible: boolean;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  /** TMDB poster path shown at the left of the island. */
  thumb?: string | null;
  durationMs?: number;
}

export default function Snackbar({ visible, message, actionLabel, onAction, onDismiss, thumb, durationMs = 5000 }: SnackbarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduceMotion = usePrefersReducedMotion();
  const full = Math.min(width - 24, 420);
  const w = useSharedValue(CAPSULE);
  const content = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;
    if (reduceMotion) {
      w.value = full;
      content.value = 1;
    } else {
      w.value = CAPSULE;
      content.value = 0;
      w.value = withSpring(full, { damping: 17, stiffness: 190, mass: 0.9 });
      content.value = withDelay(140, withTiming(1, { duration: 200 }));
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
    // onDismiss is a useCallback from the caller; the timer restarts for a new
    // message or duration, not for every onDismiss identity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, message, durationMs, full, reduceMotion]);

  const pill = useAnimatedStyle(() => ({ width: w.value }));
  const inner = useAnimatedStyle(() => ({ opacity: content.value }));

  if (!visible) return null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 6 }]}>
      <Animated.View exiting={reduceMotion ? undefined : FadeOutUp.duration(180)} style={[styles.pill, pill]}
        accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Animated.View style={[styles.row, inner]}>
          {thumb ? <Image source={{ uri: `${THUMB}${thumb}` }} style={styles.thumb} contentFit="cover" /> : (
            <View style={styles.dot}><Check color={c.onAccent} size={13} strokeWidth={3} /></View>
          )}
          <Text style={styles.message} numberOfLines={2}>{message}</Text>
          {actionLabel && onAction ? (
            <PressableScale onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={actionLabel}>
              <Text style={styles.action}>{actionLabel}</Text>
            </PressableScale>
          ) : null}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50, elevation: 50 },
  pill: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: '#000000',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(c.textPrimary, 0.16),
    overflow: 'hidden',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 8, paddingRight: 16, paddingVertical: 7 },
  thumb: { width: 26, height: 38, borderRadius: 6 },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' },
  message: { flex: 1, fontSize: 13, fontWeight: '700', color: c.textPrimary },
  action: { fontSize: 13, fontWeight: '800', letterSpacing: 0.3, color: c.accentInk },
});
