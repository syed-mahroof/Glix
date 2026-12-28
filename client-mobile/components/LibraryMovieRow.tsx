// A movie on My Movies and My Anime: a ticket in the colour of its poster.
// Once seen, the lime stub stays, with the user's rating and the date.

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Check, Repeat, Star, Ticket } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';

import { hasAired } from '../lib/dateFormat';
import { formatRuntime, movieSeenOn, seenLine } from '../lib/libraryShelves';
import { isReduceMotionEnabled } from '../lib/motion';
import { flyPoster } from '../lib/posterFlight';
import { useAppTheme } from '../lib/theme';
import { STUB_WIDTH } from '../lib/ticketPath';
import { useDeferredCommit } from '../lib/useDeferredCommit';
import { useLibraryPoster } from '../store/libraryPosters';
import type { MovieWatchlistItem } from '../store/watchStore';
import PosterTint, { TINT_QUIET } from './PosterTint';
import PressableScale from './PressableScale';
import WatchTick, { EASE_OUT, TICK_MS, useWatchTick } from './WatchTick';

function LibraryMovieRow({ item, onWatched }: { item: MovieWatchlistItem; onWatched: (movieId: number) => void }) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const quiet = TINT_QUIET[theme.name];
  const { movie, my_rating: rating } = item;
  const seen = movie.is_watched;
  const cover = useLibraryPoster('movie', movie.tmdb_id, movie.poster_path);
  const year = movie.release_date?.slice(0, 4);
  const runtime = formatRuntime(movie.runtime_minutes);
  const genres = movie.genres_string?.split(',').slice(0, 2).map((g) => g.trim()).filter(Boolean).join(' · ');
  const line = seen ? seenLine(item) : '';
  const LineIcon = item.theater_format == null ? Repeat : Ticket;
  const out = hasAired(movie.release_date);

  const tick = useWatchTick(false);
  const lime = useSharedValue(0);
  const busy = useRef(false);
  const deferCommit = useDeferredCommit(movie.tmdb_id);
  const rest = useCallback(() => { busy.current = false; tick.settle(false); lime.value = 0; }, [tick, lime]);
  useEffect(rest, [movie.tmdb_id, seen, rest]);
  const limeStyle = useAnimatedStyle(() => ({ opacity: lime.value }));

  const mark = () => {
    if (busy.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (isReduceMotionEnabled()) { onWatched(movie.tmdb_id); return; }
    busy.current = true;
    tick.play(true);
    lime.value = withTiming(1, { duration: 200, easing: EASE_OUT });
    // A mark the store refuses leaves the row here, so clear it again.
    deferCommit(() => onWatched(movie.tmdb_id), TICK_MS, rest);
  };

  return (
    <PressableScale
      style={[styles.card, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
      onPress={(event) => { flyPoster(event, cover, true, { width: 57, inset: 9 }); router.push(`/movie/${movie.tmdb_id}`); }}
      accessibilityRole="button"
      accessibilityLabel={[movie.title, year, runtime, line, seen && `watched ${movieSeenOn(item)}`, seen && rating != null && `rated ${rating} out of 5`].filter(Boolean).join(', ')}
    >
      <View style={styles.body}>
        <PosterTint path={cover} />
        <Image
          source={cover ? { uri: `https://image.tmdb.org/t/p/w185${cover}` } : undefined}
          style={[styles.poster, { backgroundColor: c.bgElevated }]}
          contentFit="cover"
          transition={150}
          recyclingKey={String(movie.tmdb_id)}
          cachePolicy="memory-disk"
        />
        <View style={styles.words}>
          <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={2}>{movie.title}</Text>
          {!!genres && <Text style={[styles.meta, { color: quiet }]} numberOfLines={1}>{genres}</Text>}
          {seen && !!(year || runtime) && <Text style={[styles.meta, { color: quiet }]} numberOfLines={1}>{[year, runtime].filter(Boolean).join(' · ')}</Text>}
          {!!line && (
            <View style={styles.tag}>
              <LineIcon color={c.accentInk} size={13} strokeWidth={2.2} />
              <Text style={[styles.tagText, { color: c.accentInk }]} numberOfLines={1}>{line}</Text>
            </View>
          )}
        </View>
      </View>

      <View style={[styles.stub, { backgroundColor: seen ? c.accentFill : c.glassFill }]}>
        {seen ? (
          <>
            {rating != null
              ? <Text style={[styles.rating, { color: c.onAccent }]} maxFontSizeMultiplier={1.2}>{rating}</Text>
              : <Check color={c.onAccent} size={24} strokeWidth={3} />}
            {rating != null && <Star color={c.onAccent} fill={c.onAccent} size={13} />}
            <Text style={[styles.small, styles.seenOn, { color: c.onAccent }]} numberOfLines={1} maxFontSizeMultiplier={1.2} adjustsFontSizeToFit>{movieSeenOn(item)}</Text>
          </>
        ) : (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.accentFill }, limeStyle]} />
            {!!year && <Text style={[styles.small, { color: quiet }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{year}</Text>}
            {!!runtime && <Text style={[styles.runtime, { color: c.accentInk }]} numberOfLines={1} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit>{runtime}</Text>}
            <Pressable
              onPress={(event) => { event.stopPropagation(); mark(); }}
              disabled={!out}
              hitSlop={12}
              style={[styles.tick, !out && styles.off]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: false, disabled: !out }}
              accessibilityLabel={out ? 'Mark as watched' : "Hasn't released yet"}
            >
              <WatchTick tick={tick} size={30} />
            </Pressable>
          </>
        )}
      </View>

      {/* The seam: a punched line between two half holes, in the page colour. */}
      <View pointerEvents="none" style={styles.seam}>
        <Svg width={3} height="100%">
          <Line x1="1.5" y1="10" x2="1.5" y2="100%" stroke={c.bg} strokeWidth={3} strokeLinecap="round" strokeDasharray="0.1 7" />
        </Svg>
      </View>
      <View pointerEvents="none" style={[styles.hole, styles.holeTop, { backgroundColor: c.bg }]} />
      <View pointerEvents="none" style={[styles.hole, styles.holeEnd, { backgroundColor: c.bg }]} />
    </PressableScale>
  );
}

export default memo(LibraryMovieRow);

const HOLE = 16;
const styles = StyleSheet.create({
  card: { flexDirection: 'row', minHeight: 104, marginBottom: 9, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingLeft: 9, paddingRight: 12, overflow: 'hidden' },
  poster: { width: 57, height: 86, borderRadius: 9 },
  words: { flex: 1 },
  title: { fontSize: 15, lineHeight: 19, fontWeight: '700', letterSpacing: -0.2 },
  meta: { fontSize: 12.5, lineHeight: 17, fontWeight: '500', marginTop: 1 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  tagText: { fontSize: 11.5, lineHeight: 15, fontWeight: '700', flexShrink: 1 },
  stub: { width: STUB_WIDTH, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  rating: { fontSize: 24, lineHeight: 27, fontWeight: '800', fontVariant: ['tabular-nums'] },
  small: { fontSize: 11.5, lineHeight: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  seenOn: { marginTop: 6, fontWeight: '700' },
  runtime: { fontSize: 14, lineHeight: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tick: { marginTop: 5 },
  off: { opacity: 0.35 },
  seam: { position: 'absolute', top: 0, bottom: 0, right: STUB_WIDTH - 1.5, width: 3 },
  hole: { position: 'absolute', right: STUB_WIDTH - HOLE / 2, width: HOLE, height: HOLE, borderRadius: HOLE / 2 },
  holeTop: { top: -HOLE / 2 },
  holeEnd: { bottom: -HOLE / 2 },
});
