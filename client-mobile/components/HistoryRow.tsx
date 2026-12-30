// Watch History: the card of a show with one episode that day, and the tick
// both cards share. The day is in the heading above, so no card repeats it.
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { pad } from '../lib/dateFormat';
import { flyPoster } from '../lib/posterFlight';
import { useAppTheme } from '../lib/theme';
import { useLibraryPoster } from '../store/libraryPosters';
import type { HistoryEntry } from '../store/watchStore';
import PressableScale from './PressableScale';

export const POSTER_URL = 'https://image.tmdb.org/t/p/w185';

/** Quiet on purpose: everything on this page is watched. `onPress` is absent
 *  when the episode can't be toggled from here (its show is no longer on the
 *  watchlist); the tick is then a plain badge. */
export function HistoryTick({ label, onPress }: { label: string; onPress?: () => void }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <Pressable
      onPress={(event) => { event.stopPropagation(); onPress?.(); }}
      disabled={!onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.tick, { borderColor: c.textTertiary, opacity: pressed ? 0.5 : 1 }]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: true, disabled: !onPress }}
      accessibilityLabel={label}
    >
      <Check size={15} strokeWidth={2.75} color={c.textSecondary} />
    </Pressable>
  );
}

function HistoryRow({ item, onUntick }: { item: HistoryEntry; onUntick?: (item: HistoryEntry) => void }) {
  const cover = useLibraryPoster('show', item.show_id, item.show_poster_path);
  const router = useRouter();
  const { theme: { colors: c } } = useAppTheme();
  const { season_number, episode_number, title } = item.episode;
  const code = `S${pad(season_number)} E${pad(episode_number)}`;

  return (
    <PressableScale
      style={[styles.card, styles.row, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
      onPress={(event) => { flyPoster(event, cover, false, { width: 50, inset: 10 }); router.push(`/show/${item.show_id}`); }}
      accessibilityRole="button"
      accessibilityLabel={[item.show_title, code, title].filter(Boolean).join(', ')}
    >
      <Image
        source={cover ? { uri: `${POSTER_URL}${cover}` } : undefined}
        style={[styles.poster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        transition={150}
        recyclingKey={cover}
      />
      <View style={styles.words}>
        <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={1}>{item.show_title}</Text>
        <Text style={[styles.sub, { color: c.textSecondary }]} numberOfLines={1}>{title ? `${code} · ${title}` : code}</Text>
      </View>
      <HistoryTick label="Mark as unwatched" onPress={onUntick && (() => onUntick(item))} />
    </PressableScale>
  );
}

/** Shared with the folded card, so the two line up. */
export const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 10, paddingRight: 14 },
  poster: { width: 50, height: 75, borderRadius: 10 },
  words: { flex: 1 },
  title: { fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 13, lineHeight: 18, fontWeight: '500', marginTop: 2 },
  tick: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});

// Memoised: a parent re-render skips the rows that did not change.
export default memo(HistoryRow);
