// client-mobile/app/lists/[id].tsx
// Single custom list's contents — tap an item to open its full detail
// screen (movie or show, per media_type), or remove it from the list.

import { useCovers, coverKey } from '../../store/libraryPosters';
import { useWatchStore } from '../../store/watchStore';
import { flyPoster } from '../../lib/posterFlight';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle, Copy, Film, Trash2, Tv2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import ArtworkWash from '../../components/ArtworkWash';
import CopyToListSheet from '../../components/CopyToListSheet';
import PressableScale from '../../components/PressableScale';
import Snackbar from '../../components/Snackbar';
import { useAppTheme } from '../../lib/theme';
import { type CustomListItem, useListsStore } from '../../store/listsStore';
import HaloGlow from '../../components/HaloGlow';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w342';
const NUM_COLUMNS = 3;

export default function ListDetailScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { id } = useLocalSearchParams<{ id: string }>();
  const listId = Number(id);

  // Only this list's detail: the store keeps the last opened list until this
  // one loads, and showing (or removing from) that list here would be wrong.
  const activeListDetail = useListsStore((s) => (s.activeListDetail?.id === listId ? s.activeListDetail : null));
  const isLoadingListDetail = useListsStore((s) => s.isLoadingListDetail);
  const fetchListDetail = useListsStore((s) => s.fetchListDetail);
  const deleteList = useListsStore((s) => s.deleteList);
  const toggleListItem = useListsStore((s) => s.toggleListItem);
  const insets = useSafeAreaInsets();

  // Select mode (copy to other lists / Theater watches): entered by
  // long-pressing a poster or the header Copy button (visible alternative).
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const account = useWatchStore(s => s.profile?.id);
  const covers = useCovers(s => s.covers);
  const items = React.useMemo(() => (activeListDetail?.items ?? []).map(item => {
    const path = account && covers[coverKey(account, item.media_type === 'movie' ? 'movie' : 'show', item.tmdb_id)];
    return path ? { ...item, poster_path: path } : item;
  }), [account, covers, activeListDetail]);
  const washPoster = items.find((i) => i.poster_path)?.poster_path;

  useEffect(() => {
    if (listId) fetchListDetail(listId);
    setSelected(null);
  }, [listId, fetchListDetail]);

  const toggleSelected = useCallback((item: CustomListItem) => {
    void Haptics.selectionAsync().catch(() => {});
    setSelected((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }, []);

  const startSelecting = useCallback((item?: CustomListItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSelected(new Set(item ? [item.id] : []));
  }, []);

  const selectedItems = selected ? items.filter((i) => selected.has(i.id)) : [];
  const allSelected = selected !== null && items.length > 0 && selected.size === items.length;

  const handleOpenItem = useCallback(
    (item: CustomListItem) => {
      router.push(item.media_type === 'movie' ? (`/movie/${item.tmdb_id}` as any) : (`/show/${item.tmdb_id}` as any));
    },
    [router]
  );

  const handleRemoveItem = useCallback(
    (item: CustomListItem) => {
      toggleListItem(listId, item.media_type, item.tmdb_id, true).then(() => fetchListDetail(listId));
    },
    [listId, toggleListItem, fetchListDetail]
  );

  const handleDeleteList = useCallback(() => {
    Alert.alert(
      'Delete List',
      `Delete "${activeListDetail?.name}"? This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const ok = await deleteList(listId);
            if (ok) router.back();
          },
        },
      ]
    );
  }, [activeListDetail, listId, deleteList, router]);

  const renderItem = ({ item }: { item: CustomListItem }) => {
    const isSelected = selected?.has(item.id) ?? false;
    return (
    <View style={styles.itemWrap}>
      <PressableScale
        accessibilityLabel={item.title}
        onPress={(event) => {
          if (selected) return toggleSelected(item);
          flyPoster(event, item.poster_path, item.media_type === 'movie');
          handleOpenItem(item);
        }}
        onLongPress={() => (selected ? toggleSelected(item) : startSelecting(item))}
        delayLongPress={300}
        accessibilityState={selected ? { selected: isSelected } : undefined}
        accessibilityHint={selected ? undefined : 'Long-press to select and copy'}
      >
        <View style={[styles.poster, { backgroundColor: c.bgElevated }, isSelected && { borderWidth: 2, borderColor: c.accentFill }]}>
          {item.poster_path ? (
            <Image
              source={{ uri: `${POSTER_BASE_URL}${item.poster_path}` }}
              style={styles.posterImg}
              contentFit="cover"
              recyclingKey={`${item.media_type}-${item.tmdb_id}`}
              cachePolicy="memory-disk"
            />
          ) : (
            <View style={styles.posterFallback}>
              {item.media_type === 'movie' ? (
                <Film color={c.textTertiary} size={28} />
              ) : (
                <Tv2 color={c.textTertiary} size={28} />
              )}
            </View>
          )}
          {selected && (
            <View style={[styles.selectDim, isSelected && { backgroundColor: 'rgba(0,0,0,0.25)' }]}>
              {isSelected && <CheckCircle color={c.onAccent} fill={c.accentFill} size={26} />}
            </View>
          )}
        </View>
      </PressableScale>
      {!selected && (
        <PressableScale
          style={[styles.removeBtn, { backgroundColor: c.bgElevated, borderColor: c.hairline }]}
          onPress={() => handleRemoveItem(item)}
          hitSlop={10}
          accessibilityLabel="Remove from list"
        >
          <X color={c.textSecondary} size={13} strokeWidth={2.5} />
        </PressableScale>
      )}
      <Text style={[styles.itemTitle, { color: c.textPrimary }]} numberOfLines={2}>
        {item.title}
      </Text>
    </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      {/* Ambient wash from the list's first poster; the brand glow when the
          list has no artwork yet. */}
      {washPoster ? <ArtworkWash path={washPoster} artHeight={0} washHeight={440} /> : <HaloGlow variant="subtle" />}
      {selected ? (
        <View style={styles.header}>
          <PressableScale onPress={() => setSelected(null)} hitSlop={8} style={[styles.iconBtn, { backgroundColor: c.glassFill }]} accessibilityLabel="Cancel selection">
            <X color={c.textPrimary} size={20} />
          </PressableScale>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]} numberOfLines={1}>
            {selected.size ? `${selected.size} selected` : 'Select items'}
          </Text>
          <PressableScale
            onPress={() => setSelected(allSelected ? new Set() : new Set(items.map((i) => i.id)))}
            hitSlop={8}
            style={styles.textBtn}
          >
            <Text style={[styles.textBtnLabel, { color: c.accentInk }]}>{allSelected ? 'None' : 'All'}</Text>
          </PressableScale>
        </View>
      ) : (
        <View style={styles.header}>
          <PressableScale accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={8} style={[styles.iconBtn, { backgroundColor: c.glassFill }]}>
            <ArrowLeft color={c.textPrimary} size={20} />
          </PressableScale>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]} numberOfLines={1}>
            {activeListDetail?.name ?? 'List'}
          </Text>
          {items.length > 0 && (
            <PressableScale onPress={() => startSelecting()} hitSlop={8} style={[styles.iconBtn, { backgroundColor: c.glassFill }]} accessibilityLabel="Select items to copy">
              <Copy color={c.textPrimary} size={18} />
            </PressableScale>
          )}
          <PressableScale accessibilityLabel="Delete list" onPress={handleDeleteList} hitSlop={8} style={[styles.iconBtn, { backgroundColor: c.glassFill }]}>
            <Trash2 color={c.negative} size={18} />
          </PressableScale>
        </View>
      )}

      {isLoadingListDetail && !activeListDetail ? (
        <ActivityIndicator color={c.accentInk} style={{ marginTop: 40 }} />
      ) : !activeListDetail || activeListDetail.items.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyTitle, { color: c.textPrimary }]}>No items yet</Text>
          <Text style={[styles.emptySubtitle, { color: c.textTertiary }]}>
            Open a movie or show and tap "Add to List" to file it here.
          </Text>
        </View>
      ) : (
        <FlashList
          maintainVisibleContentPosition={{ disabled: true }}
          data={activeListDetail.items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          numColumns={NUM_COLUMNS}
          extraData={selected}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      {selected && (
        <View style={[styles.selectBar, { bottom: 16 + insets.bottom }]}>
          <PressableScale
            onPress={() => setCopyOpen(true)}
            disabled={selected.size === 0}
            style={[styles.copyBtn, { backgroundColor: c.accentFill }, selected.size === 0 && { opacity: 0.4 }]}
          >
            <Copy color={c.onAccent} size={18} />
            <Text style={[styles.copyBtnText, { color: c.onAccent }]}>
              {selected.size ? `Copy ${selected.size} to…` : 'Select items to copy'}
            </Text>
          </PressableScale>
        </View>
      )}

      <CopyToListSheet
        visible={copyOpen}
        items={selectedItems.map((i) => ({ media_type: i.media_type, tmdb_id: i.tmdb_id }))}
        sourceListId={listId}
        onClose={() => setCopyOpen(false)}
        onDone={(message) => {
          setCopyOpen(false);
          setSelected(null);
          setToast(message);
        }}
      />
      <Snackbar visible={!!toast} message={toast ?? ''} onDismiss={() => setToast(null)} />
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
    gap: 12,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 120,
  },
  itemWrap: {
    flex: 1 / NUM_COLUMNS,
    padding: 6,
  },
  poster: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  posterImg: {
    width: '100%',
    height: '100%',
  },
  posterFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectDim: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    padding: 6,
  },
  textBtn: {
    minWidth: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBtnLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  selectBar: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 26,
  },
  copyBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 10,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
    lineHeight: 15,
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
