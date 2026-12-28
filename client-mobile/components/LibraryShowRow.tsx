// A show on My Shows and My Anime: the colour of its poster, a bar of the
// whole series with one piece per season, and what comes next. The words and
// the shelf come from lib/libraryShelves.ts.

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Check, Play } from 'lucide-react-native';
import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { seasonBars, showCard } from '../lib/libraryShelves';
import { flyPoster } from '../lib/posterFlight';
import { useAppTheme, withAlpha } from '../lib/theme';
import { useLibraryPoster } from '../store/libraryPosters';
import type { WatchlistEntry } from '../store/watchStore';
import PosterTint, { TINT_QUIET } from './PosterTint';
import PressableScale from './PressableScale';
import StarRatingDisplay from './StarRatingDisplay';

function LibraryShowRow({ entry }: { entry: WatchlistEntry }) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const quiet = TINT_QUIET[theme.name];
  const { show, my_rating: rating } = entry;
  const cover = useLibraryPoster('show', show.tmdb_id, show.poster_path);
  const card = useMemo(() => showCard(entry), [entry]);
  const bars = useMemo(() => seasonBars(entry), [entry]);
  const finished = card.shelf === 'finished';
  // Very long shows: thinner gaps first, then one plain bar.
  const pieces = bars.length <= 40 ? bars : [bars.reduce((all, b) => ({ season: 1, total: all.total + b.total, watched: all.watched + b.watched }))];

  return (
    <PressableScale
      style={[styles.card, { backgroundColor: c.glassFill, borderColor: finished ? withAlpha(c.accentInk, 0.4) : c.hairline }]}
      onPress={(event) => { flyPoster(event, cover, false, { width: 64, inset: 9 }); router.push(`/show/${show.tmdb_id}`); }}
      accessibilityRole="button"
      accessibilityLabel={[show.title, card.sub.replace(/ · /g, ', '), card.count, rating != null && `rated ${rating} out of 5`, card.coming].filter(Boolean).join(', ')}
    >
      <PosterTint path={cover} />
      <Image
        source={cover ? { uri: `https://image.tmdb.org/t/p/w185${cover}` } : undefined}
        style={[styles.poster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        transition={150}
        recyclingKey={String(show.tmdb_id)}
        cachePolicy="memory-disk"
      />
      <View style={styles.words}>
        <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={2}>{show.title}</Text>
        <Text style={[styles.sub, { color: quiet }]} numberOfLines={1}>{card.sub}</Text>

        {card.shelf === 'notOut' ? (
          <View style={[styles.outline, { borderColor: withAlpha(c.textPrimary, 0.44) }]} />
        ) : (
          <View style={[styles.bars, { gap: pieces.length > 14 ? 1 : 3 }]}>
            {pieces.map((b) => (
              <View key={b.season} style={[styles.piece, { flex: b.total, backgroundColor: withAlpha(c.textPrimary, 0.17) }]}>
                {b.watched > 0 && <View style={[styles.fill, { backgroundColor: c.accentFill, width: `${(b.watched / b.total) * 100}%` }]} />}
              </View>
            ))}
          </View>
        )}

        <View style={styles.foot}>
          {finished && rating != null && <StarRatingDisplay rating={rating} size={14} inactiveColor={quiet} />}
          {!!card.count && <Text style={[styles.count, { color: quiet }]} numberOfLines={1}>{card.count}</Text>}
          {card.next ? (
            <PressableScale
              onPress={(event) => { event.stopPropagation(); router.push(`/episode/${card.next!.id}`); }}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 14 }}
              style={[styles.next, { backgroundColor: c.accentFill }]}
              accessibilityRole="button"
              accessibilityLabel={`Open next episode, ${card.next.label}`}
            >
              <Play color={c.onAccent} fill={c.onAccent} size={10} />
              <Text style={[styles.nextText, { color: c.onAccent }]} maxFontSizeMultiplier={1.3}>{card.next.label}</Text>
            </PressableScale>
          ) : !!card.coming && (
            <Text style={[styles.count, styles.coming, { color: c.accentInk }]} numberOfLines={1}>{card.coming}</Text>
          )}
        </View>
      </View>
      {finished && (
        <View style={[styles.seal, { backgroundColor: c.accentFill, borderColor: withAlpha(c.accentInk, 0.2) }]}>
          <Check color={c.onAccent} size={18} strokeWidth={3} />
        </View>
      )}
    </PressableScale>
  );
}

export default memo(LibraryShowRow);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 9, paddingRight: 14, marginBottom: 9, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  poster: { width: 64, height: 96, borderRadius: 11 },
  words: { flex: 1 },
  title: { fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 12.5, lineHeight: 17, fontWeight: '500', marginTop: 1 },
  bars: { flexDirection: 'row', marginTop: 10, marginBottom: 7 },
  piece: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  outline: { height: 7, borderRadius: 4, borderWidth: 1, borderStyle: 'dashed', marginTop: 10, marginBottom: 6 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  count: { fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'], flexShrink: 1 },
  coming: { fontWeight: '700' },
  next: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 'auto' },
  nextText: { fontSize: 12, lineHeight: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  // The border is the soft ring around the seal.
  seal: { width: 48, height: 48, borderRadius: 24, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
});
