// client-mobile/app/lists/theater.tsx
// "Theater watches" — the built-in cinema diary (backend:
// core/theater_views.py). Reached from the pinned card on My Lists and the
// "Your big screen year" card in Year in Review (?year=). Year pills, the
// year's stats (languages, genres, screens, monthly rhythm, repeats), then
// a poster diary grouped by month with undated visits last. Tap a poster
// to add or change its date/screen.

import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Ticket } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ArtworkWash from '../../components/ArtworkWash';
import ErrorState from '../../components/ErrorState';
import GlassSurface from '../../components/GlassSurface';
import HaloGlow from '../../components/HaloGlow';
import { languageDisplayName } from '../../components/LanguageFilterModal';
import PressableScale from '../../components/PressableScale';
import TheaterVisitSheet from '../../components/TheaterVisitSheet';
import { MONTH_INITIALS, type TheaterRow, type TheaterVisit, buildTheaterRows, shortVisitDate } from '../../lib/theater';
import { useAppTheme } from '../../lib/theme';
import { type TheaterYear, useListsStore } from '../../store/listsStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w342';
const COLUMNS = 3;

type YearKey = number | 'all';

function Pill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.pill, { backgroundColor: selected ? c.accentFill : c.glassFill, borderColor: selected ? c.accentFill : c.hairline }]}
    >
      <Text style={[styles.pillText, { color: selected ? c.onAccent : c.textSecondary }]}>{label}</Text>
    </PressableScale>
  );
}

function Stats({ data }: { data: TheaterYear }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const s = data.stats;
  const hours = Math.round(s.minutes / 60);
  const maxLanguage = s.by_language[0]?.count ?? 1;
  const maxMonth = Math.max(1, ...s.by_month);
  const busiest = s.by_month.some((n) => n > 0) ? s.by_month.indexOf(maxMonth) : -1;
  const facts = [
    s.first_day ? `${s.first_day} on release day` : null,
    s.favorite_weekday ? `Mostly on ${s.favorite_weekday}s` : null,
  ].filter(Boolean);

  return (
    <View style={styles.statsWrap}>
      <GlassSurface radius={20} style={styles.hero}>
        <Text style={[styles.heroNumber, { color: c.accentInk }]}>{s.films}</Text>
        <Text style={[styles.heroLabel, { color: c.textPrimary }]}>
          {s.films === 1 ? 'film' : 'films'} on the big screen{data.year === 'all' ? '' : ` in ${data.year}`}
        </Text>
        <Text style={[styles.heroSub, { color: c.textSecondary }]}>
          {s.visits} {s.visits === 1 ? 'visit' : 'visits'} · {hours}h in the dark{facts.length ? ` · ${facts.join(' · ')}` : ''}
        </Text>
      </GlassSurface>

      {s.by_language.length > 0 && (
        <GlassSurface radius={18} style={styles.card}>
          <Text style={[styles.cardTitle, { color: c.textPrimary }]}>Languages</Text>
          {s.by_language.slice(0, 5).map((row, i) => (
            <View key={row.language} style={styles.barRow} accessible accessibilityLabel={`${languageDisplayName(row.language)}: ${row.count}`}>
              <Text style={[styles.barLabel, { color: c.textSecondary }]} numberOfLines={1}>{languageDisplayName(row.language)}</Text>
              <View style={[styles.barTrack, { backgroundColor: c.trackRing }]}>
                <View style={[styles.barFill, { width: `${(row.count / maxLanguage) * 100}%`, backgroundColor: c.accentFill, opacity: 1 - i * 0.15 }]} />
              </View>
              <Text style={[styles.barCount, { color: c.textPrimary }]}>{row.count}</Text>
            </View>
          ))}
        </GlassSurface>
      )}

      {s.by_genre.length > 0 && (
        <GlassSurface radius={18} style={styles.card}>
          <Text style={[styles.cardTitle, { color: c.textPrimary }]}>Genres</Text>
          <View style={styles.tagRow}>
            {s.by_genre.map((g, i) => (
              <View key={g.genre} style={[styles.tag, { backgroundColor: i === 0 ? c.accentFill : c.glassFill, borderColor: c.hairline }]}>
                <Text style={[styles.tagText, { color: i === 0 ? c.onAccent : c.textSecondary }]}>{g.genre} {g.count}</Text>
              </View>
            ))}
          </View>
        </GlassSurface>
      )}

      {s.by_format.length > 0 && (
        <GlassSurface radius={18} style={styles.card}>
          <Text style={[styles.cardTitle, { color: c.textPrimary }]}>Screens</Text>
          <View style={styles.tagRow}>
            {s.by_format.map((f) => (
              <View key={f.format} style={[styles.tag, { backgroundColor: c.accentDim, borderColor: c.hairline }]}>
                <Text style={[styles.tagText, { color: c.accentInk }]}>{f.format} ×{f.count}</Text>
              </View>
            ))}
          </View>
        </GlassSurface>
      )}

      {busiest >= 0 && (
        <GlassSurface radius={18} style={styles.card}>
          <Text style={[styles.cardTitle, { color: c.textPrimary }]}>Your theater rhythm</Text>
          <View style={styles.monthBars}>
            {s.by_month.map((n, i) => (
              <View key={i} style={styles.monthCol} accessible accessibilityLabel={`${MONTH_INITIALS[i]}: ${n}`}>
                <View style={styles.monthBarArea}>
                  <View style={[styles.monthBar, { height: `${Math.max(4, (n / maxMonth) * 100)}%`, backgroundColor: i === busiest ? c.accentFill : c.trackRing }]} />
                </View>
                <Text style={[styles.monthInitial, { color: i === busiest ? c.accentInk : c.textTertiary }]}>{MONTH_INITIALS[i]}</Text>
              </View>
            ))}
          </View>
        </GlassSurface>
      )}

      {s.repeats.length > 0 && (
        <GlassSurface radius={18} style={styles.card}>
          <Text style={[styles.cardTitle, { color: c.textPrimary }]}>Worth the ticket again</Text>
          {s.repeats.map((r) => (
            <Text key={r.tmdb_id} style={[styles.repeat, { color: c.textSecondary }]} numberOfLines={1}>
              <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{r.title}</Text> · seen {r.count}×
            </Text>
          ))}
        </GlassSurface>
      )}

      {s.undated > 0 && (
        <Text style={[styles.nudge, { color: c.textTertiary }]}>
          {s.undated} {s.undated === 1 ? 'visit has' : 'visits have'} no date yet, so {s.undated === 1 ? "it isn't" : "they aren't"} in the rhythm chart. Tap a poster to add one.
        </Text>
      )}
    </View>
  );
}

const PosterCell = React.memo(function PosterCell({ visit, onPress }: { visit: TheaterVisit; onPress: (v: TheaterVisit) => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  return (
    <PressableScale
      style={styles.cell}
      onPress={() => onPress(visit)}
      accessibilityLabel={`${visit.title}, ${visit.watched_on ? shortVisitDate(visit.watched_on) : 'no date'}${visit.format ? `, ${visit.format}` : ''}. Edit visit`}
    >
      <View style={[styles.poster, { backgroundColor: c.bgElevated }]}>
        {visit.poster_path && (
          <Image
            source={{ uri: `${POSTER_BASE_URL}${visit.poster_path}` }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            recyclingKey={`theater-${visit.id}`}
            cachePolicy="memory-disk"
          />
        )}
        {!!visit.format && (
          <View style={[styles.formatBadge, { backgroundColor: c.accentFill }]}>
            <Text style={[styles.formatText, { color: c.onAccent }]}>{visit.format}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.caption, { color: visit.watched_on ? c.textSecondary : c.accentInk }]} numberOfLines={1}>
        {visit.watched_on ? shortVisitDate(visit.watched_on) : '+ Add date'}
      </Text>
    </PressableScale>
  );
});

export default function TheaterScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const params = useLocalSearchParams<{ year?: string }>();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<YearKey>(() =>
    params.year === 'all' ? 'all' : Number(params.year) || currentYear
  );
  const [editing, setEditing] = useState<TheaterVisit | null>(null);

  const data = useListsStore((s) => s.theaterByYear[String(year)]);
  const isLoading = useListsStore((s) => s.isLoadingTheater);
  const error = useListsStore((s) => s.error);
  const fetchTheater = useListsStore((s) => s.fetchTheater);

  useEffect(() => {
    fetchTheater(year);
  }, [year, fetchTheater]);

  const rows = useMemo(() => buildTheaterRows(data?.visits ?? [], COLUMNS), [data]);
  const washPoster = data?.visits?.find((v) => v.poster_path)?.poster_path;
  const years = data?.available_years ?? [currentYear];

  const renderItem = useCallback(({ item }: { item: TheaterRow }) => {
    if (item.type === 'header') {
      return (
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>{item.label}</Text>
          <Text style={[styles.sectionCount, { color: c.textTertiary }]}>{item.count}</Text>
        </View>
      );
    }
    return (
      <View style={styles.posterRow}>
        {item.visits.map((v) => <PosterCell key={v.id} visit={v} onPress={setEditing} />)}
        {Array.from({ length: COLUMNS - item.visits.length }, (_, i) => <View key={`pad-${i}`} style={styles.cell} />)}
      </View>
    );
  }, [c]);

  const header = (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        {years.map((y) => <Pill key={y} label={String(y)} selected={year === y} onPress={() => setYear(y)} />)}
        <Pill label="All time" selected={year === 'all'} onPress={() => setYear('all')} />
      </ScrollView>
      {!!data?.stats?.visits && <Stats data={data} />}
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      {/* Ambient wash from the latest visit's poster (visits are newest
          first); the brand glow before anything is logged. */}
      {washPoster ? <ArtworkWash path={washPoster} artHeight={0} washHeight={520} /> : <HaloGlow variant="subtle" />}
      <View style={styles.header}>
        <PressableScale onPress={() => router.back()} hitSlop={8} style={[styles.backBtn, { backgroundColor: c.glassFill }]} accessibilityLabel="Back">
          <ArrowLeft color={c.textPrimary} size={20} />
        </PressableScale>
        <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Theater watches</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* No data for this year yet: it is loading (one shared flag can't say
          which year, so don't trust it) unless the load failed. */}
      {!data && error && !isLoading ? (
        <ErrorState message={error} onRetry={() => fetchTheater(year)} />
      ) : !data ? (
        <ActivityIndicator color={c.accentInk} style={{ marginTop: 40 }} />
      ) : (
        <FlashList
          key={String(year)}
          maintainVisibleContentPosition={{ disabled: true }}
          data={rows}
          keyExtractor={(row) => row.key}
          getItemType={(row) => row.type}
          renderItem={renderItem}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ticket color={c.accentInk} size={40} strokeWidth={1.5} />
              <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>
                {year === 'all' ? 'Your big screen diary starts here' : `No theater visits in ${year} yet`}
              </Text>
              <Text style={[styles.emptyBody, { color: c.textSecondary }]}>
                Open a movie, tap Add to list, then Log under Theater watches. Already tracking in a list? Open it, long-press a poster and copy it here.
              </Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={false} onRefresh={() => fetchTheater(year)} tintColor={c.accentInk} />}
          showsVerticalScrollIndicator={false}
        />
      )}

      <TheaterVisitSheet visit={editing} onClose={() => setEditing(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '700' },
  pills: { paddingHorizontal: 6, gap: 8, paddingBottom: 16 },
  pill: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
  pillText: { fontSize: 14, fontWeight: '700' },
  statsWrap: { gap: 12, paddingHorizontal: 6, marginBottom: 8 },
  hero: { padding: 20 },
  heroNumber: { fontSize: 56, fontWeight: '800', letterSpacing: -2 },
  heroLabel: { fontSize: 17, fontWeight: '700', marginTop: -4 },
  heroSub: { fontSize: 13, marginTop: 6, lineHeight: 18 },
  card: { padding: 16, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barLabel: { width: 84, fontSize: 13, fontWeight: '600' },
  barTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  barCount: { width: 24, textAlign: 'right', fontSize: 13, fontWeight: '700' },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  tagText: { fontSize: 13, fontWeight: '600' },
  monthBars: { flexDirection: 'row', gap: 4, height: 84 },
  monthCol: { flex: 1, alignItems: 'center', gap: 4 },
  monthBarArea: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  monthBar: { width: '100%', borderRadius: 3 },
  monthInitial: { fontSize: 11, fontWeight: '600' },
  repeat: { fontSize: 14 },
  nudge: { fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  listContent: { paddingHorizontal: 14, paddingBottom: 120 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 18, paddingBottom: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  sectionCount: { fontSize: 13, fontWeight: '600' },
  posterRow: { flexDirection: 'row' },
  cell: { flex: 1, padding: 6 },
  poster: { width: '100%', aspectRatio: 2 / 3, borderRadius: 10, overflow: 'hidden' },
  formatBadge: { position: 'absolute', left: 6, top: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  formatText: { fontSize: 10, fontWeight: '800' },
  caption: { fontSize: 12, fontWeight: '600', marginTop: 6 },
  empty: { alignItems: 'center', paddingTop: 40, paddingHorizontal: 30, gap: 10 },
  emptyTitle: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  emptyBody: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
