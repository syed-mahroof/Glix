// The page around My Shows, My Movies and My Anime: header with the list/grid
// button, search, filters, tabs, and the list or the shelves. Each page only
// decides what goes in it.

import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { ArrowLeft, Search, SlidersHorizontal, X, type LucideIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { shelfRows, type Shelf, type ShelfRow } from '../lib/libraryShelves';
import { useAppTheme } from '../lib/theme';
import { useLayoutFor, type LayoutScope } from '../store/preferencesStore';
import { useWatchStore } from '../store/watchStore';
import ErrorState from './ErrorState';
import HaloGlow from './HaloGlow';
import IconTabs, { type IconTab } from './IconTabs';
import PressableScale from './PressableScale';
import RowSkeleton from './RowSkeleton';
import ViewToggle from './ViewToggle';

interface Props<T extends { id: number }, F extends string> {
  title: string;
  scope: LayoutScope;
  /** "show" or "movie", for the counts. */
  noun: string;
  /** Names the search field. */
  searchLabel: string;
  query: string;
  onQuery: (query: string) => void;
  tabs: IconTab<F>[];
  tab: F;
  onTab: (tab: F) => void;
  onFilters: () => void;
  filtersOn: boolean;
  items: T[];
  shelves: Shelf<T>[];
  /** Nothing saved from an earlier load: say so while loading or after an error, not "no shows". */
  blank: boolean;
  renderRow: (item: T) => React.ReactElement;
  renderCard: (item: T) => React.ReactElement;
  empty: { Icon: LucideIcon | React.ComponentType<{ color: string; size: number; strokeWidth: number }>; title: string; text: string };
  refreshing: boolean;
  onRefresh: () => void;
  /** Between the header and the search (My Anime's Shows | Movies). */
  above?: React.ReactNode;
  /** Sheets and dialogs, drawn over the list. */
  children?: React.ReactNode;
}

type Line<T> = ShelfRow<T> | { kind: 'item'; key: string; item: T };

export default function LibraryFrame<T extends { id: number }, F extends string>({
  title, scope, noun, searchLabel, query, onQuery, tabs, tab, onTab, onFilters, filtersOn,
  items, shelves, blank, renderRow, renderCard, empty, refreshing, onRefresh, above, children,
}: Props<T, F>) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme: { colors: c } } = useAppTheme();
  const grid = useLayoutFor(scope) === 'grid';
  const error = useWatchStore((s) => s.error);
  const glass = { backgroundColor: c.glassFill, borderColor: c.hairline };

  const data = useMemo<Line<T>[]>(
    () => (grid ? shelfRows(shelves) : items.map((item) => ({ kind: 'item', key: String(item.id), item }))),
    [grid, shelves, items],
  );

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow variant="subtle" />
      <View style={styles.header}>
        <PressableScale style={[styles.back, glass]} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
          <ArrowLeft color={c.textPrimary} size={22} />
        </PressableScale>
        <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
        <ViewToggle scope={scope} />
      </View>

      {above}

      <View style={styles.searchRow}>
        <View style={[styles.search, glass]}>
          <Search color={c.textSecondary} size={17} />
          <TextInput
            style={[styles.input, { color: c.textPrimary }]}
            placeholder={searchLabel}
            accessibilityLabel={searchLabel}
            placeholderTextColor={c.textSecondary}
            value={query}
            onChangeText={onQuery}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query.length > 0 && (
            <PressableScale onPress={() => onQuery('')} hitSlop={14} accessibilityRole="button" accessibilityLabel="Clear search">
              <X color={c.textSecondary} size={16} />
            </PressableScale>
          )}
        </View>
        <PressableScale style={[styles.filters, glass]} onPress={onFilters} accessibilityRole="button" accessibilityLabel="Filters" accessibilityState={{ selected: filtersOn }}>
          <SlidersHorizontal color={c.accentInk} size={18} />
          {filtersOn && <View style={[styles.dot, { backgroundColor: c.accentFill, borderColor: c.bg }]} />}
        </PressableScale>
      </View>

      <View style={styles.tabs}>
        <IconTabs items={tabs} value={tab} onChange={onTab} />
      </View>

      {blank && refreshing ? (
        <RowSkeleton />
      ) : blank && error ? (
        <ErrorState message={error} onRetry={onRefresh} />
      ) : data.length === 0 ? (
        <View style={styles.empty}>
          <empty.Icon color={c.textTertiary} size={48} strokeWidth={1.25} />
          <Text style={[styles.emptyTitle, { color: c.textSecondary }]}>{empty.title}</Text>
          <Text style={[styles.emptyText, { color: c.textSecondary }]}>{empty.text}</Text>
        </View>
      ) : (
        <View style={styles.list}>
          <FlashList
            // FlashList keeps the first visible row in place when its data
            // changes, so "Last watched" opened wherever that row landed. A new
            // tab (or a search) is a new list, from the top, following no row.
            key={`${noun}-${tab}-${query.trim() ? 'search' : 'all'}`}
            maintainVisibleContentPosition={{ disabled: true }}
            data={data}
            keyExtractor={(line) => line.key}
            getItemType={(line) => line.kind}
            renderItem={({ item: line }) => {
              if (line.kind === 'item') return <View style={styles.row}>{renderRow(line.item)}</View>;
              if (line.kind === 'head') {
                return (
                  <View style={styles.head}>
                    <Text accessibilityRole="header" style={[styles.headTitle, { color: c.textPrimary }]}>{line.title}</Text>
                    <Text style={[styles.headCount, { color: c.textSecondary }]}>{line.count} {noun}{line.count === 1 ? '' : 's'}</Text>
                  </View>
                );
              }
              return (
                <View style={styles.shelf}>
                  {[0, 1, 2].map((i) => {
                    const item = line.items[i];
                    return item ? <React.Fragment key={item.id}>{renderCard(item)}</React.Fragment> : <View key={`gap-${i}`} style={styles.gap} />;
                  })}
                </View>
              );
            }}
            contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
            refreshing={refreshing}
            onRefresh={onRefresh}
          />
        </View>
      )}
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  searchRow: { flexDirection: 'row', gap: 9, paddingHorizontal: 16, marginBottom: 8 },
  search: { flex: 1, height: 46, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  input: { flex: 1, height: '100%', fontSize: 15 },
  filters: { width: 46, height: 46, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 9, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
  // IconTabs pads itself by 20; the page margin is 16.
  tabs: { marginHorizontal: -4, marginTop: 2 },
  list: { flex: 1 },
  row: { paddingHorizontal: 16 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 17, paddingTop: 14, paddingBottom: 6 },
  headTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  headCount: { fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  // The cards bring 5 of space on each side.
  shelf: { flexDirection: 'row', paddingHorizontal: 11 },
  gap: { flex: 1, paddingHorizontal: 5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 40, marginTop: -60 },
  emptyTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptyText: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
});
