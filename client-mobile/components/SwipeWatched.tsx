import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isReduceMotionEnabled } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';

export function SwipeWatched({ id, enabled, onWatch, clip = true, children }: {
  id: number; enabled: boolean; onWatch: () => void;
  /** Off while something has to leave the card, like a torn ticket stub. */
  clip?: boolean; children: React.ReactNode;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const x = useSharedValue(0);
  const began = useSharedValue(0);
  const eligible = useSharedValue(false);
  const origin = useSharedValue(0);
  const current = useRef(id);
  const reduced = isReduceMotionEnabled();
  useEffect(() => {
    current.current = id;
    x.value = 0;
    eligible.value = false;
  }, [id, enabled, x, eligible]);
  const commit = (started: number) => {
    if (started === current.current && enabled) onWatch();
  };
  const pan = Gesture.Pan().withTestId(`swipe-watch-${id}`).enabled(enabled).activeOffsetX(-16).failOffsetY([-10, 10]).maxPointers(1)
    .onBegin(() => { began.value = Date.now(); origin.value = id; })
    .onStart(() => { eligible.value = Date.now() - began.value < 350; })
    .onUpdate(event => {
      if (eligible.value) x.value = Math.max(-116, Math.min(0, event.translationX));
    })
    .onEnd((event, success) => {
      if (success && eligible.value && event.translationX <= -80) runOnJS(commit)(origin.value);
    })
    .onFinalize(() => {
      eligible.value = false;
      x.value = reduced ? 0 : withTiming(0, { duration: 145 });
    });
  const front = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const reveal = useAnimatedStyle(() => ({ width: -x.value, opacity: x.value <= -80 ? 1 : 0.68 }));
  return <GestureDetector gesture={pan}>
    <View style={{ overflow: clip ? 'hidden' : 'visible', borderRadius: 16 }}>
      <Animated.View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[styles.action, { backgroundColor: c.accentFill }, reveal]}>
        <Text numberOfLines={1} style={{ color: c.onAccent, fontWeight: '700', fontSize: 12 }}>✓ Watched</Text>
      </Animated.View>
      <Animated.View style={front}>{children}</Animated.View>
    </View>
  </GestureDetector>;
}

type Notice = { message: string; undo: () => void };

export function useSwipeUndo() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const insets = useSafeAreaInsets();
  const { theme: { colors: c } } = useAppTheme();
  const offerUndo = useCallback((message: string, undo: () => void) => setNotice({ message, undo }), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const undoBar = notice && <View style={[styles.notice, { backgroundColor: c.bgElevated, borderColor: c.hairline, bottom: 90 + insets.bottom }]}>
    <Text accessibilityLiveRegion="polite" numberOfLines={2} style={{ flex: 1, color: c.textPrimary }}>{notice.message}</Text>
    <PressableScale accessibilityRole="button" onPress={() => { setNotice(null); notice.undo(); }} style={{ padding: 12 }}>
      <Text style={{ color: c.accentInk, fontWeight: '700' }}>Undo</Text>
    </PressableScale>
  </View>;
  return { offerUndo, undoBar };
}

const styles = StyleSheet.create({
  action: { position: 'absolute', right: 0, top: 0, bottom: 0, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  notice: { position: 'absolute', left: 20, right: 20, borderRadius: 16, paddingLeft: 16, paddingRight: 6, paddingVertical: 4, borderWidth: 1, flexDirection: 'row', alignItems: 'center', zIndex: 30 },
});
