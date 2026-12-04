import { CalendarClock, Check, ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../lib/theme';
import { formatWatchMinutes, planWatch, seasonSummaries, watchChoices, type WatchChoice, type WatchPlan } from '../lib/watchPlan';
import { usePreferencesStore } from '../store/preferencesStore';
import type { Show, WatchlistEntry } from '../store/watchStore';
import GlassSurface from './GlassSurface';
import PressableScale from './PressableScale';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STEP = 15;
const MAX_MINUTES = 480;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const withYear = (d: Date, options: Intl.DateTimeFormatOptions) =>
  d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? options : { ...options, year: 'numeric' });
const longDate = (d: Date) => withYear(d, { weekday: 'short', day: 'numeric', month: 'short' });
const shortDate = (d: Date) => withYear(d, { day: 'numeric', month: 'short' });

function daysText(days: boolean[]): string {
  const count = days.filter(Boolean).length;
  if (count === 7) return 'every day';
  if (count === 5 && !days[5] && !days[6]) return 'on weeknights';
  if (count === 2 && days[5] && days[6]) return 'on weekends';
  return `on ${plural(count, 'day')} a week`;
}

function describe(choice: WatchChoice) {
  const count = choice.episodes.length + choice.extra;
  switch (choice.key) {
    case 'next': return { title: 'Up next', detail: `Season ${choice.season} · ${count} left`, short: `Season ${choice.season}`, finish: `season ${choice.season}` };
    case 'left': return { title: 'Everything left', detail: `${plural(count, 'episode')} · all seasons`, short: 'Everything left', finish: 'everything left' };
    case 'whole': return { title: 'Whole series', detail: choice.rewatch ? 'From the start · rewatch' : plural(count, 'episode'), short: choice.rewatch ? 'Rewatch' : 'Whole series', finish: 'the series' };
    default: return { title: 'One season', detail: `Season ${choice.season}${choice.rewatch ? ' · rewatch' : ` · ${count} left`}`, short: `Season ${choice.season}`, finish: `season ${choice.season}` };
  }
}

export default function SeriesWatchCalculator({ show, entry }: { show: Show; entry: WatchlistEntry | null }) {
  const { theme: { colors: c } } = useAppTheme();
  const pace = usePreferencesStore((s) => s.watchPace);
  const setPace = usePreferencesStore((s) => s.setWatchPace);
  const [expanded, setExpanded] = useState(false);
  const [picked, setPicked] = useState<WatchChoice['key'] | null>(null);
  const [season, setSeason] = useState<number | undefined>();
  const episodes = entry?.show.episodes ?? show.episodes;
  const { airs_time: airsTime, airs_timezone: airsTimezone } = show;
  const choices = useMemo(() => watchChoices(episodes, show.total_episodes, season), [episodes, show.total_episodes, season]);
  const plans = useMemo(() => choices.map((choice) => planWatch(choice, pace, { airsTime, airsTimezone })), [choices, pace, airsTime, airsTimezone]);
  const seasons = useMemo(() => seasonSummaries(episodes, { airsTime, airsTimezone }), [episodes, airsTime, airsTimezone]);
  const index = Math.max(0, choices.findIndex((choice) => choice.key === picked));
  const choice = choices[index];
  const plan = plans[index];
  if (!choice || !plan) return null;

  const label = describe(choice);
  const doneBy = (p: WatchPlan | null) => (p?.finish ? shortDate(p.finish) : p?.episodes ? 'years away' : 'no dates yet');
  const out = plan.episodes - plan.upcoming;
  const toggleDay = (i: number) => {
    const days = pace.days.map((on, d) => (d === i ? !on : on));
    if (days.some(Boolean)) setPace({ ...pace, days });
  };
  const notes = [
    plan.estimated ? `${plural(plan.estimated, 'runtime')} not announced yet, counted as ${choice.averageRuntime} min.` : '',
    plan.undated ? `${plural(plan.undated, 'episode')} without an air date ${plan.undated === 1 ? "isn't" : "aren't"} counted.` : '',
  ].filter(Boolean).join(' ');

  return (
    <GlassSurface radius={18} style={styles.card}>
      <PressableScale accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel="Plan your watch" onPress={() => setExpanded(!expanded)} style={styles.heading}>
        <View style={[styles.icon, { backgroundColor: c.accentDim }]}><CalendarClock color={c.accentInk} size={20} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: c.textPrimary }]}>Plan your watch</Text>
          <Text style={[styles.caption, { color: c.textSecondary }]}>
            {label.short} · {plan.finish ? 'done by ' : ''}<Text style={{ color: c.accentInk, fontWeight: '700' }}>{doneBy(plan)}</Text>
          </Text>
        </View>
        {expanded ? <ChevronUp size={20} color={c.textSecondary} /> : <ChevronDown size={20} color={c.textSecondary} />}
      </PressableScale>

      {expanded && <View style={styles.body}>
        <View accessibilityLiveRegion="polite" style={[styles.answer, { backgroundColor: c.accentDim }]}>
          <Text style={[styles.caption, { color: c.textSecondary }]}>You'll finish {label.finish}</Text>
          <Text style={[styles.date, { color: c.accentInk }]}>{plan.finish ? longDate(plan.finish) : plan.episodes ? 'Years away' : 'No air dates yet'}</Text>
          {plan.episodes > 0 && <>
            <Text style={{ color: c.textPrimary, fontSize: 14 }}>
              {plural(plan.episodes, 'episode')} · about {Math.round(plan.minutes / plan.episodes)} min each · {formatWatchMinutes(plan.minutes)} total
            </Text>
            <Text style={[styles.caption, { color: c.textSecondary }]}>Watching {formatWatchMinutes(pace.minutes)} {daysText(pace.days)}</Text>
          </>}
          {plan.upcoming > 0 && <>
            <View style={styles.bar}>
              {out > 0 && <View style={{ flex: out, backgroundColor: c.accentInk, borderRadius: 4 }} />}
              <View style={{ flex: plan.upcoming, backgroundColor: c.trackRing, borderRadius: 4 }} />
            </View>
            <Text style={[styles.caption, { color: c.textSecondary }]}>
              {out > 0 && plan.caughtUp ? `${out} out now — you're caught up by ${shortDate(plan.caughtUp)}. ` : out > 0 ? `${out} out now. ` : ''}
              {plan.upcoming === 1 ? '1 more arrives when it airs' : `${out > 0 ? 'The other' : 'All'} ${plan.upcoming} arrive as they air`}
              {plan.lastAirs ? `; the last one airs ${shortDate(plan.lastAirs)}.` : '.'}
            </Text>
          </>}
        </View>

        <Text style={[styles.label, { color: c.textSecondary }]}>WHAT TO WATCH</Text>
        <View>
          {choices.map((option, i) => {
            const text = describe(option);
            const checked = i === index;
            return (
              <PressableScale key={option.key} accessibilityRole="radio" accessibilityState={{ checked }} accessibilityLabel={`${text.title}, ${text.detail}, done by ${doneBy(plans[i])}`}
                onPress={() => setPicked(option.key)} style={[styles.option, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }]}>
                <View style={[styles.radio, { borderColor: checked ? c.accentInk : c.textTertiary, borderWidth: checked ? 6 : 2 }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optionTitle, { color: c.textPrimary }]}>{text.title}</Text>
                  <Text style={[styles.small, { color: c.textSecondary }]}>{text.detail}</Text>
                </View>
                <Text style={[styles.optionDate, { color: checked ? c.accentInk : c.textSecondary }]}>{doneBy(plans[i])}</Text>
              </PressableScale>
            );
          })}
        </View>
        {choice.key === 'season' && <View style={styles.seasons}>
          {seasons.map((s) => {
            const on = s.season === choice.season;
            return (
              <PressableScale key={s.season} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Season ${s.season}${s.finished ? ', watched' : ''}${s.airing ? ', airing' : ''}`}
                onPress={() => setSeason(s.season)} style={[styles.seasonChip, { backgroundColor: on ? c.accentFill : c.trackRing }]}>
                <Text style={{ color: on ? c.onAccent : c.textPrimary, fontWeight: '700' }}>S{s.season}</Text>
                {s.finished && <Check size={14} color={on ? c.onAccent : c.accentInk} />}
                {s.airing && <View style={[styles.dot, { backgroundColor: on ? c.onAccent : c.accentInk }]} />}
              </PressableScale>
            );
          })}
        </View>}

        <Text style={[styles.label, { color: c.textSecondary }]}>YOUR PACE</Text>
        <View style={styles.pace}>
          <Text style={[styles.paceValue, { color: c.textPrimary }]}>{formatWatchMinutes(pace.minutes)}<Text style={[styles.small, { color: c.textSecondary }]}>  a day</Text></Text>
          {[{ Icon: Minus, delta: -STEP, label: 'Less time per day', disabled: pace.minutes <= STEP }, { Icon: Plus, delta: STEP, label: 'More time per day', disabled: pace.minutes >= MAX_MINUTES }].map(({ Icon, delta, label: a11y, disabled }) => (
            <PressableScale key={a11y} accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ disabled }} disabled={disabled}
              onPress={() => setPace({ ...pace, minutes: Math.min(MAX_MINUTES, Math.max(STEP, pace.minutes + delta)) })}
              style={[styles.stepper, { backgroundColor: c.trackRing, opacity: disabled ? 0.4 : 1 }]}>
              <Icon size={20} color={c.textPrimary} />
            </PressableScale>
          ))}
        </View>
        <View style={styles.days}>
          {DAY_LETTERS.map((letter, i) => (
            <PressableScale key={DAY_NAMES[i]} accessibilityRole="checkbox" accessibilityLabel={DAY_NAMES[i]} accessibilityState={{ checked: pace.days[i] }} onPress={() => toggleDay(i)}
              style={[styles.day, { backgroundColor: pace.days[i] ? c.accentFill : c.trackRing }]}>
              <Text style={{ color: pace.days[i] ? c.onAccent : c.textTertiary, fontWeight: '700' }}>{letter}</Text>
            </PressableScale>
          ))}
        </View>
        {!!notes && <Text style={[styles.small, { color: c.textTertiary, marginTop: 4 }]}>{notes}</Text>}
      </View>}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginBottom: 24 },
  heading: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, minHeight: 72 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  caption: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  small: { fontSize: 12, lineHeight: 17 },
  body: { paddingHorizontal: 16, paddingBottom: 18, gap: 10 },
  answer: { padding: 16, borderRadius: 16, gap: 4 },
  date: { fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  bar: { flexDirection: 'row', gap: 3, height: 6, marginTop: 8, marginBottom: 2 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.7, marginTop: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  radio: { width: 20, height: 20, borderRadius: 10 },
  optionTitle: { fontSize: 15, fontWeight: '600' },
  optionDate: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  seasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 32 },
  seasonChip: { minWidth: 48, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pace: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  paceValue: { flex: 1, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  stepper: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
