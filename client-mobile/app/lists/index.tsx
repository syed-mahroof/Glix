// client-mobile/app/lists/index.tsx
// "My Lists" hub — user-created lists (e.g. "Movies2026"). Reached from
// three places (Phase 74): the Movies Hub header, the Shows Hub header,
// and a row on the Profile Hub. Lists are mixed-media (a single list can
// hold both shows and movies — see CustomListItem.media_type), so instead
// of splitting into two screens this hub gets an All/Shows/Movies filter.

import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, ListChecks, Lock, Plus, Ticket } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import ErrorState from '../../components/ErrorState';
import GlassSurface from '../../components/GlassSurface';
import PressableScale from '../../components/PressableScale';
import { SegmentedControl } from '../../components/SegmentedControl';
import Snackbar from '../../components/Snackbar';
import { isReduceMotionEnabled } from '../../lib/motion';
import { useAppTheme } from '../../lib/theme';
import { type CustomListSummary, useListsStore } from '../../store/listsStore';
import HaloGlow from '../../components/HaloGlow';

type MediaFilter = 'all' | 'tv' | 'movie';

const MEDIA_FILTERS: { value: MediaFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'tv', label: 'Shows' },
  { value: 'movie', label: 'Movies' },
];

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w200';

/** Rest / pressed pose for each fanned poster: [translateX, rotate deg]. */
const FAN = [
  { rest: [0, 0], open: [0, 0] },
  { rest: [-12, -8], open: [-18, -13] },
  { rest: [12, 8], open: [18, 13] },
] as const;

/** Press state that fans a list's cover posters open, like a folder being
 *  thumbed. Spread `pressProps` on the card's PressableScale. */
function useFan() {
  const fan = useSharedValue(0);
  const to = (v: number) => { fan.value = isReduceMotionEnabled() ? 0 : withSpring(v, { damping: 14, stiffness: 260 }); };
  return { fan, pressProps: { onPressIn: () => to(1), onPressOut: () => to(0) } };
}

function FanPoster({ path, slot, fan, bg }: { path: string; slot: number; fan: SharedValue<number>; bg: string }) {
  const { rest, open } = FAN[slot];
  const style = useAnimatedStyle(() => {
    const x = rest[0] + (open[0] - rest[0]) * fan.value;
    const r = rest[1] + (open[1] - rest[1]) * fan.value;
    const front = slot === 0;
    return { transform: [{ translateX: x }, { translateY: front ? -4 * fan.value : 2 }, { rotate: `${r}deg` }, { scale: front ? 1 + 0.04 * fan.value : 0.94 }] };
  });
  return (
    <Animated.View style={[styles.fanPoster, { backgroundColor: bg }, style]}>
      <Image source={{ uri: `${POSTER_BASE_URL}${path}` }} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Animated.View>
  );
}

function CoverCollage({ posters, fan }: { posters: string[]; fan: SharedValue<number> }) {
  const { theme } = useAppTheme();
  const c = theme.colors;

  if (posters.length === 0) {
    return (
      <View style={[styles.collageEmpty, { backgroundColor: c.glassFill }]}>
        <ListChecks color={c.textTertiary} size={28} strokeWidth={1.5} />
      </View>
    );
  }

  // Whole posters fanned like a folder's contents (back cards first so the
  // first poster sits on top), opening wider while the card is pressed.
  const shown = posters.slice(0, 3);
  return (
    <View style={styles.collage}>
      {shown.map((path, slot) => ({ path, slot })).reverse().map(({ path, slot }) => (
        <FanPoster key={`${path}-${slot}`} path={path} slot={slot} fan={fan} bg={c.bgElevated} />
      ))}
    </View>
  );
}

function ListCard({ item }: { item: CustomListSummary }) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { fan, pressProps } = useFan();

  return (
    <PressableScale onPress={() => router.push(`/lists/${item.id}` as any)} {...pressProps}>
      <GlassSurface radius={16} style={styles.card}>
        <CoverCollage posters={item.cover_posters} fan={fan} />
        <View style={styles.cardInfo}>
          <View style={styles.cardTitleRow}>
            <Text style={[styles.cardTitle, { color: c.textPrimary }]} numberOfLines={1}>
              {item.name}
            </Text>
            {item.is_private && <Lock color={c.textTertiary} size={13} />}
          </View>
          <Text style={[styles.cardCount, { color: c.textSecondary }]}>
            {item.item_count} {item.item_count === 1 ? 'item' : 'items'}
          </Text>
        </View>
      </GlassSurface>
    </PressableScale>
  );
}

/** Built-in, always-first "Theater watches" card (see app/lists/theater.tsx).
 *  Paints from the persisted current-year snapshot, then revalidates. */
function TheaterCard() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const year = new Date().getFullYear();
  const data = useListsStore((s) => s.theaterByYear[String(year)]);
  const fetchTheater = useListsStore((s) => s.fetchTheater);
  const { fan, pressProps } = useFan();

  useEffect(() => {
    fetchTheater(year);
  }, [year, fetchTheater]);

  const posters = useMemo(() => {
    const seen = new Set<string>();
    for (const v of data?.visits ?? []) {
      if (v.poster_path) seen.add(v.poster_path);
      if (seen.size === 4) break;
    }
    return [...seen];
  }, [data]);
  const films = data?.stats?.films ?? 0;
  const subtitle = films
    ? `${year} · ${films} ${films === 1 ? 'film' : 'films'} · ${Math.round((data?.stats?.minutes ?? 0) / 60)}h`
    : 'Log the films you see in cinemas';

  return (
    <PressableScale
      onPress={() => router.push('/lists/theater' as any)}
      {...pressProps}
      accessibilityLabel={`Theater watches, ${subtitle}`}
      style={styles.theaterWrap}
    >
      <GlassSurface radius={16} style={[styles.card, { borderColor: c.accentInk, borderWidth: 1 }]}>
        {posters.length ? (
          <CoverCollage posters={posters} fan={fan} />
        ) : (
          <View style={[styles.collageEmpty, { backgroundColor: c.accentDim }]}>
            <Ticket color={c.accentInk} size={28} strokeWidth={1.75} />
          </View>
        )}
        <View style={styles.cardInfo}>
          <View style={styles.cardTitleRow}>
            <Ticket color={c.accentInk} size={15} />
            <Text style={[styles.cardTitle, { color: c.textPrimary }]} numberOfLines={1}>Theater watches</Text>
          </View>
          <Text style={[styles.cardCount, { color: c.textSecondary }]}>{subtitle}</Text>
        </View>
        <ChevronRight color={c.textTertiary} size={18} />
      </GlassSurface>
    </PressableScale>
  );
}

export default function ListsHubScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  // Arriving from the Shows Hub / Movies Hub's own list button seeds the
  // filter from ?media=tv|movie so "my shows' lists" opens already scoped
  // to shows, instead of always defaulting to All regardless of where the
  // user tapped in from (Phase 75.4). Any other/missing value falls back
  // to 'all' — the Profile Hub's "My Lists" row links here with no param.
  const { media } = useLocalSearchParams<{ media?: string }>();
  const initialMediaFilter: MediaFilter = media === 'tv' || media === 'movie' ? media : 'all';

  const lists = useListsStore((s) => s.lists);
  const listsFetchedAt = useListsStore((s) => s.listsFetchedAt);
  const isLoadingLists = useListsStore((s) => s.isLoadingLists);
  const error = useListsStore((s) => s.error);
  const fetchLists = useListsStore((s) => s.fetchLists);
  const createList = useListsStore((s) => s.createList);

  // C13 stale-while-revalidate: `lists` can now paint immediately from a
  // persisted snapshot on a cold start (store/listsStore.ts) while
  // fetchLists()'s always-fires-on-mount call below revalidates it in the
  // background — flag it rather than silently presenting a stale hub.
  const isRevalidatingStaleSnapshot =
    isLoadingLists &&
    lists.length > 0 &&
    listsFetchedAt !== null &&
    Date.now() - listsFetchedAt > 30 * 60 * 1000;

  const [newListName, setNewListName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>(initialMediaFilter);

  useEffect(() => {
    fetchLists();
  }, [fetchLists]);

  const filteredLists = useMemo(() => {
    if (mediaFilter === 'all') return lists;
    return lists.filter((l) => (mediaFilter === 'tv' ? l.tv_count > 0 : l.movie_count > 0));
  }, [lists, mediaFilter]);

  const handleCreate = useCallback(async () => {
    const name = newListName.trim();
    if (!name) return;
    setIsCreating(true);
    const created = await createList(name);
    setIsCreating(false);
    if (created) setNewListName('');
    else setCreateError(`Couldn't create the list. ${useListsStore.getState().error ?? ''}`.trim());
  }, [newListName, createList]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow variant="subtle" />
      <View style={styles.header}>
        <PressableScale accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={8} style={[styles.backBtn, { backgroundColor: c.glassFill }]}>
          <ArrowLeft color={c.textPrimary} size={20} />
        </PressableScale>
        <Text style={[styles.headerTitle, { color: c.textPrimary }]}>My Lists</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={[styles.createRow, { borderColor: c.hairline }]}>
        <TextInput
          style={[styles.createInput, { color: c.textPrimary }]}
          placeholder="New list name…"
          placeholderTextColor={c.textTertiary}
          value={newListName}
          onChangeText={setNewListName}
          maxLength={100}
          returnKeyType="done"
          onSubmitEditing={handleCreate}
        />
        <PressableScale
          accessibilityLabel="Create list"
          style={[styles.createBtn, { backgroundColor: c.accentFill }, !newListName.trim() && styles.createBtnDisabled]}
          onPress={handleCreate}
          disabled={!newListName.trim() || isCreating}
        >
          {isCreating ? <ActivityIndicator color={c.onAccent} size="small" /> : <Plus color={c.onAccent} size={18} strokeWidth={2.5} />}
        </PressableScale>
      </View>

      {lists.length > 0 && (
        <View style={styles.filterRow}>
          <SegmentedControl segments={MEDIA_FILTERS} selectedValue={mediaFilter} onValueChange={setMediaFilter} />
        </View>
      )}

      {mediaFilter !== 'tv' && <TheaterCard />}

      {isRevalidatingStaleSnapshot && (
        <View style={styles.updatingBadge}>
          <ActivityIndicator size="small" color={c.textTertiary} />
          <Text style={[styles.updatingText, { color: c.textTertiary }]}>Updating…</Text>
        </View>
      )}

      {isLoadingLists && lists.length === 0 ? (
        <ActivityIndicator color={c.accentInk} style={{ marginTop: 40 }} />
      ) : error && lists.length === 0 ? (
        <ErrorState message={error} onRetry={fetchLists} />
      ) : lists.length === 0 ? (
        <View style={styles.emptyState}>
          <ListChecks color={c.textTertiary} size={48} strokeWidth={1.5} />
          <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>No lists yet</Text>
          <Text style={[styles.emptySubtitle, { color: c.textTertiary }]}>
            Create a list above, or tap "Add to List" from any show or movie to start one.
          </Text>
        </View>
      ) : filteredLists.length === 0 ? (
        <View style={styles.emptyState}>
          <ListChecks color={c.textTertiary} size={48} strokeWidth={1.5} />
          <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>
            No {mediaFilter === 'tv' ? 'show' : 'movie'} lists yet
          </Text>
          <Text style={[styles.emptySubtitle, { color: c.textTertiary }]}>
            Lists with a {mediaFilter === 'tv' ? 'show' : 'movie'} in them will show up here.
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredLists}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <ListCard item={item} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
      <Snackbar visible={createError !== null} message={createError ?? ''} onDismiss={() => setCreateError(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  filterRow: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  updatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: 12,
  },
  updatingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    marginHorizontal: 20,
    marginBottom: 16,
  },
  createInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  createBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnDisabled: {
    opacity: 0.4,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 120,
    gap: 12,
  },
  theaterWrap: {
    marginHorizontal: 20,
    marginBottom: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 14,
  },
  collage: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fanPoster: {
    position: 'absolute',
    width: 40,
    height: 60,
    borderRadius: 6,
    overflow: 'hidden',
  },
  collageEmpty: {
    width: 64,
    height: 64,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
    gap: 4,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },
  cardCount: {
    fontSize: 13,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 60,
    paddingHorizontal: 40,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
