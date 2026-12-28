import { Image } from 'expo-image';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '../lib/api';
import { extractErrorMessage } from '../lib/errors';
import type { ProfileAppearance } from '../lib/profileAppearance';
import { useAppTheme } from '../lib/theme';
import type { DiscoverMediaItem } from '../store/discoverStore';
import { useWatchStore } from '../store/watchStore';
import PressableScale from './PressableScale';

type Source = 'Trending' | 'My library' | 'Search' | 'No cover';
type Title = Pick<DiscoverMediaItem, 'media_type' | 'tmdb_id' | 'title' | 'backdrop_path' | 'poster_path'>;
const cdn = 'https://image.tmdb.org/t/p/w300';

export default function ProfileCoverPicker({ value, onChange }: {
  value: ProfileAppearance; onChange: (next: ProfileAppearance) => void;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const [source, setSource] = useState<Source>('Trending');
  const [query, setQuery] = useState('');
  const [titles, setTitles] = useState<Title[]>([]);
  const [title, setTitle] = useState<Title>();
  const [backdrops, setBackdrops] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingArt, setLoadingArt] = useState(false);
  const [error, setError] = useState('');
  const [artError, setArtError] = useState('');
  const [retry, setRetry] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);

  const shows = useWatchStore(s => s.watchlist);
  const movies = useWatchStore(s => s.movieWatchlist);
  const library = useMemo<Title[]>(() => [
    ...[shows.to_watch, shows.up_to_date, shows.archived].flatMap(bucket =>
      bucket.results.map(({ show }) => ({
        tmdb_id: show.tmdb_id, title: show.title, backdrop_path: show.backdrop_path,
        poster_path: show.poster_path, media_type: 'tv' as const,
      }))),
    ...movies.watch_next.map(({ movie }) => ({ ...movie, media_type: 'movie' as const })),
    ...movies.watched.map(({ movie }) => ({ ...movie, media_type: 'movie' as const })),
  ], [shows, movies]);

  useEffect(() => {
    setError('');
    setLoading(false);
    setTitles([]);
    if (source === 'No cover' || source === 'My library' || (source === 'Search' && query.trim().length < 2)) return;
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      const path = source === 'Trending' ? '/profile/backdrops/trending/' : '/search/universal/';
      api.get<{ results: Title[] }>(path, { params: { query: query.trim() }, signal: controller.signal })
        .then(({ data }) => { if (!controller.signal.aborted) setTitles(data.results); })
        .catch(err => { if (!controller.signal.aborted) setError(extractErrorMessage(err)); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, source === 'Search' ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [source, query, retry]);

  useEffect(() => {
    setArtError('');
    setLoadingArt(false);
    setBackdrops(title?.backdrop_path ? [title.backdrop_path] : []);
    if (!title) return;
    const controller = new AbortController();
    setLoadingArt(true);
    api.get<{ backdrops: string[] }>(`/profile/backdrops/${title.media_type}/${title.tmdb_id}/`, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setBackdrops([...new Set([...(title.backdrop_path ? [title.backdrop_path] : []), ...data.backdrops])]);
      })
      .catch(err => { if (!controller.signal.aborted) setArtError(extractErrorMessage(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoadingArt(false); });
    return () => controller.abort();
  }, [title]);

  const shownTitles = source === 'My library' ? library : titles;
  const range = value.crop ?? 50;
  const updateCrop = (crop: number) => onChange({ ...value, crop: Math.max(0, Math.min(100, Math.round(crop))) });

  return <View style={styles.body}>
    <View style={styles.sources}>
      {(['Trending', 'My library', 'Search', 'No cover'] as const).map(label =>
        <PressableScale key={label} accessibilityRole="button" accessibilityState={{ selected: source === label }}
          style={[styles.pill, { backgroundColor: source === label ? c.accentFill : c.glassFill }]}
          onPress={() => {
            setSource(label); setQuery(''); setTitle(undefined);
            if (label === 'No cover') onChange({ ...value, cover: null });
          }}>
          <Text style={{ color: source === label ? c.onAccent : c.textPrimary, fontSize: 11, fontWeight: '700' }}>{label}</Text>
        </PressableScale>)}
    </View>
    {source === 'No cover' ? <Text style={{ color: c.textSecondary }}>Your profile uses the Glix halo.</Text> : <>
      {source === 'Search' && <TextInput accessibilityLabel="Search titles" placeholder="Search movies and shows"
        value={query} onChangeText={setQuery} maxLength={100} autoCorrect={false} placeholderTextColor={c.textTertiary}
        style={[styles.search, { color: c.textPrimary, backgroundColor: c.glassFill, borderColor: c.hairline }]} />}
      {loading ? <ActivityIndicator accessibilityLabel="Loading titles" color={c.accentInk} /> : error ?
        <PressableScale accessibilityRole="button" onPress={() => setRetry(retry + 1)}>
          <Text style={{ color: c.textSecondary }}>{error} Tap to retry.</Text>
        </PressableScale> : shownTitles.length === 0 ?
          <Text style={{ color: c.textSecondary }}>{source === 'Search' && query.trim().length < 2 ? 'Enter a title to find its artwork.' : 'No titles found.'}</Text> :
          // A list, not a ScrollView: "My library" can hold hundreds of titles.
          <FlatList horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}
            data={shownTitles} extraData={title} keyExtractor={item => `${item.media_type}:${item.tmdb_id}`}
            renderItem={({ item }) => {
              const selected = !!title && title.tmdb_id === item.tmdb_id && title.media_type === item.media_type;
              const image = item.backdrop_path ?? item.poster_path;
              return <PressableScale accessibilityRole="button"
                accessibilityLabel={item.title} accessibilityState={{ selected }} style={{ width: 103 }}
                onPress={() => { setTitle(item); if (item.backdrop_path) onChange({ ...value, cover: item.backdrop_path, crop: 50 }); }}>
                <Image source={image ? cdn + image : undefined} contentFit="cover" style={[styles.thumbnail,
                  { backgroundColor: c.glassFill, borderColor: selected ? c.accentFill : c.hairline }]} />
                <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 11, marginTop: 4 }}>{item.title}</Text>
              </PressableScale>;
            }} />}
      {title && <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{title.title}</Text>}
      {loadingArt && <ActivityIndicator accessibilityLabel="Loading backdrops" color={c.accentInk} />}
      {!!artError && <Text style={{ color: c.textSecondary }}>{artError}</Text>}
      {title && !loadingArt && !artError && !backdrops.length && <Text style={{ color: c.textSecondary }}>No backdrops available.</Text>}
      {!!backdrops.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
        {backdrops.map((path, i) => (
          <PressableScale key={path} accessibilityRole="button" accessibilityLabel={`Backdrop ${i + 1}`}
            accessibilityState={{ selected: value.cover === path }} onPress={() => onChange({ ...value, cover: path, crop: 50 })}>
            <Image source={cdn + path} contentFit="cover" style={[styles.thumbnail, { width: 103,
              backgroundColor: c.glassFill, borderColor: value.cover === path ? c.accentFill : c.hairline }]} />
          </PressableScale>))}
      </ScrollView>}
      {!!value.cover && <View style={styles.crop}>
        <Text style={{ color: c.textSecondary, fontSize: 12 }}>Position</Text>
        <Pressable accessibilityRole="adjustable" accessibilityLabel="Cover position"
          accessibilityValue={{ min: 0, max: 100, now: range }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => updateCrop(range + (nativeEvent.actionName === 'increment' ? 10 : -10))}
          onLayout={event => setTrackWidth(event.nativeEvent.layout.width)}
          onPress={event => { if (trackWidth) updateCrop(event.nativeEvent.locationX * 100 / trackWidth); }} style={styles.track}>
          <View pointerEvents="none" style={[styles.line, { backgroundColor: c.hairline }]} />
          <View pointerEvents="none" style={[styles.line, { width: `${range}%`, backgroundColor: c.accentFill }]} />
          <View pointerEvents="none" style={[styles.thumb, { left: `${range}%`, backgroundColor: c.accentFill }]} />
        </Pressable>
      </View>}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  body: { gap: 10 }, sources: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  pill: { paddingHorizontal: 10, paddingVertical: 9, minHeight: 36, justifyContent: 'center', borderRadius: 18 },
  search: { height: 42, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12 },
  rail: { gap: 8, paddingVertical: 2 },
  thumbnail: { width: '100%', height: 65, borderRadius: 8, borderWidth: 2 },
  crop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 8 },
  track: { flex: 1, justifyContent: 'center', height: 36 },
  line: { height: 4, position: 'absolute', width: '100%', borderRadius: 4 },
  thumb: { width: 12, height: 12, borderRadius: 6, position: 'absolute', marginLeft: -6 },
});
