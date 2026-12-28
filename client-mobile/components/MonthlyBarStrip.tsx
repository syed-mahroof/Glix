import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import PressableScale from './PressableScale';
import type { MonthStat } from '../store/watchStore';
import { useAppTheme } from '../lib/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BAR_HEIGHT = 80;

function movieCount(count: number) {
  return `${count.toLocaleString()} ${count === 1 ? 'movie' : 'movies'}`;
}

export default function MonthlyBarStrip({ data, year, initialMonth }: { data: MonthStat[]; year: number; initialMonth: number }) {
  const { theme: { colors: c } } = useAppTheme();
  const [month, setMonth] = useState(initialMonth);
  const counts = MONTHS.map((_, index) => data.find((entry) => entry.month === index + 1)?.count ?? 0);
  const peak = Math.max(...counts);
  const total = counts.reduce((sum, count) => sum + count, 0);
  // Over the months so far: the year is still running.
  const average = Math.round(total / initialMonth * 10) / 10;

  return (
    <View style={styles.section}>
      <View style={[styles.container, styles.summary, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
        <Text style={[styles.label, { color: c.textPrimary }]}>Movies watched this year</Text>
        <Text style={[styles.yearCount, { color: c.textPrimary }]}>{total.toLocaleString()}</Text>
      </View>
      <View style={[styles.container, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]}>By month</Text>
        {total === 0 ? (
          <Text style={[styles.empty, { color: c.textSecondary }]}>Nothing watched this year yet.</Text>
        ) : <>
          <View style={styles.navigation}>
            <PressableScale accessibilityRole="button" accessibilityLabel="Previous month" accessibilityState={{ disabled: month === 1 }}
              disabled={month === 1} onPress={() => setMonth((current) => Math.max(1, current - 1))}
              style={[styles.arrow, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
              <ChevronLeft size={20} color={month === 1 ? c.textTertiary : c.textPrimary} />
            </PressableScale>
            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${MONTHS[month - 1]} ${year}, ${movieCount(counts[month - 1])}`} style={styles.readout}>
              <Text style={[styles.count, { color: c.textPrimary }]}>{movieCount(counts[month - 1])}</Text>
              <Text style={[styles.label, { color: c.textSecondary }]}>{MONTHS[month - 1]} {year}</Text>
            </View>
            <PressableScale accessibilityRole="button" accessibilityLabel="Next month" accessibilityState={{ disabled: month === 12 }}
              disabled={month === 12} onPress={() => setMonth((current) => Math.min(12, current + 1))}
              style={[styles.arrow, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
              <ChevronRight size={20} color={month === 12 ? c.textTertiary : c.textPrimary} />
            </PressableScale>
          </View>
          {/* The full-width month controls above offer an alternate way to
              reach every month when twelve columns share a narrow screen. */}
          <View style={styles.row}>
            <View pointerEvents="none" style={styles.guide}>
              {[0, 1, 2].map((line) => <View key={line} style={[styles.guideLine, { backgroundColor: c.hairline }]} />)}
            </View>
            {counts.map((count, index) => {
              const selected = month === index + 1;
              return (
                <Pressable key={MONTHS[index]} accessibilityRole="button"
                  accessibilityLabel={`${MONTHS[index]}, ${movieCount(count)}`} accessibilityState={{ selected }}
                  onPress={() => setMonth(index + 1)} style={styles.column}>
                  <View style={styles.track}>
                    <View style={[styles.bar, {
                      height: Math.max(4, (count / peak) * BAR_HEIGHT),
                      backgroundColor: selected ? c.accentFill : count > 0 ? c.textTertiary : c.trackRing,
                      borderColor: selected ? c.accentInk : 'transparent',
                    }]} />
                  </View>
                  <Text style={[styles.monthLabel, { color: selected ? c.accentInk : c.textSecondary }]} maxFontSizeMultiplier={1.4}>{MONTHS[index][0]}</Text>
                </Pressable>
              );
            })}
          </View>
        </>}
      </View>
      {total > 0 && (
        <View>
          <View style={[styles.fact, { borderBottomColor: c.hairline }]}>
            <Text style={[styles.label, { color: c.textSecondary }]}>Most watched month</Text>
            <Text style={[styles.factValue, { color: c.textPrimary }]}>{MONTHS[counts.indexOf(peak)]} · {peak.toLocaleString()}</Text>
          </View>
          <View style={[styles.fact, { borderBottomColor: c.hairline }]}>
            <Text style={[styles.label, { color: c.textSecondary }]}>Monthly average</Text>
            <Text style={[styles.factValue, { color: c.textPrimary }]}>{movieCount(average)}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  container: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, gap: 14 },
  title: { fontSize: 16, fontWeight: '700' },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  yearCount: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  empty: { fontSize: 13, textAlign: 'center', paddingVertical: 8 },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 48, height: 48, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  readout: { flex: 1, alignItems: 'center', gap: 2 },
  count: { fontSize: 21, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  guide: { position: 'absolute', left: 0, right: 0, top: 4, height: BAR_HEIGHT, justifyContent: 'space-between' },
  guideLine: { height: StyleSheet.hairlineWidth },
  column: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 4 },
  track: { height: BAR_HEIGHT, width: '100%', paddingHorizontal: 2, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', maxWidth: 16, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth },
  monthLabel: { fontSize: 10, fontWeight: '700' },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  factValue: { fontSize: 14, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
});
