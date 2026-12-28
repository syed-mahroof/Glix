// client-mobile/app/onboarding.tsx
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../lib/api';
import PressableScale from '../components/PressableScale';
import { useAppTheme, withAlpha } from '../lib/theme';
import { useWatchStore } from '../store/watchStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

interface PickerShow {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
}

interface QuickAddResult {
  failedIds: number[];
  savedCount: number;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const addShowToWatchlist = useWatchStore((state) => state.addShowToWatchlist);
  const clearWatchError = useWatchStore((state) => state.clearError);
  const savingRef = useRef(false);

  // Quick-add state — user-requested (Phase 19): let a brand-new account
  // leave onboarding with a non-empty watchlist instead of landing on an
  // empty Shows Hub. Entirely optional: Skip/no-selection both proceed
  // with zero shows added, same as before this existed.
  const [popularShows, setPopularShows] = useState<PickerShow[]>([]);
  const [isLoadingPopular, setIsLoadingPopular] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isFinishing, setIsFinishing] = useState(false);
  const [quickAddResult, setQuickAddResult] = useState<QuickAddResult | null>(null);

  useEffect(() => {
    let isMounted = true;
    setIsLoadingPopular(true);
    api
      .get('/discover/feed/', { params: { type: 'tv' } })
      .then((res) => {
        if (!isMounted) return;
        const section = (res.data?.sections ?? []).find(
          (s: { id: string }) => s.id === 'popular_shows'
        );
        const items: PickerShow[] = (section?.items ?? res.data?.hero ?? [])
          .slice(0, 12)
          .map((item: { tmdb_id: number; title: string; poster_path: string | null }) => ({
            tmdb_id: item.tmdb_id,
            title: item.title,
            poster_path: item.poster_path,
          }));
        setPopularShows(items);
      })
      .catch(() => {
        // Non-critical — the picker page just renders empty; user can
        // still add shows normally from Discover after onboarding.
      })
      .finally(() => {
        if (isMounted) setIsLoadingPopular(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const toggleSelected = useCallback((tmdbId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(tmdbId)) next.delete(tmdbId);
      else next.add(tmdbId);
      return next;
    });
  }, []);

  const addPickedShows = async (ids: number[]) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsFinishing(true);
    const results = await Promise.allSettled(ids.map((id) => addShowToWatchlist(id)));
    const failedIds = ids.filter((_, index) => {
      const result = results[index];
      return result.status === 'rejected' || !result.value;
    });
    if (!quickAddResult && failedIds.length === 0) {
      router.replace('/tour');
      return;
    }
    setQuickAddResult({
      failedIds,
      savedCount: (quickAddResult?.savedCount ?? 0) + ids.length - failedIds.length,
    });
    savingRef.current = false;
    setIsFinishing(false);
  };

  const handleFinish = () => {
    if (savingRef.current) return;
    if (!quickAddResult && selectedIds.size > 0) {
      void addPickedShows(Array.from(selectedIds));
      return;
    }
    savingRef.current = true;
    // The picker has already explained any add failures.
    if (quickAddResult) clearWatchError();
    router.replace('/tour');
  };

  const failedCount = quickAddResult?.failedIds.length ?? 0;
  const failedTitle = failedCount === 1
    ? popularShows.find((show) => show.tmdb_id === quickAddResult?.failedIds[0])?.title
    : undefined;
  const savedCount = quickAddResult?.savedCount ?? 0;
  const savedShows = `${savedCount} ${savedCount === 1 ? 'show' : 'shows'}`;
  const showRecovery = quickAddResult !== null;
  const pickerDisabled = isFinishing || quickAddResult !== null;
  let nextLabel = selectedIds.size > 0 ? `Get Started (${selectedIds.size})` : 'Get Started';
  if (showRecovery) {
    nextLabel = savedCount > 0 ? `Continue with ${savedShows}` : 'Continue without adding';
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]}>
      <PressableScale style={styles.skipButton} onPress={handleFinish} disabled={isFinishing} hitSlop={8}>
        <Text style={[styles.skipText, { color: c.textSecondary }]}>Skip</Text>
      </PressableScale>

      <View style={styles.pickerSlide}>
        <Text style={[styles.title, { color: c.textPrimary }]}>Add a few shows</Text>
        <Text style={[styles.description, styles.pickerDescription, { color: c.textSecondary }]}>
          Tap to start tracking. Skip this and add shows anytime from Discover.
        </Text>

        {isLoadingPopular ? (
          <View style={styles.pickerLoading}>
            <ActivityIndicator color={c.accentInk} size="large" />
          </View>
        ) : (
          <View style={styles.pickerViewport}>
            <ScrollView
              testID="onboarding-poster-picker"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.pickerGrid}
            >
              {popularShows.map((show) => {
                const isSelected = selectedIds.has(show.tmdb_id);
                const failed = quickAddResult?.failedIds.includes(show.tmdb_id) ?? false;
                return (
                  <PressableScale
                    key={show.tmdb_id}
                    style={styles.pickerCell}
                    onPress={() => toggleSelected(show.tmdb_id)}
                    disabled={pickerDisabled}
                    accessibilityRole="checkbox"
                    accessibilityLabel={failed ? `${show.title}, couldn’t be added` : show.title}
                    accessibilityState={{ checked: isSelected, disabled: pickerDisabled }}
                  >
                    <View style={[styles.pickerPosterWrap, { backgroundColor: c.bgElevated }]}>
                      <Image
                        source={show.poster_path ? { uri: `${POSTER_BASE_URL}${show.poster_path}` } : undefined}
                        style={styles.pickerPoster}
                        contentFit="cover"
                        transition={150}
                      />
                      {isSelected && (
                        <View style={styles.pickerCheckOverlay}>
                          <View style={[styles.pickerCheckBadge, { backgroundColor: failed ? c.negativeDim : c.accentFill }]}>
                            <Check color={failed ? c.textPrimary : c.onAccent} size={16} strokeWidth={3} />
                          </View>
                        </View>
                      )}
                      {failed && <View pointerEvents="none" style={[styles.failedPoster, { borderColor: c.negative }]} />}
                    </View>
                    <Text style={[styles.pickerCellTitle, { color: c.textSecondary }]} numberOfLines={1}>
                      {show.title}
                    </Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
            <LinearGradient pointerEvents="none" colors={[withAlpha(c.bg, 0), c.bg]} style={styles.pickerFade} />
          </View>
        )}
      </View>

      <View style={styles.footer}>
        {showRecovery && failedCount > 0 && (
          <View style={[styles.retryCard, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}>
            <View style={styles.retryCopy} accessibilityLiveRegion="polite">
              <Text style={[styles.retryTitle, { color: c.textPrimary }]}>
                {failedTitle ? `${failedTitle} couldn’t be added` : `${failedCount} shows couldn’t be added`}
              </Text>
              <Text style={[styles.retryDescription, { color: c.textSecondary }]}>
                {savedCount > 0
                  ? `Your other ${savedShows} ${savedCount === 1 ? 'was' : 'were'} added.`
                  : 'You can retry or continue without adding shows.'}
              </Text>
            </View>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Retry"
              disabled={isFinishing}
              onPress={() => void addPickedShows(quickAddResult.failedIds)}
              style={styles.retryButton}
            >
              {isFinishing
                ? <ActivityIndicator color={c.accentInk} size="small" />
                : <Text style={[styles.retryTitle, { color: c.accentInk }]}>Retry</Text>}
            </PressableScale>
          </View>
        )}
        <PressableScale
          accessibilityRole="button"
          style={[styles.nextButton, { backgroundColor: c.accentFill }]}
          onPress={handleFinish}
          disabled={isFinishing}
        >
          {isFinishing && !showRecovery ? (
            <ActivityIndicator color={c.onAccent} size="small" />
          ) : (
            <Text style={[styles.nextButtonText, { color: c.onAccent }]}>
              {nextLabel}
            </Text>
          )}
        </PressableScale>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  skipButton: {
    alignSelf: 'flex-end',
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
  },
  description: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  pickerSlide: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  pickerDescription: {
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  pickerLoading: {
    paddingTop: 40,
  },
  pickerViewport: {
    flex: 1,
    alignSelf: 'stretch',
  },
  pickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 16,
  },
  pickerFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 16,
  },
  pickerCell: {
    width: 84,
    alignItems: 'center',
    gap: 4,
  },
  pickerPosterWrap: {
    width: 84,
    height: 126,
    borderRadius: 10,
    overflow: 'hidden',
  },
  pickerPoster: { width: '100%', height: '100%' },
  pickerCheckOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    padding: 5,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  failedPoster: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pickerCheckBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerCellTitle: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 28,
    paddingBottom: 24,
    gap: 20,
  },
  retryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  retryCopy: { flex: 1, gap: 3 },
  retryTitle: { fontSize: 13, fontWeight: '700' },
  retryDescription: { fontSize: 12 },
  retryButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextButton: {
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
});
