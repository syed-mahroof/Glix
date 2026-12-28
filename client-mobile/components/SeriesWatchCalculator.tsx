import { CalendarClock, Check, ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../lib/api';
import { extractErrorMessage } from '../lib/errors';
import { useAppTheme } from '../lib/theme';
import { useScreenActive } from '../lib/useScreenActive';
import {
  formatWatchMinutes, MAX_WATCH_EPISODES, MAX_WATCH_MINUTES, planWatch, seasonSummaries,
  watchChoices, WATCH_MINUTE_STEP, type WatchChoice, type WatchPaceMode,
} from '../lib/watchPlan';
import { usePreferencesStore } from '../store/preferencesStore';
import type { Episode, Show, WatchlistEntry } from '../store/watchStore';
import GlassSurface from './GlassSurface';
import PressableScale from './PressableScale';
import { SegmentedControl } from './SegmentedControl';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const PACE_MODES: { value: WatchPaceMode; label: string }[] = [
  { value: 'time', label: 'Time per day' },
  { value: 'episodes', label: 'Episodes per day' },
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const withYear = (d: Date, options: Intl.DateTimeFormatOptions) =>
  d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? options : { ...options, year: 'numeric' });
const longDate = (d: Date) => withYear(d, { weekday: 'short', day: 'numeric', month: 'short' });
const shortDate = (d: Date) => withYear(d, { day: 'numeric', month: 'short' });

function daysText(days: boolean[]): string {
  const count = days.filter(Boolean).length;
  if (count === 7) return 'Every day';
  if (count === 1) return DAY_NAMES[days.indexOf(true)];
  if (count === 5 && !days[5] && !days[6]) return 'Weekdays';
  if (count === 2 && days[5] && days[6]) return 'Weekends';
  return `${count} days a week`;
}

function describe(choice: WatchChoice) {
  const count = choice.episodes.length + choice.extra;
  const season = `Season ${choice.season}`;
  switch (choice.key) {
    case 'next': return { title: 'Up next', detail: `${season} · ${count} left`, selection: `Up next · ${season}` };
    case 'left': return { title: 'Everything left', detail: `${plural(count, 'unwatched episode')} across seasons`, selection: 'Everything left' };
    case 'whole': return { title: 'Whole series', detail: `${plural(count, 'episode')} from the beginning`, selection: 'Whole series' };
    default: return { title: season, detail: choice.rewatch ? 'Rewatch' : `${count} left`, selection: choice.rewatch ? `${season} · Rewatch` : season };
  }
}

function PlannerDisclosure({ label, value, expanded, onPress }: {
  label: string; value: string; expanded: boolean; onPress: () => void;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value }}
      accessibilityState={{ expanded }} onPress={onPress} style={styles.disclosure}>
      <Text style={[styles.disclosureLabel, { color: c.textPrimary }]}>{label}</Text>
      <Text style={[styles.disclosureValue, { color: c.textSecondary }]}>{value}</Text>
      <Chevron size={15} color={c.textSecondary} />
    </PressableScale>
  );
}

export default function SeriesWatchCalculator({ show, entry }: { show: Show; entry: WatchlistEntry | null }) {
  const { theme: { colors: c } } = useAppTheme();
  const pace = usePreferencesStore((s) => s.watchPace);
  const setPace = usePreferencesStore((s) => s.setWatchPace);
  const [expanded, setExpanded] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [daysOpen, setDaysOpen] = useState(false);
  const [runtimeOpen, setRuntimeOpen] = useState(false);
  const [picked, setPicked] = useState<WatchChoice['key'] | null>(null);
  const [season, setSeason] = useState<number | undefined>();
  const [seasonResults, setSeasonResults] = useState<Partial<Record<number, Episode[] | string>>>({});
  const [now, setNow] = useState(() => new Date());
  const active = useScreenActive();

  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    if (!expanded) return;
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, [active, expanded]);

  const cachedEpisodes = entry?.show.tmdb_id === show.tmdb_id ? entry.show.episodes : undefined;
  const episodes = useMemo(() => {
    const cached = new Map(cachedEpisodes?.map((episode) => [episode.tmdb_id, episode]));
    const combined = new Map(cached);
    const fetched = Object.values(seasonResults).flatMap((rows) => Array.isArray(rows) ? rows : []);
    for (const episode of [...fetched, ...show.episodes]) {
      const watched = cached.get(episode.tmdb_id)?.is_watched ?? episode.is_watched;
      combined.set(episode.tmdb_id, { ...episode, is_watched: watched });
    }
    return [...combined.values()];
  }, [cachedEpisodes, show.episodes, seasonResults]);

  const missingSeason = picked === 'season' && season !== undefined && !episodes.some((episode) => episode.season_number === season) ? season : undefined;
  const seasonResult = missingSeason === undefined ? undefined : seasonResults[missingSeason];
  const loadingSeason = missingSeason !== undefined && seasonResult === undefined;

  useEffect(() => {
    if (!loadingSeason || missingSeason === undefined) return;
    let current = true;
    api.get<Episode[]>(`/shows/${show.tmdb_id}/season/${missingSeason}/`).then(({ data }) => {
      if (!current) return;
      const rows = Array.isArray(data) ? data.filter((episode) => episode.season_number === missingSeason) : [];
      setSeasonResults((results) => ({ ...results, [missingSeason]: rows }));
    }).catch((error: unknown) => {
      if (current) setSeasonResults((results) => ({ ...results, [missingSeason]: extractErrorMessage(error) }));
    });
    return () => { current = false; };
  }, [loadingSeason, missingSeason, show.tmdb_id]);

  const { airs_time: airsTime, airs_timezone: airsTimezone, total_episodes: totalEpisodes, total_seasons: totalSeasons } = show;
  const choices = useMemo(() => watchChoices(episodes, totalEpisodes, season, totalSeasons), [episodes, totalEpisodes, season, totalSeasons]);
  const choice = choices.find((option) => option.key === picked) ?? choices[0];
  const plan = useMemo(() => choice && planWatch(choice, pace, { airsTime, airsTimezone }, now), [choice, pace, airsTime, airsTimezone, now]);
  const seasonOptions = useMemo(() => {
    const known = new Map(seasonSummaries(episodes, { airsTime, airsTimezone }, now).map((item) => [item.season, item]));
    const count = Math.max(totalSeasons || 0, ...known.keys());
    return Array.from({ length: count }, (_, index) => known.get(index + 1) ?? { season: index + 1, finished: false, airing: false });
  }, [episodes, airsTime, airsTimezone, now, totalSeasons]);
  if (!choice || !plan) return null;

  const label = describe(choice);
  const offerSeasonPicker = seasonOptions.length > 1 || (seasonOptions.length === 1 && !episodes.some((episode) => episode.season_number > 0));
  const dayCount = pace.days.filter(Boolean).length;
  const episodeMode = pace.mode === 'episodes';
  const paceValue = episodeMode ? `${plural(pace.episodes, 'episode')} a day` : `${formatWatchMinutes(pace.minutes)} a day`;
  const averageMinutes = plan.episodes ? plan.minutes / plan.episodes : choice.averageRuntime;
  const paceNote = episodeMode ? `About ${formatWatchMinutes(pace.episodes * averageMinutes)} at this pace` : 'Episodes can continue on the next watch day';
  const paceAmount = episodeMode ? pace.episodes : pace.minutes;
  const paceStep = episodeMode ? 1 : WATCH_MINUTE_STEP;
  const paceMax = episodeMode ? MAX_WATCH_EPISODES : MAX_WATCH_MINUTES;
  const pending = !!plan.undated || missingSeason !== undefined;
  const finish = plan.finish ? longDate(plan.finish) : pending ? 'Finish date pending' : plan.episodes ? 'Years away' : 'No air dates yet';
  let resultDetail = '';
  if (plan.caughtUp) {
    resultDetail = plan.caughtUp.toDateString() === now.toDateString()
      ? `Catch up today with ${plural(plan.available, 'episode')}`
      : `Catch up on ${plural(plan.available, 'episode')} by ${shortDate(plan.caughtUp)}`;
  } else if (plan.finish && !plan.upcoming) {
    resultDetail = plural(plan.watchDays, 'watch day');
  }
  let releaseNote = '';
  if (loadingSeason) releaseNote = 'Loading season episodes…';
  else if (typeof seasonResult === 'string') releaseNote = seasonResult;
  else if (missingSeason !== undefined) releaseNote = 'Episode details for this season aren’t available yet.';
  else if (plan.undated) releaseNote = `Release ${plan.undated === 1 ? 'date' : 'dates'} pending for ${plural(plan.undated, 'episode')}.`;
  else if (plan.lastAirs) releaseNote = plan.finish?.toDateString() === plan.lastAirs.toDateString()
    ? 'The last release sets your finish date.' : `Last episode airs ${shortDate(plan.lastAirs)}.`;

  const selectScope = (key: WatchChoice['key'], number?: number) => {
    setPicked(key);
    setSeason(number);
    setScopeOpen(false);
  };

  return (
    <GlassSurface radius={18} style={styles.card}>
      <PressableScale accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel="Plan your watch"
        onPress={() => setExpanded(!expanded)} style={styles.heading}>
        <View style={[styles.icon, { backgroundColor: c.accentDim }]}><CalendarClock color={c.accentInk} size={20} /></View>
        <View style={styles.grow}>
          <Text style={[styles.title, { color: c.textPrimary }]}>Plan your watch</Text>
          {!expanded && <Text style={[styles.small, { color: c.textSecondary }]}>
            {label.selection} · {plan.finish ? 'done by ' : ''}<Text style={{ color: c.accentInk, fontWeight: '700' }}>
              {plan.finish ? shortDate(plan.finish) : pending ? 'date pending' : plan.episodes ? 'years away' : 'no dates yet'}
            </Text>
          </Text>}
        </View>
        {expanded ? <ChevronUp size={20} color={c.textSecondary} /> : <ChevronDown size={20} color={c.textSecondary} />}
      </PressableScale>

      {expanded && <View style={styles.body}>
        <View style={[styles.scope, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <PlannerDisclosure label="What to watch" value={label.selection} expanded={scopeOpen} onPress={() => setScopeOpen(!scopeOpen)} />
          {scopeOpen && <View style={[styles.scopeMenu, { borderColor: c.hairline }]}>
            {choices.filter((option) => option.key !== 'season').map((option) => {
              const description = describe(option);
              const checked = choice.key === option.key;
              return (
                <PressableScale key={option.key} accessibilityRole="radio" accessibilityState={{ checked }}
                  accessibilityLabel={`${description.title}, ${description.detail}`} onPress={() => selectScope(option.key)}
                  style={[styles.option, { borderColor: c.hairline }]}>
                  <View style={[styles.radio, { borderColor: checked ? c.accentInk : c.textTertiary, borderWidth: checked ? 4 : 1 }]} />
                  <View style={styles.grow}>
                    <Text style={[styles.optionTitle, { color: checked ? c.accentInk : c.textPrimary }]}>{description.title}</Text>
                    <Text style={[styles.small, { color: c.textSecondary }]}>{description.detail}</Text>
                  </View>
                </PressableScale>
              );
            })}
            {offerSeasonPicker && <View style={styles.seasonPicker}>
              <Text style={[styles.optionTitle, { color: c.textPrimary }]}>Choose one season</Text>
              <View style={styles.seasons}>
                {seasonOptions.map((item) => {
                  const checked = choice.key === 'season' && choice.season === item.season;
                  const ink = checked ? c.onAccent : c.textPrimary;
                  return (
                    <PressableScale key={item.season} accessibilityRole="radio" accessibilityState={{ checked }}
                      accessibilityLabel={`Season ${item.season}${item.finished ? ', rewatch' : ''}${item.airing ? ', airing' : ''}`}
                      onPress={() => selectScope('season', item.season)} style={[styles.seasonChip, { backgroundColor: checked ? c.accentFill : c.trackRing }]}>
                      <Text style={[styles.small, { color: ink, fontWeight: '700' }]}>Season {item.season}</Text>
                      {item.finished && <Check size={14} color={ink} />}
                    </PressableScale>
                  );
                })}
              </View>
            </View>}
          </View>}
        </View>

        <View accessibilityLiveRegion="polite" style={[styles.answer, { backgroundColor: c.accentDim }]}>
          <Text style={[styles.small, { color: c.textSecondary }]}>Estimated finish</Text>
          <Text style={[styles.date, { color: c.accentInk }]}>{finish}</Text>
          {!!resultDetail && <Text style={[styles.optionTitle, { color: c.textPrimary }]}>{resultDetail}</Text>}
          {!!releaseNote && <Text style={[styles.small, { color: c.textSecondary }]}>{releaseNote}</Text>}
          {missingSeason !== undefined && !loadingSeason && (
            <PressableScale accessibilityRole="button" accessibilityLabel="Retry season" style={styles.retry}
              onPress={() => setSeasonResults((results) => ({ ...results, [missingSeason]: undefined }))}>
              <Text style={[styles.optionTitle, { color: c.accentInk }]}>Retry</Text>
            </PressableScale>
          )}
        </View>

        <SegmentedControl segments={PACE_MODES} selectedValue={pace.mode} onValueChange={(mode) => setPace({ ...pace, mode })} />
        <View style={styles.pace}>
          <View style={styles.grow}>
            <Text style={[styles.paceValue, { color: c.textPrimary }]}>{paceValue}</Text>
            <Text style={[styles.small, { color: c.textSecondary }]}>{paceNote}</Text>
          </View>
          {[{ Icon: Minus, direction: -1 }, { Icon: Plus, direction: 1 }].map(({ Icon, direction }) => {
            const less = direction < 0;
            const disabled = less ? paceAmount <= paceStep : paceAmount >= paceMax;
            const action = episodeMode ? `${less ? 'Fewer' : 'More'} episodes per day` : `${less ? 'Less' : 'More'} time per day`;
            return (
              <PressableScale key={direction} accessibilityRole="button" accessibilityLabel={action} disabled={disabled}
                accessibilityState={{ disabled }} style={[styles.stepper, { backgroundColor: c.trackRing, opacity: disabled ? 0.45 : 1 }]}
                onPress={() => {
                  const amount = Math.max(paceStep, Math.min(paceMax, paceAmount + direction * paceStep));
                  setPace(episodeMode ? { ...pace, episodes: amount } : { ...pace, minutes: amount });
                }}>
                <Icon size={20} color={c.textPrimary} />
              </PressableScale>
            );
          })}
        </View>

        <View style={[styles.details, { borderColor: c.hairline }]}>
          <PlannerDisclosure label="Watch days" value={daysText(pace.days)} expanded={daysOpen} onPress={() => setDaysOpen(!daysOpen)} />
          {daysOpen && <View style={styles.days}>
            {DAY_NAMES.map((day, index) => {
              const checked = pace.days[index];
              const disabled = checked && dayCount === 1;
              return (
                <PressableScale key={day} accessibilityRole="checkbox" accessibilityLabel={day} accessibilityState={{ checked, disabled }}
                  disabled={disabled} onPress={() => setPace({ ...pace, days: pace.days.map((on, i) => i === index ? !on : on) })}
                  style={[styles.day, { backgroundColor: checked ? c.accentFill : c.trackRing }]}>
                  <Text style={[styles.small, { color: checked ? c.onAccent : c.textSecondary, fontWeight: '700' }]}>{day.slice(0, 2)}</Text>
                </PressableScale>
              );
            })}
          </View>}
        </View>
        {plan.episodes > 0 && <View style={[styles.details, { borderColor: c.hairline }]}>
          <PlannerDisclosure label="Runtime details" value={`~${Math.round(averageMinutes)} min each`} expanded={runtimeOpen} onPress={() => setRuntimeOpen(!runtimeOpen)} />
          {runtimeOpen && <Text style={[styles.small, { color: c.textSecondary }]}>
            {plan.estimated ? `${plural(plan.estimated, 'runtime')} estimated at ${choice.averageRuntime} min each.` : 'Uses the runtimes for the selected episodes.'}
          </Text>}
          <Text style={[styles.total, { color: c.textSecondary }]}>{plural(plan.episodes, 'episode')} · {plan.estimated ? '~' : ''}{formatWatchMinutes(plan.minutes)} total</Text>
        </View>}
      </View>}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginBottom: 24 },
  heading: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 16, minHeight: 64 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  small: { fontSize: 12, lineHeight: 17 },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  scope: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 10 },
  disclosure: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingVertical: 5 },
  disclosureLabel: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  disclosureValue: { flex: 1, fontSize: 13, textAlign: 'right' },
  scopeMenu: { borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 47, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  radio: { width: 15, height: 15, borderRadius: 8 },
  optionTitle: { fontSize: 14, fontWeight: '700' },
  seasonPicker: { marginTop: 8, gap: 6 },
  seasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  seasonChip: { minHeight: 44, paddingHorizontal: 9, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  answer: { padding: 14, borderRadius: 16, gap: 4 },
  date: { fontSize: 29, fontWeight: '800', fontVariant: ['tabular-nums'] },
  retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  pace: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 48 },
  paceValue: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  stepper: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  details: { borderTopWidth: StyleSheet.hairlineWidth },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  day: { flexGrow: 1, minWidth: 36, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  total: { fontSize: 12, marginTop: 2 },
});
