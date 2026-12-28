// client-mobile/components/LibraryPockets.tsx
// The Library block on Profile (approved 2026-12-28): four tiles in the colour
// of their first poster, with the posters standing in a pocket at the bottom.
// Pressing a tile spreads them. Slow phones and Reduce Motion get the same
// tile on plain glass, and the posters stay where they are.

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Film, ListChecks, Plus, Tv2, type LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { isAnimeByGenresAndLanguage, isAnimeByGenreStringAndLanguage } from '../lib/anime';
import { SNAP_SPRING, usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { useListsStore } from '../store/listsStore';
import { useWatchStore } from '../store/watchStore';
import GlassSurface from './GlassSurface';
import PosterTint, { TINT_QUIET } from './PosterTint';
import PressableScale from './PressableScale';
import ToriiIcon from './ToriiIcon';

// Sideways step and turn of each poster, at rest and spread. The first poster
// stands in front; one poster alone stands in the middle.
const FAN: Record<number, { x: number; turn: number }[]> = {
  1: [{ x: 0, turn: 0 }],
  2: [{ x: -21, turn: -4 }, { x: 21, turn: 4 }],
  3: [{ x: 0, turn: 0 }, { x: -39, turn: -7 }, { x: 39, turn: 7 }],
};

function FanPoster({ path, at, spread }: { path: string; at: { x: number; turn: number }; spread: SharedValue<number> }) {
  const { theme: { colors: c } } = useAppTheme();
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: at.x * (1 + 0.18 * spread.value) },
      { translateY: (at.x ? -3 : -6) * spread.value },
      { rotate: `${at.turn * (1 + 0.6 * spread.value)}deg` },
    ],
  }));
  return (
    <Animated.View style={[styles.poster, { backgroundColor: c.bgElevated, borderColor: c.hairline }, style]}>
      <Image source={{ uri: `https://image.tmdb.org/t/p/w185${path}` }} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={path} cachePolicy="memory-disk" />
    </Animated.View>
  );
}

interface FaceProps {
  title: string;
  sub: string;
  Icon: LucideIcon | typeof ToriiIcon;
  posters: string[];
  /** Nothing here yet: a dashed place with a plus says what to do. */
  empty?: boolean;
  spread?: SharedValue<number>;
}

/** One tile without its press, so the app guide can show the same one. */
export function PocketFace({ title, sub, Icon, posters, empty = false, spread }: FaceProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const still = usePrefersReducedMotion();
  const rest = useSharedValue(0);
  const shown = posters.slice(0, 3);
  const tinted = shown.length > 0 && !still;
  return (
    <GlassSurface radius={20} style={styles.tile}>
      <PosterTint path={shown[0]} />
      <View style={styles.pocket}>
        {/* The first poster is drawn last, so it stands in front. */}
        {shown.map((path, i) => <FanPoster key={path} path={path} at={FAN[shown.length][i]} spread={spread ?? rest} />).reverse()}
        {empty && (
          <View style={[styles.poster, styles.blank, { borderColor: c.textTertiary, backgroundColor: c.glassFill }]}>
            <Plus color={c.accentInk} size={22} strokeWidth={2} />
          </View>
        )}
      </View>
      <View style={styles.head}>
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={[styles.title, { color: c.textPrimary }]}>{title}</Text>
          <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={[styles.sub, { color: tinted ? TINT_QUIET[theme.name] : c.textSecondary }]}>{sub}</Text>
        </View>
        <View style={[styles.chip, { backgroundColor: c.bg }]}>
          <Icon color={c.accentInk} size={17} strokeWidth={2} />
        </View>
      </View>
    </GlassSurface>
  );
}

function PocketTile({ href, ...face }: Omit<FaceProps, 'spread'> & { href: string }) {
  const router = useRouter();
  const still = usePrefersReducedMotion();
  const spread = useSharedValue(0);
  const lean = (to: number) => { if (!still) spread.value = withSpring(to, SNAP_SPRING); };
  return (
    <PressableScale
      style={styles.slot}
      scaleTo={0.98}
      onPress={() => router.push(href as any)}
      onPressIn={() => lean(1)}
      onPressOut={() => lean(0)}
      accessibilityLabel={[`My ${face.title}`, face.sub].filter(Boolean).join(', ')}
    >
      <PocketFace {...face} spread={spread} />
    </PressableScale>
  );
}

const firstThree = (paths: (string | null | undefined)[]) =>
  [...new Set(paths.filter((path): path is string => !!path))].slice(0, 3);
const said = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

export default function LibraryPockets() {
  const watchlist = useWatchStore((s) => s.watchlist);
  const movieWatchlist = useWatchStore((s) => s.movieWatchlist);
  const showsKnown = useWatchStore((s) => s.watchlistSyncedAt != null && !s.isLoadingWatchlist);
  const moviesKnown = useWatchStore((s) => s.watchlistSyncedAt != null && !s.isLoadingMovies);
  const lists = useListsStore((s) => s.lists);
  const listsKnown = useListsStore((s) => s.listsFetchedAt != null);

  // Anime has its own page, so it is left out of Shows and Movies here exactly
  // as it is on those pages. Titles still to watch lend their posters first.
  const { shows, movies, anime } = useMemo(() => {
    const entries = [...watchlist.to_watch.results, ...watchlist.up_to_date.results, ...watchlist.archived.results];
    const next = new Set(watchlist.to_watch.results);
    const films = [...movieWatchlist.watch_next, ...movieWatchlist.watched];
    const waiting = new Set(movieWatchlist.watch_next);
    const allShows = entries.map((e) => ({
      poster: e.show.poster_path, waits: next.has(e), anime: isAnimeByGenresAndLanguage(e.show.genres, e.show.original_language) }));
    const allMovies = films.map((i) => ({
      poster: i.movie.poster_path, waits: waiting.has(i), anime: isAnimeByGenreStringAndLanguage(i.movie.genres_string, i.movie.original_language) }));
    return {
      shows: allShows.filter((t) => !t.anime),
      movies: allMovies.filter((t) => !t.anime),
      anime: [...allShows, ...allMovies].filter((t) => t.anime).sort((a, b) => Number(b.waits) - Number(a.waits)),
    };
  }, [watchlist, movieWatchlist]);

  const pocket = (titles: typeof shows, noun: string, known: boolean) => {
    const waits = titles.filter((t) => t.waits).length;
    const empty = titles.length === 0 && known;
    return {
      posters: firstThree(titles.map((t) => t.poster)),
      empty,
      sub: empty ? 'Add your first' : !titles.length ? '' : waits ? `${waits} to watch` : said(titles.length, noun),
    };
  };
  const noLists = lists.length === 0;

  return (
    <View style={styles.grid}>
      <PocketTile title="Shows" Icon={Tv2} href="/profile/shows" {...pocket(shows, 'show', showsKnown)} />
      <PocketTile title="Movies" Icon={Film} href="/profile/movies" {...pocket(movies, 'movie', moviesKnown)} />
      <PocketTile title="Anime" Icon={ToriiIcon} href="/profile/anime" {...pocket(anime, 'title', showsKnown && moviesKnown)} />
      <PocketTile title="Lists" Icon={ListChecks} href="/lists"
        posters={firstThree(lists.flatMap((list) => list.cover_posters))}
        empty={noLists && listsKnown}
        sub={!noLists ? said(lists.length, 'list') : listsKnown ? 'Make a list' : ''} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  slot: { flexBasis: '45%', flexGrow: 1 },
  tile: { height: 172 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, paddingTop: 12, paddingLeft: 14, paddingRight: 11 },
  words: { flex: 1 },
  title: { fontSize: 17, lineHeight: 21, fontWeight: '800', letterSpacing: -0.2 },
  sub: { fontSize: 12.5, lineHeight: 17, fontWeight: '600' },
  chip: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', opacity: 0.85 },
  pocket: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 108, alignItems: 'center' },
  poster: { position: 'absolute', top: 4, width: 72, height: 108, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', transformOrigin: ['50%', '130%', 0] },
  blank: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
});
