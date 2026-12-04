// client-mobile/components/BigScreenYearCard.tsx
// "Your big screen year" teaser in Year in Review: posters + headline
// numbers from the Theater watches log, tapping through to
// app/lists/theater.tsx for that year. Renders nothing for a year with no
// theater visits, so Year in Review is unchanged for people who don't use it.

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ChevronRight, Ticket } from 'lucide-react-native';
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import PressableScale from './PressableScale';
import { languageDisplayName } from './LanguageFilterModal';
import { useAppTheme } from '../lib/theme';
import { useListsStore } from '../store/listsStore';

const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w185';

export default function BigScreenYearCard({ year }: { year: number }) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const data = useListsStore((s) => s.theaterByYear[String(year)]);
  const fetchTheater = useListsStore((s) => s.fetchTheater);

  useEffect(() => {
    fetchTheater(year);
  }, [year, fetchTheater]);

  const posters = useMemo(() => {
    const seen = new Set<string>();
    for (const v of data?.visits ?? []) {
      if (v.poster_path) seen.add(v.poster_path);
      if (seen.size === 6) break;
    }
    return [...seen];
  }, [data]);

  if (!data?.stats?.visits) return null;
  const s = data.stats;
  const facts = [
    s.by_language[0] ? `mostly ${languageDisplayName(s.by_language[0].language)}` : null,
    s.by_genre[0] ? `${s.by_genre[0].genre} first` : null,
    s.by_format[0] ? `${s.by_format[0].format} favourite` : null,
  ].filter(Boolean);

  return (
    <PressableScale
      onPress={() => router.push(`/lists/theater?year=${year}` as any)}
      accessibilityLabel={`Your big screen year: ${s.films} films. Open theater watches`}
      style={[styles.card, { backgroundColor: c.glassFill, borderColor: c.accentInk }]}
    >
      <View style={styles.titleRow}>
        <Ticket color={c.accentInk} size={18} />
        <Text style={[styles.title, { color: c.textPrimary }]}>Your big screen year</Text>
        <ChevronRight color={c.textTertiary} size={18} />
      </View>
      <View style={styles.posters}>
        {posters.map((path) => (
          <Image key={path} source={{ uri: `${TMDB_IMAGE}${path}` }} style={[styles.poster, { backgroundColor: c.bgElevated }]} contentFit="cover" cachePolicy="memory-disk" />
        ))}
      </View>
      <Text style={[styles.headline, { color: c.textPrimary }]}>
        {s.films} {s.films === 1 ? 'film' : 'films'} in theaters · {Math.round(s.minutes / 60)}h
      </Text>
      {facts.length > 0 && <Text style={[styles.facts, { color: c.textSecondary }]}>{facts.join(' · ')}</Text>}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '700' },
  posters: { flexDirection: 'row', gap: 6 },
  poster: { flex: 1, maxWidth: 56, aspectRatio: 2 / 3, borderRadius: 6 },
  headline: { fontSize: 15, fontWeight: '700' },
  facts: { fontSize: 13 },
});
