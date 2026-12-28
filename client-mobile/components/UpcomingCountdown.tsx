// When an Upcoming release is out: "23h 10m 00s" running in the last day,
// "1d 22h 10m" before that, "4 days" when the time is not known, and an
// "Out now" chip once it has aired. Slow phones and Reduce Motion count
// minutes only, so nothing on the page changes every second.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import type { UpcomingItem } from '../lib/upcoming';
import { countdownParts, type Countdown } from '../lib/upcomingLayout';
import { useNow } from '../lib/useNow';
import RollingText from './RollingText';

/** The countdown of one row. Only a row in its last day keeps a clock of its
 *  own; every other row follows the page's, which moves once a minute. */
export function useCountdown(item: UpcomingItem, pageNow: Date, live: boolean): Countdown {
  const seconds = !usePrefersReducedMotion();
  const running = live && seconds && countdownParts(item, pageNow, false).state === 'soon';
  const own = useNow(1000, running);
  return countdownParts(item, running && own > pageNow ? own : pageNow, seconds);
}

export function OutNow() {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <View style={[styles.out, { backgroundColor: c.accentFill }]}>
      <View style={[styles.dot, { backgroundColor: c.onAccent }]} />
      <Text style={[styles.outText, { color: c.onAccent }]} maxFontSizeMultiplier={1.4}>Out now</Text>
    </View>
  );
}

/** The time line of a list row. */
export default function UpcomingCountdown({ countdown, itemKey, next, quiet }: {
  countdown: Countdown;
  itemKey: string;
  next: boolean;
  /** Colour of the small line at the right. */
  quiet: string;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const size = next ? 23 : 18;
  const big = [styles.big, { color: next ? c.accentInk : c.textPrimary, fontSize: size, lineHeight: size + 6 }];
  const unit = { fontSize: size * 0.68, letterSpacing: 0, fontWeight: '700' as const };

  return (
    <View style={styles.line}>
      {countdown.state === 'out' ? <OutNow /> : (
        <View style={styles.parts}>
          {countdown.parts.map(([value, name], i) => (
            <View key={name} style={[styles.part, i > 0 && { marginLeft: size * 0.28 }]}>
              {countdown.state === 'soon' ? <RollingText itemKey={itemKey} text={value} style={big} /> : <Text style={big}>{value}</Text>}
              <Text style={[big, unit, styles.unit]}>{name}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={[styles.clock, { color: quiet }]}>{countdown.clock}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Wraps, so large text moves the clock to its own line instead of cutting it.
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, marginTop: 6 },
  parts: { flexDirection: 'row', flexWrap: 'wrap' },
  part: { flexDirection: 'row', alignItems: 'flex-end' },
  big: { fontWeight: '800', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  unit: { opacity: 0.8 },
  clock: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  out: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 5 },
  outText: { fontSize: 13, lineHeight: 17, fontWeight: '800' },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
