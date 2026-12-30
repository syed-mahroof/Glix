// client-mobile/app/show/[id].tsx
import EditablePoster from '../../components/EditablePoster';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  CheckCircle,
  Heart,
  ListPlus,
  MessageCircle,
  Plus,
  RotateCcw,
  Share2,
  Star,
  Trash2,
  WifiOff,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  ZoomIn,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import AddToListSheet from '../../components/AddToListSheet';
import ArtworkWash from '../../components/ArtworkWash';
import CascadeModal from '../../components/CascadeModal';
import { CastCard } from '../../components/CastCard';
import ProgressiveBlur from '../../components/ProgressiveBlur';
import LastTime from '../../components/LastTime';
import GlassSurface from '../../components/GlassSurface';
import PressableScale from '../../components/PressableScale';
import TitlePeekPressable from '../../components/TitlePeekPressable';
import TitleShade, { titleInk } from '../../components/TitleShade';
import TrailerButton from '../../components/TrailerButton';
import { ProgressRing } from '../../components/ProgressRing';
import { ProviderBadge } from '../../components/ProviderBadge';
import RatingReviewCard from '../../components/RatingReviewCard';
import { SeasonCard } from '../../components/SeasonCard';
import SeriesWatchCalculator from '../../components/SeriesWatchCalculator';
import Snackbar from '../../components/Snackbar';
import { useDiscoverStore } from '../../store/discoverStore';
import { api } from '../../lib/api';
import { hasAired, hasAiredAt } from '../../lib/dateFormat';
import { extractErrorMessage } from '../../lib/errors';
import { goBack } from '../../lib/navigation';
import { planSeasonToggle } from '../../lib/seasonToggle';
import { useAppTheme } from '../../lib/theme';
import { useCatchupCascade } from '../../lib/useCatchupCascade';
import { Episode, RemovedShowSnapshot, Show, useWatchStore } from '../../store/watchStore';

const BACKDROP_BASE_URL = 'https://image.tmdb.org/t/p/w780';
// Blurred artwork tint behind the progress card: tiny source, decoded once.
const TINT_BASE_URL = 'https://image.tmdb.org/t/p/w300';
const BACKDROP_HEIGHT = 220;
// Poster lifts into place on open. A true cross-screen shared-element
// flight needs Reanimated's experimental shared transitions (not in 4.1).
const POSTER_ENTER = ZoomIn.springify().damping(16).stiffness(170);
const REC_POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

interface CastMember {
  person_id: number;
  name: string;
  profile_path: string | null;
  character: string;
  episode_count: number;
}

interface CrewMember {
  person_id: number;
  name: string;
  profile_path: string | null;
  job: string;
  department: string;
  episode_count: number;
}

interface RecommendationItem {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  vote_average: number;
  first_air_date: string | null;
}

interface ProviderItem {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  access_types?: string[];
}

const STATUS_LABEL: Record<Show['status'], string> = {
  RETURNING: 'Returning Series',
  ENDED: 'Ended',
  CANCELED: 'Canceled',
  IN_PRODUCTION: 'In Production',
};

export default function ShowDetailScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { id, title: fallbackTitle, poster_path: fallbackPoster, vote_average: fallbackVote, backdrop_path: fallbackBackdrop, overview: fallbackOverview } = useLocalSearchParams<{ id: string, title?: string, poster_path?: string, vote_average?: string, backdrop_path?: string, overview?: string }>();
  const tmdbId = Number(id);

  const watchlist = useWatchStore((state) => state.watchlist);
  const fetchWatchlist = useWatchStore((state) => state.fetchWatchlist);
  const fetchProfile = useWatchStore((state) => state.fetchProfile);
  const addShowToWatchlist = useWatchStore((state) => state.addShowToWatchlist);
  const bulkToggleWatchState = useWatchStore((state) => state.bulkToggleWatchState);
  const removeShowFromWatchlist = useWatchStore((state) => state.removeShowFromWatchlist);
  const undoRemoveShow = useWatchStore((state) => state.undoRemoveShow);
  const startShowRewatch = useWatchStore((state) => state.startShowRewatch);
  const cancelShowRewatch = useWatchStore((state) => state.cancelShowRewatch);
  const [isTogglingRewatch, setIsTogglingRewatch] = useState(false);

  const [show, setShow] = useState<Show | null>(null);
  const [cast, setCast] = useState<CastMember[]>([]);
  const [crew, setCrew] = useState<CrewMember[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [providers, setProviders] = useState<ProviderItem[]>([]);

  const [isLoadingShow, setIsLoadingShow] = useState(true);
  const [showError, setShowError] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const [isFavorite, setIsFavorite] = useState(false);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
  const [isAddToListVisible, setIsAddToListVisible] = useState(false);
  const [isAddingToWatchlist, setIsAddingToWatchlist] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [removeSnapshot, setRemoveSnapshot] = useState<RemovedShowSnapshot | null>(null);
  const [removeSnackbarVisible, setRemoveSnackbarVisible] = useState(false);
  const [addedSnackbarVisible, setAddedSnackbarVisible] = useState(false);
  const [reviewSnackbarMessage, setReviewSnackbarMessage] = useState<string | null>(null);
  // Outside-row "mark season watched" (Phase D) — only one season's toggle
  // can be in flight at a time, matching the single shared CascadeModal
  // instance below (there's only ever one modal on screen regardless of
  // which row triggered it).
  const [togglingSeasonNumber, setTogglingSeasonNumber] = useState<number | null>(null);

  // The watchlist row for this show (if the user has tracked it at all)
  // lives in the Zustand store, not on the show-detail response itself —
  // ShowDetailView returns TMDB metadata, not per-user tracking state.
  const watchlistEntry =
    !Number.isNaN(tmdbId)
      ? [
          ...watchlist.to_watch.results,
          ...watchlist.up_to_date.results,
          ...watchlist.archived.results,
        ].find((entry) => entry.show.tmdb_id === tmdbId) ?? null
      : null;

  useEffect(() => {
    if (watchlistEntry) {
      setIsFavorite(watchlistEntry.is_favorite);
    } else {
      // Entry can now disappear without leaving this screen (Phase F's
      // Remove action) — previously the only way watchlistEntry went from
      // set to null was navigating away, so these never went stale in place.
      setIsFavorite(false);
    }
  }, [watchlistEntry]);

  const loadShow = useCallback(async () => {
    if (Number.isNaN(tmdbId)) {
      setShowError('Invalid show id.');
      setIsLoadingShow(false);
      return;
    }
    setIsLoadingShow(true);
    setShowError(null);
    try {
      const response = await api.get<Show>(`/shows/${tmdbId}/`);
      setShow(response.data);
    } catch (error) {
      setShowError(extractErrorMessage(error));
    } finally {
      setIsLoadingShow(false);
    }
  }, [tmdbId]);

  const loadSecondaryData = useCallback(async () => {
    if (Number.isNaN(tmdbId)) return;
    setSectionError(null);

    const [creditsResult, recsResult, providersResult] = await Promise.allSettled([
      api.get<{ cast: CastMember[]; crew: CrewMember[] }>(`/shows/${tmdbId}/credits/`),
      api.get<{ results: RecommendationItem[] }>(`/shows/${tmdbId}/recommendations/`),
      api.get<ProviderItem[]>(`/shows/${tmdbId}/watch-providers/`, { params: { region: useDiscoverStore.getState().watchRegion } }),
    ]);

    if (creditsResult.status === 'fulfilled') {
      setCast(creditsResult.value.data.cast);
      setCrew(creditsResult.value.data.crew);
    }
    if (recsResult.status === 'fulfilled') {
      setRecommendations(recsResult.value.data.results);
    }
    if (providersResult.status === 'fulfilled') {
      setProviders(providersResult.value.data);
    }

    // Only surface an error banner if every section failed — a single
    // missing section (e.g. no providers in this region) is normal.
    if (
      creditsResult.status === 'rejected' &&
      recsResult.status === 'rejected' &&
      providersResult.status === 'rejected'
    ) {
      setSectionError(extractErrorMessage((creditsResult as PromiseRejectedResult).reason));
    }
  }, [tmdbId]);

  useEffect(() => {
    loadShow();
    loadSecondaryData();
    // Skip when the store already has watchlist data loaded — this screen
    // only needs it to look up this show's own entry (favorite/catchup
    // status via watchlistEntry below), and the Shows Hub tab already
    // keeps it fresh on its own focus effect. A blind refetch here hit
    // /watchlist/?page_size=all — the heaviest endpoint in the app — on
    // every single show-detail open, not just the first one this session.
    // getState() (not the reactive `watchlist` above) so this only runs
    // once on mount, not every time watchlist itself changes.
    const current = useWatchStore.getState().watchlist;
    const hasWatchlistData =
      current.to_watch.results.length > 0 ||
      current.up_to_date.results.length > 0 ||
      current.archived.results.length > 0;
    if (!hasWatchlistData) {
      fetchWatchlist();
    }
  }, [loadShow, loadSecondaryData, fetchWatchlist]);

  const handleToggleFavorite = async () => {
    if (Number.isNaN(tmdbId) || isTogglingFavorite) return;
    setIsTogglingFavorite(true);
    const previous = isFavorite;
    setIsFavorite(!previous);
    try {
      await api.post('/watchlist/favorite/', { show_id: tmdbId });
      await fetchWatchlist();
    } catch (error) {
      setIsFavorite(previous);
      setSectionError(extractErrorMessage(error));
    } finally {
      setIsTogglingFavorite(false);
    }
  };

  /** Rewatch (Phase 75.7) — only offered once every aired episode is
   *  already watched (progress_percentage === 100). Starting/cancelling a
   *  round never touches WatchState; see ShowRewatch's model docstring. */
  const handleStartRewatch = async () => {
    if (Number.isNaN(tmdbId) || isTogglingRewatch) return;
    setIsTogglingRewatch(true);
    const error = await startShowRewatch(tmdbId);
    setIsTogglingRewatch(false);
    if (error) setSectionError(error);
  };

  const handleStopRewatching = async () => {
    if (Number.isNaN(tmdbId) || isTogglingRewatch) return;
    setIsTogglingRewatch(true);
    const success = await cancelShowRewatch(tmdbId);
    setIsTogglingRewatch(false);
    if (!success) setSectionError('Could not stop rewatching — try again.');
  };

  /** Phase I: no forced navigation on add — the pill itself already flips to
   *  "In Watchlist" the moment `watchlistEntry` becomes truthy (the store's
   *  optimistic update in `addShowToWatchlist`), so the only thing missing
   *  without a redirect was a moment of confirmation; a Snackbar covers
   *  that without taking the user off the screen they were already on.
   *  `success`'s job changes from "should I navigate" to "should I confirm"
   *  — the underlying optimistic-add/error-rollback in the store is
   *  unchanged either way. */
  const handleAddToWatchlist = async () => {
    if (Number.isNaN(tmdbId) || isAddingToWatchlist || watchlistEntry) return;
    setIsAddingToWatchlist(true);
    const success = await addShowToWatchlist(tmdbId);
    setIsAddingToWatchlist(false);
    if (success) {
      setRemoveSnackbarVisible(false);
      setAddedSnackbarVisible(true);
    }
  };

  /** Full-delete "Remove from Watchlist" (Phase F) — acts immediately (same
   *  pattern as the Catch-Up cascade's own Undo: commit now, offer a real
   *  reversal, not a deferred commit) and shows Snackbar's Undo, which
   *  replays the server-returned snapshot exactly rather than trusting
   *  whatever this screen happens to have in local state. */
  const handleRemoveFromWatchlist = async () => {
    if (Number.isNaN(tmdbId) || isRemoving || !watchlistEntry) return;
    setIsRemoving(true);
    const snapshot = await removeShowFromWatchlist(tmdbId);
    setIsRemoving(false);
    if (snapshot) {
      setRemoveSnapshot(snapshot);
      setAddedSnackbarVisible(false);
      setRemoveSnackbarVisible(true);
    } else {
      setSectionError('Could not remove from watchlist — try again.');
    }
  };

  const handleUndoRemove = async () => {
    setRemoveSnackbarVisible(false);
    if (!removeSnapshot) return;
    const snapshot = removeSnapshot;
    setRemoveSnapshot(null);
    await undoRemoveShow(snapshot);
  };

  const handleShare = () => {
    const title = show?.title ?? displayShow?.title;
    if (!title) return;
    Share.share({ message: `Check out ${title} on Glix!` }).catch(() => {});
  };

  const displayShow = show || watchlistEntry?.show || (fallbackTitle ? {
    tmdb_id: tmdbId,
    title: fallbackTitle,
    poster_path: fallbackPoster || null,
    vote_average: Number(fallbackVote) || 0,
    backdrop_path: fallbackBackdrop || null,
    genres: [],
    status: 'UNKNOWN' as any,
    first_air_date: null,
    overview: fallbackOverview || null,
    total_seasons: 0,
  } as unknown as Show : null);

  // Per-season aired/watched counts, derived from whatever seasons are
  // already cached in this show's Zustand watchlist entry (`entry.show.episodes`
  // — the same source lib/upcoming.ts reads). A season the user has never
  // opened isn't in there yet, so it's simply absent from this map — SeasonCard
  // already renders "Tap to view episodes" for that case (hasCounts=false),
  // same as before this phase.
  const seasonProgress = useMemo(() => {
    const map = new Map<number, { episodeCount: number; watchedCount: number }>();
    const episodes = watchlistEntry?.show.episodes ?? [];
    for (const ep of episodes) {
      if (!hasAired(ep.air_date)) continue;
      const bucket = map.get(ep.season_number) ?? { episodeCount: 0, watchedCount: 0 };
      bucket.episodeCount += 1;
      if (ep.is_watched) bucket.watchedCount += 1;
      map.set(ep.season_number, bucket);
    }
    return map;
  }, [watchlistEntry?.show.episodes]);

  /** Shared finalize step for both the direct-unmark path and every
   *  CascadeModal outcome (confirm/cancel/never-for-show) — identical
   *  bulkToggleWatchState + refetch pattern as the season screen's own
   *  finalizeSeasonWatch, just without a local `episodes` copy to update
   *  optimistically (this screen doesn't keep one). */
  const finalizeSeasonWatch = useCallback(
    async (ids: number[], watched: boolean) => {
      if (ids.length === 0) {
        setTogglingSeasonNumber(null);
        return;
      }
      const ok = await bulkToggleWatchState(ids, watched);
      setTogglingSeasonNumber(null);
      if (!ok) setSectionError(useWatchStore.getState().error ?? "Couldn't save. Check your connection and try again.");
      fetchProfile();
      fetchWatchlist();
    },
    [bulkToggleWatchState, fetchProfile, fetchWatchlist]
  );

  const releaseSeasonToggle = useCallback(() => setTogglingSeasonNumber(null), []);
  const catchup = useCatchupCascade(finalizeSeasonWatch, releaseSeasonToggle);

  /** SeasonCard's outside-row toggle. Always fetches the season fresh
   *  (same GET the season screen itself makes) rather than trusting
   *  `seasonProgress` — that map only reflects whatever's already cached
   *  locally, which can be stale or entirely absent for a season the user
   *  hasn't opened yet, and correctness here matters more than saving one
   *  request. Routes through the exact same server-side Catch-Up check
   *  and batched toggle the season screen uses — no second implementation
   *  of "mark season watched". */
  const handleToggleSeasonOutside = useCallback(
    async (seasonNumber: number, cardFullyWatched: boolean) => {
      if (togglingSeasonNumber !== null || Number.isNaN(tmdbId)) return;
      setTogglingSeasonNumber(seasonNumber);
      try {
        const res = await api.get<Episode[]>(`/shows/${tmdbId}/season/${seasonNumber}/`);
        // Mark-watched gate: the real air instant (season-card counts above
        // stay date-based to match the server's aired_episode_count).
        const aired = res.data.filter((ep) =>
          hasAiredAt(ep.air_date, ep.air_datetime, displayShow?.airs_time, displayShow?.airs_timezone)
        );
        const plan = planSeasonToggle(aired, cardFullyWatched);
        if (!plan) {
          setTogglingSeasonNumber(null);
          return;
        }
        if (!plan.watched) {
          await finalizeSeasonWatch(plan.ids, false);
          return;
        }
        const unwatchedIds = plan.ids;
        const shown = await catchup.checkSeason(
          tmdbId,
          seasonNumber,
          unwatchedIds,
          displayShow?.title ?? '',
          `Season ${seasonNumber}`
        );
        if (!shown) {
          await finalizeSeasonWatch(unwatchedIds, true);
        }
        // If shown, togglingSeasonNumber stays set until the modal resolves —
        // every CascadeModal outcome (confirm/cancel/neverForShow) calls
        // onFinalize (finalizeSeasonWatch above), which clears it.
      } catch (err) {
        setSectionError(extractErrorMessage(err));
        setTogglingSeasonNumber(null);
      }
    },
    [togglingSeasonNumber, tmdbId, catchup, finalizeSeasonWatch, displayShow]
  );

  // The handler above changes with the page's state. The season cards get one
  // that never changes and calls the latest, so only a changed card redraws.
  const latestSeasonToggle = useRef(handleToggleSeasonOutside);
  useEffect(() => { latestSeasonToggle.current = handleToggleSeasonOutside; });
  const toggleSeason = useCallback(
    (seasonNumber: number, isFullyWatched: boolean) => { void latestSeasonToggle.current(seasonNumber, isFullyWatched); },
    []
  );
  const openSeason = useCallback(
    (seasonNumber: number) => router.push(`/show/${tmdbId}/season/${seasonNumber}`),
    [router, tmdbId]
  );

  // Scroll-linked artwork + frosted title bar (all on the UI thread).
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });
  const backdropClipStyle = useAnimatedStyle(() => ({ top: Math.min(scrollY.value, 0) }));
  const backdropParallax = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.max(scrollY.value, 0) * 0.4 }],
  }));
  const stickyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [BACKDROP_HEIGHT - 70, BACKDROP_HEIGHT - 20], [0, 1], Extrapolation.CLAMP),
  }));
  const [stickyInteractive, setStickyInteractive] = useState(false);
  useAnimatedReaction(
    () => scrollY.value > BACKDROP_HEIGHT - 40,
    (isPast, wasPast) => {
      if (isPast !== wasPast) runOnJS(setStickyInteractive)(isPast);
    }
  );

  /** Colours for the words that lie on the artwork. */
  const ink = titleInk(theme, displayShow?.backdrop_path);

  if (isLoadingShow && !displayShow) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]}>
        <View style={styles.centered}>
          <ActivityIndicator color={c.accentInk} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  if (showError && !displayShow) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]}>
        <View style={styles.header}>
          <PressableScale
            onPress={() => goBack(router)}
            hitSlop={8}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft color={c.textPrimary} size={22} />
          </PressableScale>
        </View>
        <View style={styles.centered}>
          <GlassSurface radius={18} style={styles.errorCard}>
            <WifiOff color={c.textTertiary} size={32} strokeWidth={1.5} />
            <Text style={[styles.errorText, { color: c.textSecondary }]}>{showError ?? 'Show not found.'}</Text>
            <PressableScale style={[styles.retryButton, { backgroundColor: c.accentFill }]} onPress={loadShow}>
              <Text style={[styles.retryButtonText, { color: c.onAccent }]}>Retry</Text>
            </PressableScale>
          </GlassSurface>
        </View>
      </SafeAreaView>
    );
  }

  const seasonNumbers = Array.from({ length: Math.max(displayShow?.total_seasons || 0, 1) }, (_, i) => i + 1);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <Animated.ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
      >
        {/* Backdrop + floating header controls sit on top of a photo, not the
            app's own background — kept a fixed dark scrim/white icon set in
            both themes, same "caption on a photo" precedent as HeroCarousel
            and SearchResultCard's badges. Accent-colored active states still
            pull from the token (accentFill is identical in both themes). */}
        <View style={styles.backdropWrap}>
          {/* Pull down: the clip grows upward so the art stretches into the
              gap (iOS overscroll). Scroll up: the art drifts at 40% speed
              behind the content (parallax), clipped to its own box. */}
          <Animated.View style={[styles.backdropClip, backdropClipStyle]}>
            <Animated.View style={[StyleSheet.absoluteFill, backdropParallax]}>
              <Image
                source={displayShow?.backdrop_path ? { uri: `${BACKDROP_BASE_URL}${displayShow.backdrop_path}` } : undefined}
                style={[styles.backdrop, { backgroundColor: c.bgElevated }]}
                contentFit="cover"
                transition={200}
              />
            </Animated.View>
            {/* Top scrim for the white icons only; the bottom is left clear so
                the photo meets ArtworkWash's colour with no darkened step. */}
            <LinearGradient
              colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0)']}
              locations={[0, 0.5, 1]}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <View style={styles.headerFloating}>
            <PressableScale
              onPress={() => goBack(router)}
              hitSlop={8}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <ArrowLeft color="#FFFFFF" size={22} />
            </PressableScale>
            <View style={styles.headerActions}>
              <PressableScale
                onPress={() => router.push({ pathname: '/show/[id]/comments', params: { id: String(tmdbId), ...(displayShow && { title: displayShow.title }), ...(displayShow?.poster_path && { art: displayShow.poster_path }) } })}
                hitSlop={8}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Open comments"
              >
                <MessageCircle color="#FFFFFF" size={20} />
              </PressableScale>
              <PressableScale
                onPress={handleShare}
                hitSlop={8}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Share"
              >
                <Share2 color="#FFFFFF" size={20} />
              </PressableScale>
              <PressableScale
                onPress={() => setIsAddToListVisible(true)}
                hitSlop={8}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Add to List"
              >
                <ListPlus color="#FFFFFF" size={20} />
              </PressableScale>
              <PressableScale
                onPress={handleToggleFavorite}
                disabled={isTogglingFavorite}
                hitSlop={8}
                style={[styles.iconButton, isTogglingFavorite && styles.iconButtonBusy]}
                accessibilityRole="button"
                accessibilityLabel={isFavorite ? 'Remove favorite' : 'Add favorite'}
              >
                {isTogglingFavorite ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Heart
                    color={isFavorite ? c.accentFill : '#FFFFFF'}
                    fill={isFavorite ? c.accentFill : 'transparent'}
                    size={20}
                  />
                )}
              </PressableScale>
              {watchlistEntry && (
                <PressableScale
                  onPress={handleRemoveFromWatchlist}
                  disabled={isRemoving}
                  hitSlop={8}
                  style={[styles.iconButton, isRemoving && styles.iconButtonBusy]}
                  accessibilityRole="button"
                  accessibilityLabel="Remove from Watchlist"
                >
                  {isRemoving ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Trash2 color="#FFFFFF" size={20} />
                  )}
                </PressableScale>
              )}
            </View>
          </View>
        </View>

        {/* Ambient wash: the backdrop's colour carries on under the poster,
            progress, seasons and the first sections (after the photo so its
            blur band sits over the photo's edge; before the content). */}
        <ArtworkWash path={displayShow?.backdrop_path} artHeight={BACKDROP_HEIGHT} washHeight={340} />

        <View style={styles.heroRow}>
          <TitleShade path={displayShow?.backdrop_path} start={24} />
          <Animated.View entering={POSTER_ENTER}>
            <EditablePoster kind="show" id={tmdbId} original={displayShow?.poster_path ?? null}
              saved={!!watchlistEntry} style={styles.poster} />
          </Animated.View>
          <View style={styles.heroTextColumn}>
            <Text style={[styles.title, { color: ink.textPrimary }]} numberOfLines={3}>
              {displayShow?.title}
            </Text>
            <View style={styles.metaRow}>
              <Star color={ink.accentInk} size={13} fill={ink.accentInk} />
              <Text style={[styles.metaText, { color: ink.textSecondary }]}>{displayShow?.vote_average?.toFixed(1) || '0.0'}</Text>
              {displayShow?.status && displayShow.status !== ('UNKNOWN' as any) && (
                <>
                  <Text style={[styles.metaDot, { color: ink.textTertiary }]}>·</Text>
                  <Text style={[styles.metaText, { color: ink.textSecondary }]}>{STATUS_LABEL[displayShow.status]}</Text>
                </>
              )}
            </View>
            {displayShow?.first_air_date ? (
              <Text style={[styles.metaText, { color: ink.textSecondary }]}>{displayShow.first_air_date.slice(0, 4)}</Text>
            ) : null}

            {!Number.isNaN(tmdbId) && (
              <View style={styles.actionRow}>
                <PressableScale
                  style={[
                    styles.addBtn,
                    { backgroundColor: ink.accentDim, borderColor: ink.accentInk },
                    watchlistEntry && { backgroundColor: c.accentFill, borderColor: c.accentFill },
                  ]}
                  onPress={handleAddToWatchlist}
                  disabled={isAddingToWatchlist || !!watchlistEntry}
                  accessibilityRole="button"
                  accessibilityLabel={watchlistEntry ? 'In Watchlist' : 'Add to Watchlist'}
                >
                  {watchlistEntry ? (
                    <CheckCircle color={c.onAccent} size={15} strokeWidth={2.5} />
                  ) : (
                    <Plus color={ink.accentInk} size={15} strokeWidth={2.5} />
                  )}
                  <Text style={[styles.addBtnText, { color: ink.accentInk }, watchlistEntry && { color: c.onAccent }]}>
                    {watchlistEntry ? 'In Watchlist' : 'Add to Watchlist'}
                  </Text>
                </PressableScale>
                <TrailerButton trailerKey={show?.trailer_key} />
              </View>
            )}
          </View>
        </View>

        {(displayShow?.genres?.length ?? 0) > 0 && (
          <View style={styles.genreRow}>
            {displayShow?.genres.map((genre) => (
              <View key={genre} style={[styles.genreChip, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
                <Text style={[styles.genreChipText, { color: c.textSecondary }]}>{genre}</Text>
              </View>
            ))}
          </View>
        )}

        {watchlistEntry && <LastTime key={tmdbId} entry={watchlistEntry} />}
        {watchlistEntry && (
          <GlassSurface radius={16} style={styles.progressCard}>
            {/* The card picks up this show's own colours: a blurred copy of
                its artwork under the glass, instead of a flat grey card. */}
            {displayShow?.backdrop_path && (
              <Image
                source={{ uri: `${TINT_BASE_URL}${displayShow.backdrop_path}` }}
                blurRadius={20}
                contentFit="cover"
                cachePolicy="memory-disk"
                style={[styles.progressTint, { opacity: theme.name === 'dark' ? 0.4 : 0.28 }]}
              />
            )}
            <ProgressRing percentage={watchlistEntry.progress_percentage} size={52} strokeWidth={5} />
            <View style={styles.progressTextColumn}>
              <Text style={[styles.progressTitle, { color: c.textPrimary }]}>Your Progress</Text>
              <Text style={[styles.progressSubtitle, { color: c.textSecondary }]}>
                {watchlistEntry.watched_episode_count} of {watchlistEntry.aired_episode_count}{' '}
                aired episodes watched
              </Text>
            </View>
          </GlassSurface>
        )}

        {/* Rewatch (Phase 75.7) — only offered once every aired episode is
            already watched; never touches the progress card above, which
            always reflects the original watch-through regardless of
            whether a rewatch round is active. */}
        {watchlistEntry && watchlistEntry.progress_percentage >= 100 && (
          <GlassSurface radius={16} style={styles.rewatchCard}>
            {watchlistEntry.active_rewatch ? (
              <>
                <View style={styles.progressTextColumn}>
                  <Text style={[styles.progressTitle, { color: c.accentInk }]}>
                    Rewatching · Round {watchlistEntry.active_rewatch.round_number}
                  </Text>
                  <Text style={[styles.progressSubtitle, { color: c.textSecondary }]}>
                    {watchlistEntry.active_rewatch.watched_episode_count} of{' '}
                    {watchlistEntry.active_rewatch.aired_episode_count} episodes this round
                  </Text>
                </View>
                <PressableScale
                  onPress={handleStopRewatching}
                  disabled={isTogglingRewatch}
                  style={[styles.rewatchBtn, { borderColor: c.hairline, borderWidth: StyleSheet.hairlineWidth }]}
                  accessibilityRole="button"
                  accessibilityLabel="Stop rewatching"
                >
                  <Text style={[styles.rewatchBtnText, { color: c.textSecondary }]}>Stop rewatching</Text>
                </PressableScale>
              </>
            ) : (
              <>
                <View style={styles.progressTextColumn}>
                  <Text style={[styles.progressTitle, { color: c.textPrimary }]}>Watched it all</Text>
                  <Text style={[styles.progressSubtitle, { color: c.textSecondary }]}>
                    Start a rewatch to go through it again
                  </Text>
                </View>
                <PressableScale
                  onPress={handleStartRewatch}
                  disabled={isTogglingRewatch}
                  style={[styles.rewatchBtn, { backgroundColor: c.accentFill }]}
                  accessibilityRole="button"
                  accessibilityLabel="Rewatch"
                >
                  <RotateCcw color={c.onAccent} size={15} strokeWidth={2.25} />
                  <Text style={[styles.rewatchBtnText, { color: c.onAccent }]}>Rewatch</Text>
                </PressableScale>
              </>
            )}
          </GlassSurface>
        )}

        {!Number.isNaN(tmdbId) && (
          <View style={styles.section}>
            <RatingReviewCard
              mediaType="show"
              tmdbId={tmdbId}
              onSaved={setReviewSnackbarMessage}
              canReview={(watchlistEntry?.watched_episode_count ?? 0) > 0}
              share={displayShow ? { kind: 'show', title: displayShow.title, year: displayShow.first_air_date ? Number(displayShow.first_air_date.slice(0, 4)) : null, posterPath: displayShow.poster_path, backdropPath: displayShow.backdrop_path } : undefined}
            />
          </View>
        )}

        {displayShow?.overview ? <Text style={[styles.overview, { color: c.textSecondary }]}>{displayShow.overview}</Text> : null}

        {sectionError && (
          <View style={[styles.errorBanner, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}>
            <Text style={[styles.errorBannerText, { color: c.negative }]}>{sectionError}</Text>
          </View>
        )}

        {providers.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Where to Watch · {useDiscoverStore.getState().watchRegion}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
              {providers.map((provider, index) => (
                <ProviderBadge
                  key={`${provider.provider_id}-${index}`}
                  providerName={provider.provider_name}
                  logoPath={provider.logo_path}
                />
              ))}
            </ScrollView>
          </View>
        )}

        {show && <View style={{ marginTop: 20 }}><SeriesWatchCalculator key={show.tmdb_id} show={show} entry={watchlistEntry} /></View>}

        {displayShow?.total_seasons && displayShow.total_seasons > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Seasons</Text>
          <View style={styles.seasonList}>
            {seasonNumbers.map((seasonNumber) => {
              const progress = seasonProgress.get(seasonNumber);
              return (
                <SeasonCard
                  key={seasonNumber}
                  seasonNumber={seasonNumber}
                  showPosterPath={displayShow?.poster_path}
                  episodeCount={progress?.episodeCount}
                  watchedCount={progress?.watchedCount}
                  onPress={openSeason}
                  // Whole-season bulk toggle has no rewatch-aware counterpart
                  // (RewatchEpisodeToggleView is per-episode only) — while a
                  // round is active this is hidden in favor of the season
                  // screen's per-episode rewatch ticks.
                  onToggleWatched={watchlistEntry && !watchlistEntry.active_rewatch ? toggleSeason : undefined}
                  isTogglingWatched={togglingSeasonNumber === seasonNumber}
                />
              );
            })}
          </View>
        </View>
        ) : null}

        {cast.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Cast</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
              {cast.map((member) => (
                <CastCard
                  key={member.person_id}
                  name={member.name}
                  role={member.character}
                  profilePath={member.profile_path}
                  footnote={
                    member.episode_count
                      ? `${member.episode_count} episode${member.episode_count === 1 ? '' : 's'}`
                      : undefined
                  }
                />
              ))}
            </ScrollView>
          </View>
        )}

        {crew.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Crew</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
              {crew.map((member) => (
                <CastCard
                  key={`${member.person_id}-${member.job}`}
                  name={member.name}
                  role={member.job}
                  profilePath={member.profile_path}
                  footnote={member.department}
                />
              ))}
            </ScrollView>
          </View>
        )}

        {recommendations.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>You Might Also Like</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
              {recommendations.map((item) => (
                <TitlePeekPressable item={{ ...item, media_type: 'tv', release_date: item.first_air_date }}
                  key={item.tmdb_id}
                  style={styles.recCard}
                  onPress={() =>
                    router.push({
                      pathname: `/show/${item.tmdb_id}` as any,
                      params: {
                        title: item.title,
                        poster_path: item.poster_path ?? '',
                        backdrop_path: item.backdrop_path ?? '',
                        overview: item.overview ?? '',
                        vote_average: item.vote_average.toString(),
                      },
                    })
                  }
                >
                  <Image
                    source={item.poster_path ? { uri: `${REC_POSTER_BASE_URL}${item.poster_path}` } : undefined}
                    style={[styles.recPoster, { backgroundColor: c.bgElevated }]}
                    contentFit="cover"
                    transition={150}
                  />
                  <Text style={[styles.recTitle, { color: c.textSecondary }]} numberOfLines={2}>
                    {item.title}
                  </Text>
                </TitlePeekPressable>
              ))}
            </ScrollView>
          </View>
        )}
      </Animated.ScrollView>

      {/* Frosted title bar once the artwork has scrolled away (same pattern
          as movie/[id].tsx). Inert while invisible so it never eats taps on
          the backdrop buttons underneath. */}
      <Animated.View style={[styles.stickyHeader, stickyStyle]} pointerEvents={stickyInteractive ? 'auto' : 'none'}>
        <ProgressiveBlur tint={theme.blurTint} fill={c.glassFill} bg={c.bg} active={stickyInteractive} />
        <SafeAreaView edges={['top']} style={styles.stickyRow}>
          <PressableScale
            onPress={() => goBack(router)}
            hitSlop={8}
            style={[styles.stickyBack, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft color={c.textPrimary} size={20} />
          </PressableScale>
          <Text style={[styles.stickyTitle, { color: c.textPrimary }]} numberOfLines={1}>
            {displayShow?.title}
          </Text>
          <View style={styles.stickyBack} />
        </SafeAreaView>
      </Animated.View>

      <CascadeModal
        visible={catchup.visible}
        showTitle={catchup.showTitle}
        episodeLabel={catchup.episodeLabel}
        previousCount={catchup.previousCount}
        onConfirm={catchup.confirm}
        onCancel={catchup.cancel}
        onDismiss={catchup.dismiss}
        onNeverForThisShow={catchup.neverForShow}
      />

      <Snackbar
        thumb={displayShow?.poster_path}
        visible={catchup.undoVisible}
        message={`Marked ${catchup.undoCount} episode${catchup.undoCount !== 1 ? 's' : ''} watched`}
        actionLabel="UNDO"
        onAction={catchup.performUndo}
        onDismiss={catchup.dismissUndo}
      />

      <Snackbar
        thumb={displayShow?.poster_path}
        visible={removeSnackbarVisible && !catchup.undoVisible}
        message="Removed from Watchlist"
        actionLabel="UNDO"
        onAction={handleUndoRemove}
        onDismiss={() => setRemoveSnackbarVisible(false)}
      />

      <Snackbar
        thumb={displayShow?.poster_path}
        visible={addedSnackbarVisible && !catchup.undoVisible && !removeSnackbarVisible}
        message="Added to Watchlist"
        onDismiss={() => setAddedSnackbarVisible(false)}
      />

      <Snackbar
        thumb={displayShow?.poster_path}
        visible={!!reviewSnackbarMessage && !catchup.undoVisible && !removeSnackbarVisible && !addedSnackbarVisible}
        message={reviewSnackbarMessage ?? ''}
        onDismiss={() => setReviewSnackbarMessage(null)}
      />

      <AddToListSheet
        visible={isAddToListVisible}
        onClose={() => setIsAddToListVisible(false)}
        mediaType="tv"
        tmdbId={tmdbId}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 48 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 32,
  },
  header: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  backdropWrap: {
    height: BACKDROP_HEIGHT,
    width: '100%',
  },
  backdropClip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  progressTint: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
  },
  stickyHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  stickyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 6,
  },
  stickyBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginHorizontal: 8,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  // Photo-caption overlay — fixed dark scrim over the backdrop photo,
  // theme-invariant by design (see comment at the call site).
  headerFloating: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  // Floating icon buttons over the backdrop photo — fixed dark circle +
  // white icons for legibility against an arbitrary photo, theme-invariant.
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Visible in-flight state — `disabled` alone gave zero visual feedback,
  // so a tap that was genuinely working (just waiting on a slow/cold
  // backend) looked identical to a dead button.
  iconButtonBusy: {
    opacity: 0.55,
  },
  heroRow: {
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 20,
    marginTop: -48,
  },
  poster: {
    width: 100,
    height: 150,
    borderRadius: 14,
    borderWidth: 2,
  },
  heroTextColumn: {
    flex: 1,
    // flex-start + paddingTop matching |heroRow.marginTop| — not flex-end.
    // Bottom-anchoring let a tall content stack (3-line title + meta row)
    // spill its TOP upward into the backdrop's photo/gradient, illegible
    // in light theme. Top-anchoring below the backdrop's edge means it can
    // never overlap the photo regardless of content height.
    justifyContent: 'flex-start',
    gap: 6,
    paddingBottom: 4,
    paddingTop: 48,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
  },
  metaDot: {
    fontSize: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
  },
  addBtnText: { fontSize: 12, fontWeight: '700' },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 20,
    marginTop: 12,
  },
  genreChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  genreChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  progressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 20,
    marginTop: 16,
    padding: 14,
  },
  progressTextColumn: {
    flex: 1,
    gap: 2,
  },
  progressTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  progressSubtitle: {
    fontSize: 12,
  },
  rewatchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 20,
    marginTop: 10,
    padding: 14,
  },
  rewatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  rewatchBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  overview: {
    fontSize: 13,
    lineHeight: 20,
    paddingHorizontal: 20,
    marginTop: 16,
  },
  section: {
    marginTop: 24,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: 20,
  },
  seasonList: {
    paddingHorizontal: 20,
    gap: 10,
  },
  horizontalList: {
    paddingHorizontal: 20,
    gap: 10,
  },
  recCard: {
    width: 110,
    gap: 6,
  },
  recPoster: {
    width: 110,
    height: 165,
    borderRadius: 12,
  },
  recTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  errorCard: {
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 28,
    paddingVertical: 32,
    width: '100%',
  },
  errorBanner: {
    marginHorizontal: 20,
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorBannerText: {
    fontSize: 12,
  },
  retryButton: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
