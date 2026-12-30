// Watch History: two or more episodes of a show on one day, as one card. Its
// poster opens the show; the rest of it opens and closes the episodes.
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { pad } from '../lib/dateFormat';
import { flyPoster } from '../lib/posterFlight';
import { useAppTheme } from '../lib/theme';
import { formatEpisodeRange } from '../lib/upcoming';
import { useLibraryPoster } from '../store/libraryPosters';
import type { HistoryEntry } from '../store/watchStore';
import { HistoryTick, POSTER_URL, styles as shared } from './HistoryRow';
import PressableScale from './PressableScale';

/** Episodes an open card shows at first, and adds at a time. */
const STEP = 20;

function HistoryGroupCard({ groupKey, items, partial, shown, onShow, untickable, onUntick }: {
  groupKey: string;
  /** Latest first. */
  items: HistoryEntry[];
  /** More of them may still have to load. */
  partial: boolean;
  /** How many episodes are open, 0 when closed. Kept by the list, because it
   *  reuses this card for other groups. */
  shown: number;
  onShow: (groupKey: string, count: number) => void;
  untickable: Set<number> | null;
  onUntick: (item: HistoryEntry) => void;
}) {
  const [{ show_id, show_title, show_poster_path }] = items;
  const cover = useLibraryPoster('show', show_id, show_poster_path);
  const router = useRouter();
  const { theme: { colors: c } } = useAppTheme();
  const open = shown > 0;
  const Chevron = open ? ChevronUp : ChevronDown;
  const count = `${items.length}${partial ? '+' : ''} episodes`;
  const inOrder = items
    .map((i) => ({ seasonNumber: i.episode.season_number, episodeNumber: i.episode.episode_number }))
    .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
  const range = formatEpisodeRange(inOrder);
  const seasons = inOrder[0].seasonNumber !== inOrder[inOrder.length - 1].seasonNumber;
  const more = Math.min(STEP, items.length - shown);

  return (
    <View style={[shared.card, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
      <View style={shared.row}>
        <PressableScale
          onPress={(event) => { flyPoster(event, cover, false, { width: 50, inset: 0 }); router.push(`/show/${show_id}`); }}
          accessibilityRole="button"
          accessibilityLabel={`Open ${show_title}`}
        >
          <Image
            source={cover ? { uri: `${POSTER_URL}${cover}` } : undefined}
            style={[shared.poster, { backgroundColor: c.bgElevated }]}
            contentFit="cover"
            transition={150}
            recyclingKey={cover}
          />
        </PressableScale>
        <PressableScale
          scaleTo={0.98}
          style={styles.head}
          onPress={() => { void Haptics.selectionAsync().catch(() => {}); onShow(groupKey, open ? 0 : STEP); }}
          accessibilityRole="button"
          accessibilityLabel={`${show_title}, ${count}, ${range}`}
          accessibilityHint={open ? 'Hides the episodes' : 'Shows the episodes'}
          accessibilityState={{ expanded: open }}
        >
          <View style={shared.words}>
            <Text style={[shared.title, { color: c.textPrimary }]} numberOfLines={1}>{show_title}</Text>
            <Text style={[shared.sub, { color: c.textSecondary }]} numberOfLines={1}>{range}</Text>
            <Text style={[styles.count, { color: c.textTertiary }]}>{count}</Text>
          </View>
          <View style={styles.chevron}><Chevron size={20} strokeWidth={2.25} color={c.textSecondary} /></View>
        </PressableScale>
      </View>

      {open && (
        <View style={[styles.body, { borderTopColor: c.hairline }]}>
          {items.slice(0, shown).map((item) => {
            const { tmdb_id, season_number, episode_number, title } = item.episode;
            return (
              <PressableScale
                key={item.id}
                scaleTo={0.98}
                style={styles.episode}
                onPress={() => router.push(`/episode/${tmdb_id}`)}
                accessibilityRole="button"
                accessibilityLabel={`Episode ${episode_number}, ${title}`}
              >
                <Text style={[styles.number, seasons && styles.numberWide, { color: c.textTertiary }]}>
                  {seasons ? `S${pad(season_number)} ` : ''}E{pad(episode_number)}
                </Text>
                <Text style={[styles.name, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
                <HistoryTick
                  label={`Mark episode ${episode_number} as unwatched`}
                  onPress={untickable?.has(tmdb_id) ? () => onUntick(item) : undefined}
                />
              </PressableScale>
            );
          })}
          {more > 0 && (
            <PressableScale style={styles.more} onPress={() => onShow(groupKey, shown + STEP)} accessibilityRole="button">
              <Text style={[styles.moreText, { color: c.accentInk }]}>Show {more} more</Text>
            </PressableScale>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 75 },
  count: { fontSize: 12, lineHeight: 16, fontWeight: '500', marginTop: 3 },
  chevron: { width: 28, alignItems: 'center' },
  body: { borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: 14, paddingVertical: 4 },
  episode: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  number: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 32 },
  numberWide: { minWidth: 58 },
  name: { flex: 1, fontSize: 14, fontWeight: '500' },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 14, fontWeight: '700' },
});

export default memo(HistoryGroupCard);
