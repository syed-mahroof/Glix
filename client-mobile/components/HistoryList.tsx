// Watch History as a list: a heading per day, then one card per show.
import { FlashList, type FlashListProps } from '@shopify/flash-list';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { todayLocalIso } from '../lib/dateFormat';
import { buildHistoryRows, type HistoryListRow } from '../lib/historyDays';
import { useAppTheme } from '../lib/theme';
import { useNow } from '../lib/useNow';
import type { HistoryEntry } from '../store/watchStore';
import HistoryGroupCard from './HistoryGroupCard';
import HistoryRow from './HistoryRow';

function DayHeading({ title, count }: { title: string; count: number | null }) {
  const { theme: { colors: c } } = useAppTheme();
  const episodes = count === null ? '' : `${count} ${count === 1 ? 'episode' : 'episodes'}`;
  return (
    <View style={styles.day} accessible accessibilityRole="header" accessibilityLabel={[title, episodes].filter(Boolean).join(', ')}>
      <Text style={[styles.dayTitle, { color: c.textPrimary }]}>{title}</Text>
      <Text style={[styles.dayCount, { color: c.textTertiary }]}>{episodes}</Text>
    </View>
  );
}

const keyOf = (row: HistoryListRow) => row.key;
const typeOf = (row: HistoryListRow) => row.type;

type ListProps = Pick<FlashListProps<HistoryListRow>, 'contentContainerStyle' | 'onEndReached' | 'refreshControl'>;

export default function HistoryList({ entries, complete, untickable, onUntick, live, ...list }: ListProps & {
  /** Latest first. */
  entries: HistoryEntry[];
  /** There is no older page left to load. */
  complete: boolean;
  /** Episodes whose tick can be taken back from here. */
  untickable: Set<number> | null;
  onUntick: (item: HistoryEntry) => void;
  /** The page is on screen, so "Today" may move on at midnight. */
  live: boolean;
}) {
  const today = todayLocalIso(useNow(60_000, live));
  const rows = useMemo(() => buildHistoryRows(entries, today, complete), [entries, today, complete]);
  /** Open cards, with how many episodes each shows. */
  const [open, setOpen] = useState<Record<string, number>>({});
  const show = useCallback((key: string, count: number) => setOpen((now) => ({ ...now, [key]: count })), []);

  const renderItem = useCallback(({ item: row }: { item: HistoryListRow }) => {
    if (row.type === 'day') return <DayHeading title={row.title} count={row.count} />;
    if (row.type === 'one') return <HistoryRow item={row.item} onUntick={untickable?.has(row.item.episode.tmdb_id) ? onUntick : undefined} />;
    return <HistoryGroupCard groupKey={row.key} items={row.items} partial={row.partial} shown={open[row.key] ?? 0} onShow={show} untickable={untickable} onUntick={onUntick} />;
  }, [open, show, untickable, onUntick]);

  return (
    <FlashList
      // Opens at the top, and an episode ticked elsewhere appears there
      // instead of above the screen.
      maintainVisibleContentPosition={{ disabled: true }}
      data={rows}
      keyExtractor={keyOf}
      getItemType={typeOf}
      // Rows are drawn as they are, with no fade-in: a row that starts
      // invisible stays a blank gap if its animation is lost.
      renderItem={renderItem}
      onEndReachedThreshold={0.5}
      showsVerticalScrollIndicator={false}
      {...list}
    />
  );
}

const styles = StyleSheet.create({
  day: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4, paddingTop: 14, paddingBottom: 10 },
  dayTitle: { flexShrink: 1, fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.3 },
  dayCount: { fontSize: 12.5, fontWeight: '500', fontVariant: ['tabular-nums'] },
});
