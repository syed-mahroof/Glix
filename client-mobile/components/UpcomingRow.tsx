// Upcoming > List: one episode in the colour of its poster. The next release
// is larger, with a lime edge and a running countdown; a missed one is a
// compact row that says how long ago it aired.

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatDaysAgo, pad } from '../lib/dateFormat';
import { usePrefersReducedMotion } from '../lib/motion';
import { flyPoster } from '../lib/posterFlight';
import { useAppTheme, withAlpha, type ThemeColors } from '../lib/theme';
import type { UpcomingItem } from '../lib/upcoming';
import { dayPill, displayDay, type Countdown } from '../lib/upcomingLayout';
import PosterTint, { TINT_QUIET } from './PosterTint';
import PressableScale from './PressableScale';
import TickButton from './TickButton';
import UpcomingCountdown, { useCountdown } from './UpcomingCountdown';

export const POSTER_URL = 'https://image.tmdb.org/t/p/w185';

export const episodeCode = (item: UpcomingItem): string => `S${pad(item.seasonNumber)} E${pad(item.episodeNumber)}`;

/** "3 days ago" for a missed episode. */
export function agoLabel(item: UpcomingItem, now: Date): string {
  const label = formatDaysAgo(displayDay(item), now);
  return label[0] + label.slice(1).toLowerCase();
}

/** When it is out, in words for a screen reader. The running numbers are left
 *  out, or the label would change every second. */
export function spokenWhen(item: UpcomingItem, countdown: Countdown, past: boolean, now: Date): string {
  if (past) return agoLabel(item, now);
  if (countdown.state === 'out') return 'out now';
  const day = dayPill(displayDay(item), now);
  return [day.date && day.title, day.date, countdown.clock].filter(Boolean).join(', ');
}

/** Edge and glow of the next release. No shadow on slow phones. */
export function nextEdge(c: ThemeColors, still: boolean) {
  return { borderWidth: 1.5, borderColor: c.accentInk, ...(still ? null : { boxShadow: `0px 6px 24px ${withAlpha(c.accentFill, 0.16)}` }) };
}

function UpcomingRow({ item, now, past, next, live, onMarkWatched }: {
  item: UpcomingItem;
  now: Date;
  past: boolean;
  next: boolean;
  /** The page is on screen, so the countdown may run. */
  live: boolean;
  onMarkWatched: (item: UpcomingItem) => void;
}) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const still = usePrefersReducedMotion();
  const countdown = useCountdown(item, now, live && !past);
  const aired = countdown.state === 'out';
  const quiet = TINT_QUIET[theme.name];
  const poster = past ? styles.posterPast : next ? styles.posterNext : styles.poster;

  return (
    <PressableScale
      style={[styles.card, past && styles.cardPast, { backgroundColor: c.glassFill, borderColor: c.hairline }, next && nextEdge(c, still)]}
      onPress={(event) => {
        flyPoster(event, item.posterPath, false, { width: poster.width, inset: 10 });
        router.push({ pathname: `/show/${item.tmdbShowId}` as any, params: { title: item.showTitle, poster_path: item.posterPath ?? '' } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${item.showTitle}, ${episodeCode(item)}, ${item.episodeTitle}, ${spokenWhen(item, countdown, past, now)}`}
    >
      {!past && <PosterTint path={item.posterPath} />}
      <Image
        source={item.posterPath ? { uri: `${POSTER_URL}${item.posterPath}` } : undefined}
        style={[poster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        transition={150}
        recyclingKey={String(item.tmdbShowId)}
        cachePolicy="memory-disk"
      />
      <View style={styles.words}>
        <Text style={[styles.title, next && styles.titleNext, { color: c.textPrimary }]} numberOfLines={next ? 2 : 1}>{item.showTitle}</Text>
        <Text style={[styles.sub, { color: past ? c.textSecondary : quiet }]} numberOfLines={1}>{episodeCode(item)} · {item.episodeTitle}</Text>
        {past
          ? <Text style={[styles.ago, { color: c.negative }]}>{agoLabel(item, now)}</Text>
          : <UpcomingCountdown countdown={countdown} itemKey={item.key} next={next} quiet={quiet} />}
      </View>
      {aired && item.episodeId != null && (
        <TickButton id={item.episodeId} lime={next} label="Mark as watched" onPress={() => onMarkWatched(item)} />
      )}
    </PressableScale>
  );
}

export default memo(UpcomingRow);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 10, paddingRight: 13, marginBottom: 10, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  cardPast: { padding: 8, paddingRight: 13 },
  poster: { width: 58, height: 87, borderRadius: 11 },
  posterNext: { width: 70, height: 105, borderRadius: 12 },
  posterPast: { width: 46, height: 69, borderRadius: 10 },
  words: { flex: 1 },
  title: { fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: -0.2 },
  titleNext: { fontSize: 17, lineHeight: 21 },
  sub: { fontSize: 13, lineHeight: 18, fontWeight: '500', marginTop: 2 },
  ago: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
});
