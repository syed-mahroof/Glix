// Upcoming > Calendar. A month of posters: a tick when a day is watched, a red
// dot when something aired and was not. It opens on the next release, and the
// handle folds the month to the week of the chosen day. The day's episodes are
// listed below. What each day holds comes from lib/calendarDays.ts.

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { calendarMonth, nextReleaseDay, releaseDays, shiftDay, type CalendarDay, type CalendarItem } from '../lib/calendarDays';
import { formatLocalAirTime, monthDay, todayLocalIso, weekdayLong } from '../lib/dateFormat';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import type { UpcomingItem } from '../lib/upcoming';
import type { WatchlistEntry } from '../store/watchStore';
import PressableScale from './PressableScale';
import TickButton from './TickButton';
import { episodeCode, POSTER_URL } from './UpcomingRow';
import { EASE_OUT } from './WatchTick';

const ROW = 59; // a cell of 54 and the space under it
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const dateOf = (iso: string) => new Date(`${iso}T00:00:00`);
const longDay = (iso: string) => `${weekdayLong(dateOf(iso))}, ${monthDay(dateOf(iso))}`;
const episodes = (n: number) => `${n} ${n === 1 ? 'episode' : 'episodes'}`;
const STATE_WORDS = { watched: 'watched', missed: 'not watched yet', coming: '' };

/** The first day of the month `step` months from the one `iso` is in. */
function monthStart(iso: string, step: number): string {
  const day = dateOf(iso);
  return todayLocalIso(new Date(day.getFullYear(), day.getMonth() + step, 1));
}

interface Props {
  entries: WatchlistEntry[];
  /** The same releases the list and the grid show. */
  upcoming: UpcomingItem[];
  now: Date;
  onMarkWatched: (item: UpcomingItem) => void;
  /** Set when the last refresh failed: when these dates were saved (null when
   *  that was not recorded). */
  offline?: { savedAt: number | null };
}

export default function CalendarGrid({ entries, upcoming, now, onMarkWatched, offline }: Props) {
  const { theme: { colors: c } } = useAppTheme();
  const still = usePrefersReducedMotion();
  const today = todayLocalIso(now);
  const releases = useMemo(() => releaseDays(upcoming, now), [upcoming, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const home = releases[0]?.iso ?? today;
  // Null follows the next release, also when it changes after a refresh.
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? home;
  const [folded, setFolded] = useState(false);

  const shown = dateOf(selected);
  const year = shown.getFullYear();
  const monthIndex = shown.getMonth();
  const month = useMemo(() => calendarMonth(entries, year, monthIndex, now), [entries, year, monthIndex, now]);
  const prefix = selected.slice(0, 7);
  const day = month.days.get(selected);
  const row = month.weeks.findIndex((week) => week.includes(selected));

  const pick = (iso: string) => {
    void Haptics.selectionAsync().catch(() => {});
    setPicked(iso === home ? null : iso);
  };
  /** Arrows move a month, or a week while folded, to its first release. */
  const step = (by: 1 | -1) => {
    const start = folded ? shiftDay(month.weeks[row][0], by * 7) : monthStart(selected, by);
    const end = folded ? shiftDay(start, 6) : shiftDay(monthStart(start, 1), -1);
    pick(releases.find((d) => d.iso >= start && d.iso <= end)?.iso ?? (today >= start && today <= end ? today : start));
  };

  // ── Folding: 0 is the month, 1 is one week ──
  const fold = useSharedValue(0);
  const from = useSharedValue(0);
  const range = (month.weeks.length - 1) * ROW;
  useEffect(() => {
    fold.value = still ? Number(folded) : withTiming(Number(folded), { duration: 280, easing: EASE_OUT });
  }, [folded, fold, still]);
  const window = useAnimatedStyle(() => ({ height: ROW + range * (1 - fold.value) }), [range]);
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: -row * ROW * fold.value }] }), [row]);
  const settle = (to: boolean) => {
    if (to !== folded) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFolded(to);
  };
  const drag = Gesture.Pan().withTestId('calendar-handle').activeOffsetY([-8, 8]).failOffsetX([-24, 24]).maxPointers(1)
    .onStart(() => { from.value = fold.value; })
    .onUpdate((e) => { if (!still) fold.value = Math.max(0, Math.min(1, from.value - e.translationY / range)); })
    .onEnd((e) => {
      // Where the finger was heading decides, so a short flick is enough.
      const to = from.value - (e.translationY + e.velocityY * 0.12) / range > 0.5;
      fold.value = still ? Number(to) : withTiming(Number(to), { duration: 220, easing: EASE_OUT });
      runOnJS(settle)(to);
    });

  const counts = [month.toCome > 0 && `${month.toCome} to come`, month.missed > 0 && `${month.missed} missed`].filter(Boolean).join(' · ');
  const summary = month.dated ? counts || 'All watched' : prefix < today.slice(0, 7) ? 'No episodes' : 'No dates announced yet';
  const nextUp = nextReleaseDay(releases, selected);
  const last = releases[releases.length - 1];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerWords} accessible accessibilityRole="header">
          <Text style={[styles.month, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
            {shown.toLocaleString('en-US', { month: 'long' })} <Text style={[styles.year, { color: c.textSecondary }]}>{year}</Text>
          </Text>
          <Text style={[styles.summary, { color: c.textSecondary }]}>{summary}</Text>
        </View>
        {!!releases.length && selected !== home && (
          <PressableScale onPress={() => pick(home)} hitSlop={5} style={[styles.nextUp, { borderColor: c.accentInk }]} accessibilityHint="Goes to the next release">
            <Text style={[styles.nextUpText, { color: c.accentInk }]} maxFontSizeMultiplier={1.3}>Next up</Text>
          </PressableScale>
        )}
        {([[-1, 'Previous', ChevronLeft], [1, 'Next', ChevronRight]] as const).map(([by, word, Icon]) => (
          <PressableScale
            key={word}
            onPress={() => step(by)}
            hitSlop={4}
            style={[styles.arrow, { borderColor: c.hairline, backgroundColor: c.glassFill }]}
            accessibilityLabel={`${word} ${folded ? 'week' : 'month'}`}
          >
            <Icon color={c.textPrimary} size={20} />
          </PressableScale>
        ))}
      </View>

      {offline && (
        <Text style={[styles.offline, { color: c.textSecondary, borderColor: c.hairline }]}>
          {`Couldn't refresh. Showing the dates saved ${offline.savedAt ? `${monthDay(new Date(offline.savedAt))}, ${savedTime(offline.savedAt)}` : 'on this phone'}.`}
        </Text>
      )}

      <View style={styles.weekdays} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((d, i) => <Text key={i} style={[styles.weekday, { color: c.textSecondary }]} maxFontSizeMultiplier={1.3}>{d}</Text>)}
      </View>

      <Animated.View style={[styles.window, window]}>
        <Animated.View style={sheet}>
          {month.weeks.map((week, i) => {
            // Rows folded away must not be read out or focused.
            const away = folded && i !== row;
            return (
              <View key={week[0]} style={styles.week} accessibilityElementsHidden={away} importantForAccessibility={away ? 'no-hide-descendants' : 'auto'}>
                {week.map((iso) => (
                  <DayCell
                    key={iso}
                    iso={iso}
                    day={month.days.get(iso)}
                    outside={!iso.startsWith(prefix)}
                    today={iso === today}
                    selected={iso === selected}
                    still={still}
                    onPick={pick}
                  />
                ))}
              </View>
            );
          })}
        </Animated.View>
      </Animated.View>

      <GestureDetector gesture={drag}>
        <View>
          <PressableScale
            onPress={() => settle(!folded)}
            style={styles.handle}
            accessibilityLabel={folded ? 'Show the whole month' : 'Show one week'}
            accessibilityState={{ expanded: !folded }}
          >
            <View style={[styles.grip, { backgroundColor: c.textTertiary }]} />
          </PressableScale>
        </View>
      </GestureDetector>

      <View style={styles.agendaHead} accessible accessibilityRole="header">
        <Text style={[styles.agendaDay, { color: c.textPrimary }]}>{selected === today ? `Today, ${monthDay(shown)}` : longDay(selected)}</Text>
        {!!day && <Text style={[styles.summary, { color: c.textSecondary }]}>{episodes(day.items.length)}</Text>}
      </View>
      {day ? (
        day.items.map((item) => <AgendaRow key={item.key} item={item} onMarkWatched={onMarkWatched} />)
      ) : (
        <View style={[styles.empty, { borderColor: c.hairline }]}>
          <Text style={[styles.emptyText, { color: c.textSecondary }]}>Nothing releases on this day.</Text>
          {nextUp ? (
            <PressableScale onPress={() => pick(nextUp.iso)} style={[styles.go, { backgroundColor: c.accentFill }]}>
              <Text style={[styles.goText, { color: c.onAccent }]}>Next: {longDay(nextUp.iso)} · {episodes(nextUp.count)}</Text>
            </PressableScale>
          ) : !!last && (
            <Text style={[styles.emptyText, { color: c.textSecondary }]}>The last date announced so far is {longDay(last.iso)}.</Text>
          )}
        </View>
      )}
    </View>
  );
}

const savedTime = (at: number) => formatLocalAirTime('', new Date(at).toISOString(), null, null) ?? '';

const DayCell = memo(function DayCell({ iso, day, outside, today, selected, still, onPick }: {
  iso: string;
  day: CalendarDay | undefined;
  outside: boolean;
  today: boolean;
  selected: boolean;
  still: boolean;
  onPick: (iso: string) => void;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const poster = day?.items.find((i) => i.posterPath)?.posterPath;
  const past = !!day && day.state !== 'coming';
  const onArt = !!poster;
  return (
    <PressableScale
      onPress={() => onPick(iso)}
      style={[styles.cell, { backgroundColor: c.glassFill }, outside && styles.outside]}
      accessibilityLabel={[longDay(iso), today && 'today', day ? episodes(day.items.length) : 'no releases', day && STATE_WORDS[day.state]].filter(Boolean).join(', ')}
      accessibilityState={{ selected }}
    >
      {onArt && (
        <>
          <Image
            source={{ uri: `https://image.tmdb.org/t/p/${still ? 'w92' : 'w154'}${poster}` }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={still ? 0 : 150}
            recyclingKey={poster}
            cachePolicy="memory-disk"
          />
          <View style={[styles.shade, past && styles.shadePast]} />
        </>
      )}
      <View style={[styles.numberBox, selected && { backgroundColor: c.accentFill }]}>
        <Text style={[styles.number, { color: selected ? c.onAccent : onArt ? '#FFFFFF' : c.textSecondary }]} maxFontSizeMultiplier={1.2}>
          {Number(iso.slice(8))}
        </Text>
      </View>
      {day?.state === 'missed' && <View style={[styles.missed, { backgroundColor: c.negative }]} />}
      {day?.state === 'watched' && <Check style={styles.watched} color={onArt ? c.accentFill : c.accentInk} size={14} strokeWidth={3.5} />}
      {!!day && day.items.length > 1 && (
        <View style={styles.count}><Text style={styles.countText} maxFontSizeMultiplier={1.2}>{day.items.length}</Text></View>
      )}
      {(selected || today) && (
        <View pointerEvents="none" style={[styles.ring, selected ? { borderWidth: 2.5, borderColor: c.accentInk } : { borderWidth: 1.5, borderColor: c.textPrimary }]} />
      )}
    </PressableScale>
  );
});

function AgendaRow({ item, onMarkWatched }: { item: CalendarItem; onMarkWatched: (item: UpcomingItem) => void }) {
  const router = useRouter();
  const { theme: { colors: c } } = useAppTheme();
  const clock = formatLocalAirTime(item.airDate, item.airDateTime, item.airsTime, item.airsTimezone,
    !item.airDateTime && item.airTimeSource === 'platform_estimate');
  const missed = item.aired && !item.watched;
  const line = item.watched ? 'Watched' : missed ? 'Aired, not watched' : clock ?? 'Time not announced';
  return (
    <PressableScale
      onPress={() => router.push({ pathname: `/show/${item.tmdbShowId}` as any, params: { title: item.showTitle, poster_path: item.posterPath ?? '' } })}
      style={[styles.agenda, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
      accessibilityLabel={`${item.showTitle}, ${episodeCode(item)}, ${item.episodeTitle}, ${line}`}
    >
      <Image
        source={item.posterPath ? { uri: `${POSTER_URL}${item.posterPath}` } : undefined}
        style={[styles.poster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        transition={150}
        cachePolicy="memory-disk"
      />
      <View style={styles.words}>
        <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={1}>{item.showTitle}</Text>
        <Text style={[styles.sub, { color: c.textSecondary }]} numberOfLines={1}>{episodeCode(item)} · {item.episodeTitle}</Text>
        <Text style={[styles.line, { color: missed ? c.negative : item.watched || !clock ? c.textSecondary : c.accentInk }]}>{line}</Text>
      </View>
      {missed && item.episodeId != null && (
        <TickButton id={item.episodeId} size={36} label="Mark as watched" onPress={() => onMarkWatched(item)} />
      )}
      {item.watched && <Check color={c.accentInk} size={20} strokeWidth={3} />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 14, paddingTop: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  headerWords: { flex: 1 },
  month: { fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.6 },
  year: { fontSize: 16, fontWeight: '600', letterSpacing: 0 },
  summary: { fontSize: 12.5, lineHeight: 17, fontWeight: '500' },
  nextUp: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 12, borderWidth: 1 },
  nextUpText: { fontSize: 13, fontWeight: '700' },
  arrow: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  offline: { fontSize: 12.5, lineHeight: 17, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 },

  weekdays: { flexDirection: 'row', gap: 5, marginBottom: 5 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11.5, fontWeight: '700' },
  window: { overflow: 'hidden' },
  week: { flexDirection: 'row', gap: 5, height: ROW, paddingBottom: ROW - 54 },
  cell: { flex: 1, borderRadius: 11, overflow: 'hidden' },
  outside: { opacity: 0.32 },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0, 0, 0, 0.28)' },
  shadePast: { backgroundColor: 'rgba(0, 0, 0, 0.62)' },
  numberBox: { position: 'absolute', top: 4, left: 4, borderRadius: 7, paddingHorizontal: 4 },
  number: { fontSize: 13, lineHeight: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  missed: { position: 'absolute', left: 6, bottom: 6, width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(0, 0, 0, 0.6)' },
  watched: { position: 'absolute', left: 5, bottom: 5 },
  count: { position: 'absolute', right: 4, bottom: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 0, 0, 0.85)' },
  countText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '800' },
  ring: { ...StyleSheet.absoluteFillObject, borderRadius: 11 },
  handle: { height: 34, marginBottom: 4, alignItems: 'center', justifyContent: 'center' },
  grip: { width: 42, height: 5, borderRadius: 3, opacity: 0.6 },

  agendaHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginHorizontal: 2, marginBottom: 9 },
  agendaDay: { fontSize: 17, lineHeight: 22, fontWeight: '800', letterSpacing: -0.3, flexShrink: 1 },
  agenda: { flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderRadius: 15, padding: 7, paddingRight: 12, marginBottom: 8 },
  poster: { width: 40, height: 58, borderRadius: 9 },
  words: { flex: 1 },
  title: { fontSize: 15, lineHeight: 19, fontWeight: '700' },
  sub: { fontSize: 12.5, lineHeight: 17, fontWeight: '500' },
  line: { fontSize: 12.5, lineHeight: 17, fontWeight: '700' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 15, padding: 14, alignItems: 'center', gap: 10 },
  emptyText: { fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  go: { minHeight: 44, justifyContent: 'center', borderRadius: 12, paddingHorizontal: 14 },
  goText: { fontSize: 13, fontWeight: '800' },
});
