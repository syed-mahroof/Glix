// client-mobile/components/CopyToListSheet.tsx
// Copy the selected shows/movies from one list into any number of other
// lists — and, for movies, into Theater watches — in one request
// (POST /lists/items/copy/). Items already in a target are skipped
// server-side, so copying twice is harmless.

import * as Haptics from 'expo-haptics';
import { CheckCircle, Circle, Plus, Ticket, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PressableScale from './PressableScale';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { type CopyItem, type CopyResult, useListsStore } from '../store/listsStore';

interface Props {
  visible: boolean;
  items: CopyItem[];
  /** The list being copied from — hidden from the targets. */
  sourceListId: number;
  onClose: () => void;
  onDone: (message: string) => void;
}

export function copySummary(result: CopyResult, listNames: Record<string, string>, theaterMovies = 0): string {
  const parts = Object.entries(result.copied)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${n} to ${listNames[id] ?? 'a list'}`);
  if (result.theater_added) parts.push(`${result.theater_added} to Theater watches`);
  const head = parts.length ? `Copied ${parts.join(', ')}` : 'Already there, nothing new to copy';
  const notes: string[] = [];
  // Movies sent to Theater watches that were neither added nor skipped already had a visit.
  const alreadyLogged = theaterMovies - result.theater_added - result.skipped_unreleased;
  if (alreadyLogged > 0) notes.push(`${alreadyLogged} already in Theater watches`);
  if (result.skipped_unreleased) {
    notes.push(`${result.skipped_unreleased} unreleased ${result.skipped_unreleased === 1 ? 'movie' : 'movies'} skipped`);
  }
  return notes.length ? `${head}. ${notes.join(', ')}.` : head;
}

export default function CopyToListSheet({ visible, items, sourceListId, onClose, onDone }: Props) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const reduceMotion = usePrefersReducedMotion();
  const lists = useListsStore((s) => s.lists);
  const createList = useListsStore((s) => s.createList);
  const copyItems = useListsStore((s) => s.copyItems);
  const fetchLists = useListsStore((s) => s.fetchLists);

  const [targets, setTargets] = useState<number[]>([]);
  const [toTheater, setToTheater] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      void fetchLists();
      setTargets([]);
      setToTheater(false);
      setError(null);
    }
  }, [visible, fetchLists]);

  const movieCount = useMemo(() => items.filter((i) => i.media_type === 'movie').length, [items]);
  const others = useMemo(() => lists.filter((l) => l.id !== sourceListId), [lists, sourceListId]);
  const destinations = targets.length + (toTheater ? 1 : 0);

  const toggle = (id: number) => {
    void Haptics.selectionAsync().catch(() => {});
    setTargets((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  };

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    const created = await createList(name);
    setBusy(false);
    if (created) {
      setNewName('');
      setTargets((t) => [...t, created.id]);
    }
  };

  const submit = async () => {
    setBusy(true);
    const result = await copyItems(items, targets, toTheater);
    setBusy(false);
    if (!result) {
      setError(useListsStore.getState().error ?? 'Could not copy. Try again.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onDone(copySummary(result, Object.fromEntries(lists.map((l) => [String(l.id), l.name])), toTheater ? movieCount : 0));
  };

  const row = (key: string, label: string, sub: string, checked: boolean, onPress: () => void, icon?: React.ReactNode) => (
    <PressableScale
      key={key}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={[styles.row, { borderBottomColor: c.hairline }]}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>{label}</Text>
        <Text style={[styles.rowSub, { color: c.textTertiary }]}>{sub}</Text>
      </View>
      {checked ? <CheckCircle color={c.accentInk} size={22} fill={c.accentDim} /> : <Circle color={c.textTertiary} size={22} />}
    </PressableScale>
  );

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: c.bgElevated, borderColor: c.hairline, paddingBottom: 16 + insets.bottom }]}>
        <View style={[styles.handle, { backgroundColor: c.hairline }]} />
        <View style={styles.header}>
          <Text style={[styles.title, { color: c.textPrimary }]}>
            Copy {items.length} {items.length === 1 ? 'item' : 'items'} to…
          </Text>
          <PressableScale onPress={onClose} hitSlop={10} style={[styles.closeBtn, { backgroundColor: c.glassFill }]} accessibilityLabel="Close">
            <X color={c.textSecondary} size={18} />
          </PressableScale>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {movieCount > 0 && row(
            'theater',
            'Theater watches',
            `${movieCount} ${movieCount === 1 ? 'movie' : 'movies'} · logged without a date, add it later`,
            toTheater,
            () => { void Haptics.selectionAsync().catch(() => {}); setToTheater((v) => !v); },
            <Ticket color={c.accentInk} size={20} />,
          )}
          {others.map((l) => row(String(l.id), l.name, `${l.item_count} ${l.item_count === 1 ? 'item' : 'items'}`, targets.includes(l.id), () => toggle(l.id)))}

          <View style={[styles.createRow, { borderColor: c.hairline }]}>
            <TextInput
              style={[styles.createInput, { color: c.textPrimary }]}
              placeholder="New list name…"
              placeholderTextColor={c.textTertiary}
              value={newName}
              onChangeText={setNewName}
              maxLength={100}
              returnKeyType="done"
              onSubmitEditing={create}
            />
            <PressableScale
              onPress={create}
              disabled={!newName.trim() || busy}
              accessibilityLabel="Create list"
              style={[styles.createBtn, { backgroundColor: c.accentFill }, !newName.trim() && { opacity: 0.4 }]}
            >
              <Plus color={c.onAccent} size={18} strokeWidth={2.5} />
            </PressableScale>
          </View>
          {error && <Text style={[styles.error, { color: c.negative }]}>{error}</Text>}
        </ScrollView>

        <PressableScale
          onPress={submit}
          disabled={!destinations || busy}
          style={[styles.submit, { backgroundColor: c.accentFill }, !destinations && { opacity: 0.4 }]}
        >
          {busy ? <ActivityIndicator color={c.onAccent} size="small" /> : (
            <Text style={[styles.submitText, { color: c.onAccent }]}>
              {destinations ? `Copy to ${destinations} ${destinations === 1 ? 'place' : 'places'}` : 'Pick where to copy'}
            </Text>
          )}
        </PressableScale>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { maxHeight: '80%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: StyleSheet.hairlineWidth },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14 },
  title: { fontSize: 18, fontWeight: '700' },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 2 },
  createRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, marginTop: 16,
  },
  createInput: { flex: 1, fontSize: 15, paddingVertical: 8 },
  createBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: 13, fontWeight: '600', marginTop: 10 },
  submit: { marginHorizontal: 20, marginTop: 8, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  submitText: { fontSize: 15, fontWeight: '700' },
});
