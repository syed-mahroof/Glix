// Upcoming > List and Grid: the line of missed sections, the name of a day,
// and the grid's cells. One release on a day is a wide picture, two or four
// stand in pairs, three and five or more are posters (lib/upcomingLayout.ts).

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { comingDay } from '../lib/dateFormat';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { formatEpisodeRange, type UpcomingItem } from '../lib/upcoming';
import { daysAway, displayDay, leadItem, type GridLook, type PastSection, type UpcomingRelease } from '../lib/upcomingLayout';
import PressableScale from './PressableScale';
import ShowPosterCard from './ShowPosterCard';
import TickButton from './TickButton';
import { useCountdown } from './UpcomingCountdown';
import { agoLabel, episodeCode, nextEdge, spokenWhen } from './UpcomingRow';

export function PastPills({ sections, onToggle }: { sections: PastSection[]; onToggle: (label: string) => void }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <View style={styles.pastLine}>
      {sections.map((s) => {
        const Chevron = s.open ? ChevronUp : ChevronDown;
        return (
          <PressableScale
            key={s.label}
            onPress={() => onToggle(s.label)}
            hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
            style={[styles.pastPill, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}
            accessibilityRole="button"
            accessibilityLabel={`${s.title}, ${s.count} missed ${s.count === 1 ? 'episode' : 'episodes'}`}
            accessibilityState={{ expanded: s.open }}
          >
            <Text style={[styles.pastText, { color: c.negative }]} maxFontSizeMultiplier={1.4}>{s.title}</Text>
            <View style={[styles.pastCount, { backgroundColor: c.negativeDim }]}>
              <Text style={[styles.pastNumber, { color: c.negative }]} maxFontSizeMultiplier={1.4}>{s.count}</Text>
            </View>
            <Chevron size={16} color={c.negative} strokeWidth={2.5} />
          </PressableScale>
        );
      })}
    </View>
  );
}

/** The centred pill above a day in the list. */
export function DayPill({ title, date, hot }: { title: string; date: string; hot: boolean }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <View style={styles.dayLine} accessible accessibilityRole="header" accessibilityLabel={[title, date].filter(Boolean).join(', ')}>
      <View style={[styles.dayPill, { backgroundColor: hot ? c.accentDim : c.glassFill, borderColor: hot ? c.accentInk : c.hairline }]}>
        <Text style={[styles.dayTitle, { color: hot ? c.accentInk : c.textPrimary }]}>{title}</Text>
        {!!date && <Text style={[styles.dayDate, { color: c.textSecondary }]}>{date}</Text>}
      </View>
    </View>
  );
}

/** The heading of a day in the grid, with how many shows it has. */
export function DayHeading({ title, date, hot, shows }: { title: string; date: string; hot: boolean; shows: number }) {
  const { theme: { colors: c } } = useAppTheme();
  const count = `${shows} ${shows === 1 ? 'show' : 'shows'}`;
  return (
    <View style={styles.heading} accessible accessibilityRole="header" accessibilityLabel={[title, date, count].filter(Boolean).join(', ')}>
      <Text style={[styles.headingTitle, { color: hot ? c.accentInk : c.textPrimary }]}>{title}</Text>
      <Text style={[styles.headingDate, styles.headingGrow, { color: c.textSecondary }]}>{date}</Text>
      <Text style={[styles.headingDate, { color: c.textSecondary }]}>{count}</Text>
    </View>
  );
}

interface CellProps {
  release: UpcomingRelease;
  now: Date;
  live: boolean;
  onMarkWatched: (item: UpcomingItem) => void;
}

// White words on a picture stay above 4.5:1 on the brightest one.
const SCRIM = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.92)'] as const;

/** A wide picture: alone on its day, or half of a pair. */
function PictureCell({ release, now, live, onMarkWatched, half }: CellProps & { half: boolean }) {
  const router = useRouter();
  const { theme: { colors: c } } = useAppTheme();
  const still = usePrefersReducedMotion();
  const item = leadItem(release);
  const countdown = useCountdown(item, now, live);
  const group = release.type === 'group';
  const out = countdown.state === 'out';
  const away = daysAway(displayDay(item), now);
  const when = out ? 'Out now'
    : countdown.state === 'soon' ? countdown.parts.slice(0, 2).map((p) => p.join('')).join(' ')
      : `${away} ${away === 1 ? 'day' : 'days'}`;
  const later = away > 30 ? ` · ${comingDay(displayDay(item), now)}` : '';
  const sub = group ? `${release.items.length} episodes · ${formatEpisodeRange(release.items)}` : half ? episodeCode(item) : `${episodeCode(item)} · ${item.episodeTitle}`;
  const art = item.backdropPath ?? item.posterPath;
  // Slow phones decode the smaller picture.
  const width = still || half ? 'w300' : 'w780';

  return (
    <PressableScale
      style={[half ? styles.picHalf : styles.pic, { backgroundColor: c.bgElevated, borderColor: c.hairline }, release.next && nextEdge(c, still), release.next && !half && styles.picNext]}
      onPress={() => router.push({ pathname: `/show/${item.tmdbShowId}` as any, params: { title: item.showTitle, poster_path: item.posterPath ?? '' } })}
      accessibilityRole="button"
      accessibilityLabel={`${item.showTitle}, ${sub}, ${spokenWhen(item, countdown, false, now)}`}
    >
      {!!art && (
        <Image
          source={{ uri: `https://image.tmdb.org/t/p/${item.backdropPath ? width : 'w342'}${art}` }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="top"
          transition={still ? 0 : 150}
          recyclingKey={release.key}
          cachePolicy="memory-disk"
        />
      )}
      <LinearGradient colors={SCRIM} locations={[0.2, 0.6, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {out && !group && item.episodeId != null && (
        <View style={styles.picTick}>
          <TickButton id={item.episodeId} onArt lime size={36} label="Mark as watched" onPress={() => onMarkWatched(item)} />
        </View>
      )}
      <View style={[styles.picFoot, half && styles.picFootHalf]}>
        <View style={styles.picWords}>
          <Text style={[styles.picTitle, half && styles.picTitleHalf]} numberOfLines={half ? 2 : 1}>{item.showTitle}</Text>
          <Text style={styles.picSub} numberOfLines={1}>{sub}{half ? '' : later}</Text>
        </View>
        {!half && (
          <View style={[styles.when, release.next && { backgroundColor: c.accentFill }]}>
            <Text style={[styles.whenText, release.next && { color: c.onAccent }]} maxFontSizeMultiplier={1.4}>{when}</Text>
          </View>
        )}
      </View>
    </PressableScale>
  );
}

function PosterCell({ release, now, live, onMarkWatched }: CellProps) {
  const item = leadItem(release);
  const countdown = useCountdown(item, now, live && !release.past);
  const group = release.type === 'group';
  const out = countdown.state === 'out';
  const away = daysAway(displayDay(item), now);
  return (
    <ShowPosterCard
      showId={item.tmdbShowId}
      title={item.showTitle}
      posterPath={item.posterPath}
      named
      label={group ? `${release.items.length} episodes` : episodeCode(item)}
      note={release.past ? agoLabel(item, now) : out ? 'Out now' : away > 30 ? comingDay(displayDay(item), now) : undefined}
      noteHot={out && !release.past}
      subtitle={group ? formatEpisodeRange(release.items) : item.episodeTitle}
      checkmark={out && !group && item.episodeId != null
        ? { isWatched: false, itemId: item.episodeId, onPress: () => onMarkWatched(item) }
        : undefined}
    />
  );
}

export const GridCells = memo(function GridCells({ look, cells, ...rest }: { look: GridLook; cells: UpcomingRelease[] } & Omit<CellProps, 'release'>) {
  if (look !== 'posters') {
    return (
      <View style={styles.pair}>
        {cells.map((release) => <PictureCell key={release.key} release={release} half={look === 'pair'} {...rest} />)}
      </View>
    );
  }
  return (
    <View style={styles.posters}>
      {cells.map((release) => <View key={release.key} style={styles.third}><PosterCell release={release} {...rest} /></View>)}
    </View>
  );
});

const styles = StyleSheet.create({
  pastLine: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 9, marginTop: 4, marginBottom: 12 },
  pastPill: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1 },
  pastText: { fontSize: 13, fontWeight: '700' },
  pastCount: { borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1 },
  pastNumber: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },

  dayLine: { alignItems: 'center', marginTop: 6, marginBottom: 10 },
  dayPill: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 7, paddingHorizontal: 15, paddingVertical: 7, borderRadius: 18, borderWidth: 1 },
  dayTitle: { fontSize: 13.5, fontWeight: '700' },
  dayDate: { fontSize: 12.5, fontWeight: '500' },

  heading: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 8, marginBottom: 9, marginHorizontal: 2 },
  headingTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  headingDate: { fontSize: 12.5, fontWeight: '500' },
  headingGrow: { flexGrow: 1 },

  pair: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  pic: { flex: 1, height: 148, borderRadius: 18, borderWidth: 1, overflow: 'hidden', justifyContent: 'flex-end' },
  picNext: { height: 176 },
  picHalf: { flex: 1, height: 118, borderRadius: 15, borderWidth: 1, overflow: 'hidden', justifyContent: 'flex-end' },
  picFoot: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 13, paddingBottom: 11 },
  picFootHalf: { paddingHorizontal: 11, paddingBottom: 9 },
  picWords: { flex: 1 },
  picTitle: { color: '#FFFFFF', fontSize: 17, lineHeight: 21, fontWeight: '700', letterSpacing: -0.2 },
  picTitleHalf: { fontSize: 14.5, lineHeight: 18 },
  picSub: { color: 'rgba(255, 255, 255, 0.88)', fontSize: 12.5, lineHeight: 17, fontWeight: '500' },
  picTick: { position: 'absolute', top: 9, right: 9, zIndex: 1 },
  when: { backgroundColor: 'rgba(0, 0, 0, 0.72)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  whenText: { color: '#FFFFFF', fontSize: 13, lineHeight: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },

  // The poster card brings 5 of space on each side.
  posters: { flexDirection: 'row', marginHorizontal: -5 },
  third: { width: '33.333%' },
});
