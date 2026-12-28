import { useLibraryPoster } from '../store/libraryPosters';
import { flyPoster } from '../lib/posterFlight';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import PressableScale from './PressableScale';
import { useAppTheme } from '../lib/theme';
import { HistoryEntry } from '../store/watchStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function HistoryRow({
  item,
  onUntick,
}: {
  item: HistoryEntry;
  /** Absent when the episode can't be toggled from here (its show is no
   *  longer on the watchlist) — the tick then stays a plain badge. */
  onUntick?: (item: HistoryEntry) => void;
}) {
  const cover = useLibraryPoster('show', item.show_id, item.show_poster_path);
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  const dateStr = new Date(item.watched_at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <PressableScale
      style={[styles.row, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
      onPress={(event) => { flyPoster(event, cover, false, { width: 54, inset: 10 }); router.push(`/show/${item.show_id}`); }}
      accessibilityRole="button"
    >
      <Image
        source={cover ? { uri: `${POSTER_BASE_URL}${cover}` } : undefined}
        style={[styles.poster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        transition={150}
      />
      <View style={styles.textCol}>
        <Text style={[styles.showTitle, { color: c.textPrimary }]} numberOfLines={1}>
          {item.show_title}
        </Text>
        <Text style={[styles.episodeLabel, { color: c.accentInk }]} numberOfLines={1}>
          S{pad(item.episode.season_number)} · E{pad(item.episode.episode_number)}
        </Text>
        <Text style={[styles.episodeTitle, { color: c.textSecondary }]} numberOfLines={1}>
          {item.episode.title}
        </Text>
        <Text style={[styles.dateText, { color: c.textTertiary }]} numberOfLines={1}>
          Watched {dateStr}
        </Text>
      </View>
      
      <Pressable
        onPress={(event) => { event.stopPropagation(); onUntick?.(item); }}
        disabled={!onUntick}
        hitSlop={12}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: true, disabled: !onUntick }}
        accessibilityLabel="Mark as unwatched"
      >
        <View style={[styles.checkCircle, { backgroundColor: c.accentFill, borderColor: c.accentFill }]}>
          <Text style={[styles.checkMark, { color: c.onAccent }]}>✓</Text>
        </View>
      </Pressable>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 10,
    marginBottom: 8,
  },
  poster: {
    width: 54,
    height: 80,
    borderRadius: 10,
  },
  textCol: {
    flex: 1,
    gap: 3,
  },
  showTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  episodeLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  episodeTitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  dateText: {
    fontSize: 11,
    marginTop: 2,
  },
  checkCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 16,
    fontWeight: '900',
    lineHeight: 20,
  },
});

// Memoised: rendered per FlashList cell with primitive/stable props, so a
// parent re-render (store or refresh state) skips unchanged rows.
export default memo(HistoryRow);
