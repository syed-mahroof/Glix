// client-mobile/components/TheaterVisitForm.tsx
// The "when + how" of a theater visit, shared by AddToListSheet (log) and
// TheaterVisitSheet (edit). Everything is optional: date chips (Today /
// Yesterday / Pick a date / Add later) with an inline month calendar —
// no date-picker package, the stack is locked — and one premium screen
// plus an independent 3D toggle, so IMAX 3D / PXL 3D / plain 3D all work.

import * as Haptics from 'expo-haptics';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import PressableScale from './PressableScale';
import { buildMonthGrid } from '../lib/dateFormat';
import {
  THEATER_SCREENS,
  type TheaterScreen,
  type TheaterVisitFields,
  isoDate,
  monthLabel,
  parseIsoDate,
  shortVisitDate,
  theaterFormatLabel,
} from '../lib/theater';
import { useAppTheme } from '../lib/theme';

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function tick() {
  void Haptics.selectionAsync().catch(() => {});
}

function Chip({ label, selected, onPress, icon }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
}) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <PressableScale
      onPress={() => { tick(); onPress(); }}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: c.accentFill, borderColor: c.accentFill }
          : { backgroundColor: c.glassFill, borderColor: c.hairline },
      ]}
    >
      {icon}
      <Text style={[styles.chipText, { color: selected ? c.onAccent : c.textSecondary }]}>{label}</Text>
    </PressableScale>
  );
}

function MonthCalendar({ value, onPick }: { value: string | null; onPick: (iso: string) => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const today = new Date();
  const todayIso = isoDate(today);
  const start = value ? parseIsoDate(value) : today;
  const [cursor, setCursor] = useState({ year: start.getFullYear(), month: start.getMonth() });
  const grid = useMemo(() => buildMonthGrid(cursor.year, cursor.month), [cursor]);
  const atCurrentMonth = cursor.year === today.getFullYear() && cursor.month === today.getMonth();

  const shift = (delta: number) => {
    tick();
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  return (
    <View style={[styles.calendar, { borderColor: c.hairline }]}>
      <View style={styles.calendarHeader}>
        <PressableScale onPress={() => shift(-1)} hitSlop={8} style={styles.navBtn} accessibilityLabel="Previous month">
          <ChevronLeft color={c.textPrimary} size={20} />
        </PressableScale>
        <Text style={[styles.calendarTitle, { color: c.textPrimary }]}>{monthLabel(cursor.year, cursor.month)}</Text>
        <PressableScale
          onPress={() => shift(1)}
          hitSlop={8}
          disabled={atCurrentMonth}
          style={[styles.navBtn, atCurrentMonth && { opacity: 0.25 }]}
          accessibilityLabel="Next month"
        >
          <ChevronRight color={c.textPrimary} size={20} />
        </PressableScale>
      </View>
      <View style={styles.weekRow}>
        {WEEKDAY_INITIALS.map((d, i) => (
          <Text key={i} style={[styles.weekday, { color: c.textTertiary }]}>{d}</Text>
        ))}
      </View>
      {grid.filter((week) => week.some((day) => day.getMonth() === cursor.month)).map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((day) => {
            const iso = isoDate(day);
            const inMonth = day.getMonth() === cursor.month;
            const future = iso > todayIso;
            const selected = iso === value;
            const isToday = inMonth && iso === todayIso;
            return (
              <PressableScale
                key={iso}
                disabled={!inMonth || future}
                onPress={() => { tick(); onPick(iso); }}
                accessibilityLabel={shortVisitDate(iso)}
                accessibilityState={{ selected, disabled: !inMonth || future }}
                style={[
                  styles.day,
                  selected && { backgroundColor: c.accentFill },
                  !selected && isToday && { borderWidth: 1, borderColor: c.accentInk },
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    { color: selected ? c.onAccent : c.textPrimary },
                    (!inMonth || future) && { opacity: inMonth ? 0.25 : 0 },
                  ]}
                >
                  {day.getDate()}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}

interface Props {
  value: TheaterVisitFields;
  onChange: (next: TheaterVisitFields) => void;
}

export default function TheaterVisitForm({ value, onChange }: Props) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const now = new Date();
  const todayIso = isoDate(now);
  const yesterdayIso = isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const customDate = value.watched_on !== null && value.watched_on !== todayIso && value.watched_on !== yesterdayIso;
  const [calendarOpen, setCalendarOpen] = useState(customDate);

  const setDate = (watched_on: string | null) => {
    setCalendarOpen(false);
    onChange({ ...value, watched_on });
  };
  const setScreen = (screen: TheaterScreen) => onChange({ ...value, screen: value.screen === screen ? '' : screen });

  const format = theaterFormatLabel(value.screen, value.is_3d);
  const summary = [format || null, value.watched_on ? shortVisitDate(value.watched_on) : null].filter(Boolean).join(' · ');

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: c.textTertiary }]}>WHEN</Text>
      <View style={styles.chipRow}>
        <Chip label="Today" selected={value.watched_on === todayIso} onPress={() => setDate(todayIso)} />
        <Chip label="Yesterday" selected={value.watched_on === yesterdayIso} onPress={() => setDate(yesterdayIso)} />
        <Chip
          label={customDate && value.watched_on ? shortVisitDate(value.watched_on) : 'Pick a date'}
          selected={customDate || calendarOpen}
          onPress={() => setCalendarOpen((open) => !open)}
          icon={<CalendarDays color={customDate || calendarOpen ? c.onAccent : c.textSecondary} size={14} />}
        />
        <Chip label="Add later" selected={value.watched_on === null && !calendarOpen} onPress={() => setDate(null)} />
      </View>
      {calendarOpen && <MonthCalendar value={value.watched_on} onPick={setDate} />}

      <Text style={[styles.label, { color: c.textTertiary, marginTop: 16 }]}>SCREEN</Text>
      <View style={styles.chipRow}>
        {THEATER_SCREENS.map((s) => (
          <Chip key={s.value} label={s.label} selected={value.screen === s.value} onPress={() => setScreen(s.value)} />
        ))}
        <View style={[styles.divider, { backgroundColor: c.hairline }]} />
        <Chip label="3D" selected={value.is_3d} onPress={() => onChange({ ...value, is_3d: !value.is_3d })} />
      </View>

      <Text style={[styles.summary, { color: summary ? c.accentInk : c.textTertiary }]}>
        {summary || 'Date and screen are optional. Add them any time.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  divider: { width: StyleSheet.hairlineWidth, height: 24, marginHorizontal: 2 },
  calendar: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 10, marginTop: 4 },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  calendarTitle: { fontSize: 15, fontWeight: '700' },
  navBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', paddingVertical: 4 },
  day: { flex: 1, aspectRatio: 1, maxHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  dayText: { fontSize: 14, fontWeight: '600' },
  summary: { fontSize: 13, fontWeight: '600', marginTop: 8 },
});
