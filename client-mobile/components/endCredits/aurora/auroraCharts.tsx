// Aurora charts drawn in light: month/hour ribbons, ranked light bars, genre rings and the hours count-up.
// Everything animates transform/opacity on the UI thread once per activation (instant under Reduce Motion).
// Each chart is one labelled element for screen readers; its bars and rings are hidden from them.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useAu } from './auroraUi';

/** 0 -> 1 once the card is active (instant under Reduce Motion). */
function useGrow(delay: number, ms: number) {
  const { active, reduce } = useAu();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { v.value = 1; return; }
    v.value = 0;
    v.value = withDelay(delay, withTiming(1, { duration: ms, easing: Easing.out(Easing.cubic) }));
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, delay, ms, v]);
  return v;
}

/** Index of the first maximum, or -1 if empty or nothing is above zero. */
export const peakIndex = (values: number[]) => {
  const max = Math.max(0, ...values);
  return max > 0 ? values.indexOf(max) : -1;
};

const HIDE = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;
const dim = (look: number) => (look === 2 ? 0.25 : 0.35);

function RibbonBar({ i, h, peak }: { i: number; h: number; peak: boolean }) {
  const { pal, look } = useAu();
  const g = useGrow(i * 40, 1100);
  const st = useAnimatedStyle(() => ({ transform: [{ scaleY: g.value }] }));
  return (
    <Animated.View testID={peak ? 'au-bar-peak' : undefined} style={[{ height: h, transformOrigin: 'bottom' }, st]}>
      {peak ? <View style={{ position: 'absolute', left: -3, right: -3, top: -3, bottom: 0, borderRadius: 6, backgroundColor: pal.accent, opacity: 0.3 }} /> : null}
      <View style={{ flex: 1, borderRadius: 3, backgroundColor: peak ? pal.accent : pal.ink, opacity: peak ? 1 : dim(look) }} />
    </Animated.View>
  );
}

/** One bar per value; the peak is lit. `labels` sit under the bars ('' for none). */
export function Ribbon({ values, labels, label, height = 84 }: { values: number[]; labels: string[]; label: string; height?: number }) {
  const { pal } = useAu();
  const max = Math.max(...values, 0), peak = peakIndex(values);
  return (
    <View accessible accessibilityLabel={label}>
      <View {...HIDE} style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: values.length > 12 ? 2 : 4 }}>
        {values.map((v, i) => (
          <View key={i} testID="au-bar" style={{ flex: 1, height, justifyContent: 'flex-end' }}>
            <RibbonBar i={i} h={max > 0 ? Math.max(3, (v / max) * height) : 3} peak={i === peak} />
          </View>
        ))}
      </View>
      <View {...HIDE} style={{ flexDirection: 'row', gap: values.length > 12 ? 2 : 4, marginTop: 6 }}>
        {values.map((_, i) => <Text key={i} numberOfLines={1} style={{ flex: 1, fontSize: 10, textAlign: 'center', color: pal.ink, opacity: 0.7 }}>{labels[i] ?? ''}</Text>)}
      </View>
    </View>
  );
}

/** A 4 pt bar for a 0-1 share, growing from the left. */
export function LightBar({ share, peak }: { share: number; peak?: boolean }) {
  const { pal, look } = useAu();
  const g = useGrow(300, 1000);
  const s = Math.min(1, Math.max(0, share));
  const st = useAnimatedStyle(() => ({ transform: [{ scaleX: g.value }] }));
  return (
    <View {...HIDE} style={{ height: 4, width: '100%' }}>
      <Animated.View testID="au-lightbar" style={[{ width: `${s * 100}%`, height: 4, transformOrigin: 'left' }, st]}>
        {peak ? <View style={{ position: 'absolute', left: 0, right: 0, top: -3, bottom: -3, borderRadius: 5, backgroundColor: pal.accent, opacity: 0.3 }} /> : null}
        <View style={{ flex: 1, borderRadius: 2, backgroundColor: peak ? pal.accent : pal.ink, opacity: peak ? 1 : dim(look) }} />
      </Animated.View>
    </View>
  );
}

/** The number counts 0 -> value (1.2 s) when the card opens; only this Text re-renders. Screen readers get the final value. */
export function CountUp({ value, size, style }: { value: number; size: number; style?: object }) {
  const { active, reduce, pal } = useAu();
  const [n, setN] = useState(reduce ? value : 0);
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { v.value = 1; setN(value); return; }
    if (!active) return;
    v.value = 0;
    v.value = withTiming(1, { duration: 1200, easing: Easing.out(Easing.cubic) });
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, value, v]);
  useAnimatedReaction(() => Math.round(v.value * value), (c, p) => { if (c !== p) runOnJS(setN)(c); }, [value]);
  const final = value.toLocaleString('en-US');
  return (
    <Text testID="au-count" accessibilityLabel={final} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[{ fontSize: size, fontWeight: '200', color: pal.ink }, style]}>
      {(reduce ? value : n).toLocaleString('en-US')}
    </Text>
  );
}
