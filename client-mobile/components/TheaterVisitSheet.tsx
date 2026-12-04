// client-mobile/components/TheaterVisitSheet.tsx
// Edit one theater visit: add or change the date/screen later, open the
// movie, or remove the visit (the movie stays watched). A plain RN Modal
// sheet — it opens over a FlashList, where the absolute-overlay sheets
// (AddToListSheet) would need the screen to reserve a layer.

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Trash2, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PressableScale from './PressableScale';
import TheaterVisitForm from './TheaterVisitForm';
import { usePrefersReducedMotion } from '../lib/motion';
import type { TheaterVisit, TheaterVisitFields } from '../lib/theater';
import { useAppTheme } from '../lib/theme';
import { useListsStore } from '../store/listsStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

interface Props {
  visit: TheaterVisit | null;
  onClose: () => void;
}

export default function TheaterVisitSheet({ visit, onClose }: Props) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const reduceMotion = usePrefersReducedMotion();
  const updateTheaterVisit = useListsStore((s) => s.updateTheaterVisit);
  const deleteTheaterVisit = useListsStore((s) => s.deleteTheaterVisit);

  const [draft, setDraft] = useState<TheaterVisitFields | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(visit ? { watched_on: visit.watched_on, screen: visit.screen, is_3d: visit.is_3d } : null);
    setError(null);
  }, [visit]);

  if (!visit || !draft) return null;

  const dirty = draft.watched_on !== visit.watched_on || draft.screen !== visit.screen || draft.is_3d !== visit.is_3d;

  const save = async () => {
    setBusy(true);
    const ok = await updateTheaterVisit(visit, draft);
    setBusy(false);
    if (ok) onClose();
    else setError(useListsStore.getState().error ?? 'Could not save. Try again.');
  };

  const remove = () => {
    Alert.alert('Remove this visit?', `${visit.title} stays marked as watched.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          const ok = await deleteTheaterVisit(visit);
          setBusy(false);
          if (ok) onClose();
          else setError(useListsStore.getState().error ?? 'Could not remove. Try again.');
        },
      },
    ]);
  };

  return (
    <Modal visible transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: c.bgElevated, borderColor: c.hairline, paddingBottom: 20 + insets.bottom }]}>
        <View style={[styles.handle, { backgroundColor: c.hairline }]} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <PressableScale
              onPress={() => { onClose(); router.push(`/movie/${visit.tmdb_id}` as any); }}
              accessibilityLabel={`Open ${visit.title}`}
              style={styles.headerMain}
            >
              <Image
                source={visit.poster_path ? { uri: `${POSTER_BASE_URL}${visit.poster_path}` } : undefined}
                style={[styles.poster, { backgroundColor: c.glassFill }]}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={2}>{visit.title}</Text>
                <Text style={[styles.link, { color: c.accentInk }]}>Open movie</Text>
              </View>
            </PressableScale>
            <PressableScale onPress={onClose} hitSlop={10} style={[styles.closeBtn, { backgroundColor: c.glassFill }]} accessibilityLabel="Close">
              <X color={c.textSecondary} size={18} />
            </PressableScale>
          </View>

          <TheaterVisitForm value={draft} onChange={setDraft} />
          {error && <Text style={[styles.error, { color: c.negative }]}>{error}</Text>}

          <View style={styles.actions}>
            <PressableScale onPress={remove} disabled={busy} style={[styles.deleteBtn, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]} accessibilityLabel="Remove visit">
              <Trash2 color={c.negative} size={18} />
            </PressableScale>
            <PressableScale
              onPress={save}
              disabled={!dirty || busy}
              style={[styles.saveBtn, { backgroundColor: c.accentFill }, !dirty && { opacity: 0.4 }]}
            >
              {busy ? <ActivityIndicator color={c.onAccent} size="small" /> : (
                <Text style={[styles.saveText, { color: c.onAccent }]}>Save changes</Text>
              )}
            </PressableScale>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 12 },
  content: { padding: 20, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headerMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  poster: { width: 52, height: 78, borderRadius: 8 },
  title: { fontSize: 17, fontWeight: '700' },
  link: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: 13, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 10 },
  deleteBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontSize: 15, fontWeight: '700' },
});
