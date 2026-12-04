// client-mobile/components/AddToListSheet.tsx
// "Add to List" bottom sheet — lets the user file a movie/show into any of
// their own custom lists (e.g. "Movies2026"), or quick-create a new one.
// Same backdrop/translateY/handle spring-sheet mechanics as
// WatchlistFilterSheet.tsx/DiscoverFilterSheet, not a new sheet mechanism.
// Ultra-dark-glass + neon-yellow tokens only — no purple/blue.

import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { CheckCircle, Circle, Lock, Plus, Ticket, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PressableScale from './PressableScale';
import TheaterVisitForm from './TheaterVisitForm';
import { type TheaterVisitFields, shortVisitDate } from '../lib/theater';
import { useAppTheme } from '../lib/theme';
import { type MediaType, useListsStore } from '../store/listsStore';
import { useWatchStore } from '../store/watchStore';

const EMPTY_VISIT: TheaterVisitFields = { watched_on: null, screen: '', is_3d: false };

/** Movies only: log a cinema trip (date/screen optional) into Theater watches. */
function TheaterSection({ tmdbId, visible }: { tmdbId: number; visible: boolean }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const visits = useListsStore((s) => s.movieVisits[tmdbId]);
  const fetchMovieVisits = useListsStore((s) => s.fetchMovieVisits);
  const logTheaterVisit = useListsStore((s) => s.logTheaterVisit);
  const fetchMovieWatchlist = useWatchStore((s) => s.fetchMovieWatchlist);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<TheaterVisitFields>(EMPTY_VISIT);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (visible) fetchMovieVisits(tmdbId);
    else {
      setOpen(false);
      setMessage(null);
    }
  }, [visible, tmdbId, fetchMovieVisits]);

  const save = async () => {
    setSaving(true);
    const result = await logTheaterVisit(tmdbId, draft);
    setSaving(false);
    if (!result) {
      setMessage(useListsStore.getState().error ?? 'Could not save the visit. Try again.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (result.markedWatched) void fetchMovieWatchlist();
    setMessage(result.markedWatched ? 'Logged, and marked as watched.' : 'Visit logged.');
    setDraft(EMPTY_VISIT);
    setOpen(false);
  };

  const count = visits?.length ?? 0;
  const last = visits?.[0];
  const lastBits = last ? [last.watched_on ? shortVisitDate(last.watched_on) : null, last.format || null].filter(Boolean) : [];
  const subtitle = count
    ? `Seen ${count}× in theaters${lastBits.length ? ` · last ${lastBits.join(', ')}` : ''}`
    : 'Saw it on the big screen? Log it.';

  return (
    <View style={[styles.theaterCard, { borderColor: count ? c.accentInk : c.hairline, backgroundColor: c.accentDim }]}>
      <View style={styles.theaterHeader}>
        <Ticket color={c.accentInk} size={22} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.listName, { color: c.textPrimary }]}>Theater watches</Text>
          <Text style={[styles.theaterSub, { color: c.textSecondary }]}>{message ?? subtitle}</Text>
        </View>
        {!open && (
          <PressableScale
            onPress={() => { setMessage(null); setOpen(true); }}
            hitSlop={6}
            accessibilityLabel={count ? 'Log another theater visit' : 'Log a theater visit'}
            style={[styles.logBtn, { backgroundColor: c.accentFill }]}
          >
            <Plus color={c.onAccent} size={16} strokeWidth={2.5} />
            <Text style={[styles.logBtnText, { color: c.onAccent }]}>{count ? 'Again' : 'Log'}</Text>
          </PressableScale>
        )}
      </View>
      {open && (
        <View style={{ marginTop: 14 }}>
          <TheaterVisitForm value={draft} onChange={setDraft} />
          <View style={styles.formActions}>
            <PressableScale onPress={() => setOpen(false)} style={[styles.secondaryBtn, { borderColor: c.hairline }]}>
              <Text style={[styles.logBtnText, { color: c.textSecondary }]}>Cancel</Text>
            </PressableScale>
            <PressableScale
              onPress={save}
              disabled={saving}
              style={[styles.primaryBtn, { backgroundColor: c.accentFill }]}
            >
              {saving ? <ActivityIndicator color={c.onAccent} size="small" /> : (
                <Text style={[styles.logBtnText, { color: c.onAccent }]}>Save visit</Text>
              )}
            </PressableScale>
          </View>
        </View>
      )}
    </View>
  );
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.6;

interface Props {
  visible: boolean;
  onClose: () => void;
  mediaType: MediaType;
  tmdbId: number;
}

export default function AddToListSheet({ visible, onClose, mediaType, tmdbId }: Props) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  const lists = useListsStore((s) => s.lists);
  const isLoadingLists = useListsStore((s) => s.isLoadingLists);
  const membership = useListsStore((s) => s.membership);
  const fetchLists = useListsStore((s) => s.fetchLists);
  const fetchMembership = useListsStore((s) => s.fetchMembership);
  const toggleListItem = useListsStore((s) => s.toggleListItem);
  const createList = useListsStore((s) => s.createList);

  const [isCreating, setIsCreating] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const memberIds = membership[`${mediaType}:${tmdbId}`] ?? [];

  useEffect(() => {
    if (visible) {
      fetchLists();
      fetchMembership(mediaType, tmdbId);
    }
  }, [visible, mediaType, tmdbId, fetchLists, fetchMembership]);

  // An overlay, not a Modal: Android back has to be wired by hand.
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const translateY = useSharedValue(SHEET_HEIGHT);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      translateY.value = withSpring(0, { damping: 20, stiffness: 200 });
      backdropOpacity.value = withSpring(1, { damping: 20 });
    } else {
      translateY.value = withSpring(SHEET_HEIGHT, { damping: 22, stiffness: 250 });
      backdropOpacity.value = withSpring(0, { damping: 22 });
    }
  }, [visible]);

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
    pointerEvents: backdropOpacity.value > 0 ? 'auto' : 'none',
  }));

  const handleToggle = async (listId: number) => {
    setTogglingId(listId);
    await toggleListItem(listId, mediaType, tmdbId);
    setTogglingId(null);
  };

  const handleCreate = async () => {
    const name = newListName.trim();
    if (!name) return;
    setIsCreating(true);
    const created = await createList(name);
    setIsCreating(false);
    if (created) {
      setNewListName('');
      await toggleListItem(created.id, mediaType, tmdbId);
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'box-none' : 'none'}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <Animated.View style={[styles.sheet, { borderColor: c.hairline }, sheetStyle]}>
        <BlurView intensity={90} tint={theme.blurTint} style={[StyleSheet.absoluteFill, styles.sheetClip]} />
        <View style={[StyleSheet.absoluteFill, styles.sheetClip, { backgroundColor: c.glassFillStrong }]} />
        <View style={[styles.handle, { backgroundColor: c.hairline }]} />

        <View style={[styles.sheetHeader, { borderBottomColor: c.hairline }]}>
          <Text style={[styles.sheetTitle, { color: c.textPrimary }]}>Add to List</Text>
          <PressableScale accessibilityLabel="Close" onPress={onClose} style={[styles.closeBtn, { backgroundColor: c.glassFill }]} hitSlop={12}>
            <X color={c.textSecondary} size={20} strokeWidth={2} />
          </PressableScale>
        </View>

        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator
          persistentScrollbar
          contentContainerStyle={[styles.scrollContent, { paddingBottom: 32 + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          {mediaType === 'movie' && <TheaterSection tmdbId={tmdbId} visible={visible} />}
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
              {isCreating ? (
                <ActivityIndicator color={c.onAccent} size="small" />
              ) : (
                <Plus color={c.onAccent} size={18} strokeWidth={2.5} />
              )}
            </PressableScale>
          </View>

          {isLoadingLists && lists.length === 0 ? (
            <ActivityIndicator color={c.accentInk} style={{ marginTop: 24 }} />
          ) : lists.length === 0 ? (
            <Text style={[styles.emptyText, { color: c.textSecondary }]}>
              No lists yet. Create one above to start organizing.
            </Text>
          ) : (
            lists.map((list) => {
              const isMember = memberIds.includes(list.id);
              const isBusy = togglingId === list.id;
              return (
                <PressableScale
                  key={list.id}
                  style={[styles.listRow, { borderColor: c.hairline }]}
                  onPress={() => handleToggle(list.id)}
                  disabled={isBusy}
                >
                  <View style={styles.listRowLeft}>
                    <Text style={[styles.listName, { color: c.textPrimary }]} numberOfLines={1}>
                      {list.name}
                    </Text>
                    {list.is_private && <Lock color={c.textTertiary} size={12} />}
                    <Text style={[styles.listCount, { color: c.textTertiary }]}>{list.item_count}</Text>
                  </View>
                  {isBusy ? (
                    <ActivityIndicator color={c.accentInk} size="small" />
                  ) : isMember ? (
                    <CheckCircle color={c.accentInk} size={22} fill={c.accentDim} />
                  ) : (
                    <Circle color={c.textTertiary} size={22} />
                  )}
                </PressableScale>
              );
            })
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: SHEET_HEIGHT,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sheetClip: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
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
    marginBottom: 20,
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
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 24,
    lineHeight: 20,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 12,
  },
  listName: {
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  listCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  theaterCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
  },
  theaterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  theaterSub: {
    fontSize: 12,
    marginTop: 2,
  },
  logBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
  },
  logBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  formActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  secondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 2,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
