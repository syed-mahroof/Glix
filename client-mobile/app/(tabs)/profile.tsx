// client-mobile/app/(tabs)/profile.tsx
// Phase 5: Full Profile Hub — User header, social stats bar, watch stats,
// Shows/Movies navigation, Data Migration section, badges & insights.
// Phase 12: theme-aware (light/dark), dead-weight audit fixes applied —
// removed the redundant header Search button (search lives in Discover)
// and the dead "Create a New List" row (onPress={() => {}}, no backing
// feature); collapsed the social bar from 4 cells to the 2 that are real
// (Shows/Movies) — Following/Followers were hard-coded 0s with a TODO,
// no social graph exists yet.
// Phase 74: the social graph shipped (core/social_views.py) — the bar is
// back to 4 cells (Shows/Movies/Followers/Following). Resync moved off the
// bar's own press (a tap on "Followers" resyncing watch-time stats was a
// surprising side effect) onto the watch-time card below, which already had
// the RefreshCw hint and is the card whose numbers actually drift.

import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import {
  BarChart2,
  ChevronRight,
  Download,
  Film,
  ListChecks,
  NotebookPen,
  Settings,
  Star,
  Trophy,
  Tv2,
  Upload,
  Users,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AvatarPickerModal from '../../components/AvatarPickerModal';
import EditProfileSheet from '../../components/EditProfileSheet';
import GlassSurface from '../../components/GlassSurface';
import PressableScale from '../../components/PressableScale';
import { ProgressRing } from '../../components/ProgressRing';
import Snackbar from '../../components/Snackbar';
import { isAnimeByGenresAndLanguage, isAnimeByGenreStringAndLanguage } from '../../lib/anime';
import { BADGE_META } from '../../lib/badges';
import {
  exportGlixData,
  importTVTimeData,
  pollImportJob,
  type ImportResult,
} from '../../lib/migration';
import { useAppTheme } from '../../lib/theme';
import { monoLabelStyle, monoValueStyle } from '../../lib/typography';
import { useListsStore } from '../../store/listsStore';
import { useWatchStore } from '../../store/watchStore';
import HaloGlow from '../../components/HaloGlow';
import ToriiIcon from '../../components/ToriiIcon';
import EndCreditsBanner from '../../components/EndCreditsBanner';

export default function ProfileScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const profile = useWatchStore((state) => state.profile);
  const isLoadingProfile = useWatchStore((state) => state.isLoadingProfile);
  const fetchProfile = useWatchStore((state) => state.fetchProfile);
  const fetchWatchlist = useWatchStore((state) => state.fetchWatchlist);
  const fetchMovieWatchlist = useWatchStore((state) => state.fetchMovieWatchlist);
  const updateProfilePicture = useWatchStore((state) => state.updateProfilePicture);
  const updateUsername = useWatchStore((state) => state.updateUsername);
  const resyncStats = useWatchStore((state) => state.resyncStats);
  const isResyncingStats = useWatchStore((state) => state.isResyncingStats);
  const watchlist = useWatchStore((state) => state.watchlist);
  const movieWatchlist = useWatchStore((state) => state.movieWatchlist);
  const analyticsDirtyAt = useWatchStore((state) => state.analyticsDirtyAt);
  const lists = useListsStore((state) => state.lists);
  const fetchLists = useListsStore((state) => state.fetchLists);

  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [avatarPickerVisible, setAvatarPickerVisible] = useState(false);
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  const [syncSnackbarVisible, setSyncSnackbarVisible] = useState(false);
  // Live job state while an import runs, driving the ProgressRing.
  // Null whenever no import is in flight.
  const [importJob, setImportJob] = useState<ImportResult | null>(null);
  const [importModal, setImportModal] = useState<{
    visible: boolean;
    type: 'success' | 'error';
    title: string;
    message: string;
    stats?: { shows: number; movies: number; episodes: number; errors: number };
    // The backend already computes exactly why each skipped item failed
    // (ImportJobSerializer's `errors`, e.g. "Show not found on TMDB: 'X'")
    // — previously only the bare count above was ever rendered, so seeing
    // *which* titles were skipped and *why* meant digging through backend
    // logs. Capped for modal readability; the backend itself caps the full
    // list at 50 (IMPORT_ERROR_CAP).
    errorMessages?: string[];
  }>({ visible: false, type: 'success', title: '', message: '' });

  const MAX_VISIBLE_IMPORT_ERRORS = 6;

  // Phase 65: was a mount-only useEffect — profile.tsx is itself a bottom
  // tab, and switching tabs doesn't unmount it (React Navigation keeps tab
  // screens mounted/frozen), so watching something on another tab and
  // switching back here never re-fetched. Same staleness class Phase 56
  // fixed for Watch History and Phase 60 fixed for Analytics — this exact
  // screen (the Profile Hub itself, not just Analytics one hop further in)
  // was the one still missing it.
  //
  // watchlist/movieWatchlist refetch alongside profile so "My Shows"/"My
  // Movies" can't sit on a stale cached count while Analytics (which
  // refetches its own totals on every focus) shows a fresher number for the
  // same underlying data — toggling a show's watch state on another tab and
  // tabbing back here previously could show two different counts for what
  // should be identical totals.
  // Phase 75.8: that refetch fired unconditionally on every single focus —
  // switching tabs back and forth re-ran all 4 requests each time even when
  // nothing had changed. Skipped now unless either >60s has passed since
  // the last fetch, or analyticsDirtyAt (bumped by fetchProfile — see its
  // own comment) has moved since this effect last actually ran, i.e. a real
  // watch mutation happened somewhere in the meantime.
  //
  // CRASH FIX (2026-08-03, "profile won't open, app freezes then closes"):
  // as shipped, that guard fed itself. `analyticsDirtyAt` was a dependency
  // of this useCallback, and fetchProfile() *synchronously* bumps
  // analyticsDirtyAt as its very first statement (watchStore.ts) — so:
  // focus -> fetch -> bump -> new callback identity -> useFocusEffect
  // re-runs -> hasNewActivity is true again (lastSeen was recorded from the
  // pre-bump value) -> fetch -> bump -> ... with nothing to terminate it.
  // lastProfileFetchedAtRef couldn't stop it because hasNewActivity is
  // OR'd past the staleness check. Each turn of the loop fired 4 requests
  // and the loop only iterated as fast as this (render-heavy) screen could
  // re-render, so it saturated the JS thread and the network queue, tripped
  // the backend's 120/min throttle, and starved every other screen's
  // in-flight request — which is why Discover sat on a spinner forever too,
  // and why the OS eventually killed the app.
  //
  // Two independent changes, either of which alone breaks the cycle:
  //  1. analyticsDirtyAt is no longer a reactive dependency. It never needed
  //     to be — this is a *focus* effect, and the only question it asks is
  //     "did anything change while I was away", which is answered by reading
  //     the store once at focus time. lastSeen is then recorded *after*
  //     fetchProfile() has already bumped it, so this screen's own refresh
  //     can never be mistaken for someone else's watch mutation.
  //  2. A hard minimum interval below, which caps re-entry from any future
  //     source regardless of how the dirty flag is reasoned about.
  const lastProfileFetchedAtRef = useRef(0);
  const lastSeenProfileDirtyAtRef = useRef(analyticsDirtyAt);
  const PROFILE_STALE_AFTER_MS = 60_000;
  const PROFILE_MIN_REFETCH_MS = 2_000;

  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastProfileFetchedAtRef.current < PROFILE_MIN_REFETCH_MS) return;

      const dirtyAt = useWatchStore.getState().analyticsDirtyAt;
      const isStale = now - lastProfileFetchedAtRef.current > PROFILE_STALE_AFTER_MS;
      const hasNewActivity = dirtyAt !== lastSeenProfileDirtyAtRef.current;
      if (!isStale && !hasNewActivity) return;

      lastProfileFetchedAtRef.current = now;
      fetchProfile();
      fetchWatchlist();
      fetchMovieWatchlist();
      fetchLists();
      // Read back *after* fetchProfile()'s own synchronous bump, so the next
      // focus compares against a value this screen already accounted for.
      lastSeenProfileDirtyAtRef.current = useWatchStore.getState().analyticsDirtyAt;
    }, [fetchProfile, fetchWatchlist, fetchMovieWatchlist, fetchLists])
  );

  const initials = useMemo(() => {
    if (!profile?.username) return '?';
    return profile.username.slice(0, 2).toUpperCase();
  }, [profile?.username]);

  // Computed watch stats. Anime shows/movies (Phase 75.2) now have their
  // own My Anime section below and are excluded from both these counts and
  // from My Shows/My Movies themselves — must stay in sync with the same
  // exclusion in profile/shows.tsx and profile/movies.tsx or the badges on
  // this screen would disagree with what those screens actually list.
  const allShowEntries = useMemo(
    () => [
      ...watchlist.to_watch.results,
      ...watchlist.up_to_date.results,
      ...watchlist.archived.results,
    ],
    [watchlist]
  );
  const allMovieItems = useMemo(
    () => [...movieWatchlist.watch_next, ...movieWatchlist.watched],
    [movieWatchlist]
  );

  const totalShows = useMemo(
    () =>
      allShowEntries.filter(
        (e) => !isAnimeByGenresAndLanguage(e.show.genres, e.show.original_language)
      ).length,
    [allShowEntries]
  );

  // Total tracked movies — must match the "My Movies" row's count badge
  // below (watch_next + watched). A prior version of this stat counted only
  // *watched* movies, which visibly disagreed with the row badge on the
  // same screen (e.g. "1" here vs "4" on "My Movies") — the same
  // inconsistency `totalShows` avoids by counting every tracked show, not
  // just finished ones.
  const totalMovies = useMemo(
    () =>
      allMovieItems.filter(
        (item) => !isAnimeByGenreStringAndLanguage(item.movie.genres_string, item.movie.original_language)
      ).length,
    [allMovieItems]
  );

  const totalAnime = useMemo(() => {
    const animeShows = allShowEntries.filter((e) =>
      isAnimeByGenresAndLanguage(e.show.genres, e.show.original_language)
    ).length;
    const animeMovies = allMovieItems.filter((item) =>
      isAnimeByGenreStringAndLanguage(item.movie.genres_string, item.movie.original_language)
    ).length;
    return animeShows + animeMovies;
  }, [allShowEntries, allMovieItems]);

  // Time display — derived client-side straight from total_time_watched
  // (Phase 65 root-cause fix), not from the separate watched_days/
  // watched_hours/watched_minutes fields the backend also serializes.
  // Root cause: every toggle/bulk-toggle/movie-toggle action in
  // watchStore.ts keeps total_time_watched itself correctly in sync, both
  // optimistically and via the authoritative response reconcile (verified
  // — Phase 60's audit of this was accurate) — but none of those response
  // payloads include watched_days/watched_hours/watched_minutes (the
  // per-toggle endpoints only ever return total_time_watched; only the
  // full GET /profile/ fetch returns the other three), so those fields
  // silently froze at whatever fetchProfile() last returned and never
  // moved again until the next full refetch, no matter how many episodes
  // got marked watched in between. Backend formula (serializers.py
  // get_watched_days/_hours/_minutes) is 1440 min/day, 60 min/hour —
  // mirrored exactly here so this can never drift from the one field that
  // actually does stay fresh.
  const watchedMinutesTotal = profile?.total_time_watched ?? 0;
  const watchedDaysTotal = Math.floor(watchedMinutesTotal / 1440);
  const watchedHours = Math.floor((watchedMinutesTotal % 1440) / 60);
  const watchedMinutes = watchedMinutesTotal % 60;
  const watchedMonths = Math.floor(watchedDaysTotal / 30);
  const remainderDays = watchedDaysTotal % 30;

  // ── Import handler ──────────────────────────────────────────────────────────
  // The POST only enqueues; resolving a full export against TMDB takes
  // minutes on a worker, so this polls the job to completion and lets the
  // ProgressRing track it rather than blocking on one long request.
  const handleImport = useCallback(async () => {
    setIsImporting(true);
    setImportJob(null);
    try {
      const handle = await importTVTimeData();
      if (!handle) {
        return; // User cancelled the picker
      }

      const job = await pollImportJob(handle.job_id, setImportJob);

      if (job.status === 'FAILED') {
        setImportModal({
          visible: true,
          type: 'error',
          title: 'Import Failed',
          message:
            job.detail || 'The import could not be completed. Please try again.',
          errorMessages: job.errors?.length ? job.errors : undefined,
        });
        return;
      }

      setImportModal({
        visible: true,
        type: 'success',
        title: 'Import Complete',
        message: `${job.episodes_marked} episodes marked as watched, with their original watch dates.`,
        stats: {
          shows: job.shows_imported,
          movies: job.movies_imported,
          episodes: job.episodes_marked,
          errors: job.shows_skipped + job.movies_skipped,
        },
        errorMessages: job.errors?.length ? job.errors : undefined,
      });

      // Repopulate the UI so imported data is visible immediately rather
      // than after an app restart. Watchlist and movies are what the
      // import actually wrote; profile carries the recomputed
      // total_time_watched and badges.
      await Promise.all([fetchProfile(), fetchWatchlist(), fetchMovieWatchlist()]);
    } catch (err: any) {
      setImportModal({
        visible: true,
        type: 'error',
        title: 'Import Failed',
        message: err?.message ?? 'An unexpected error occurred while reading or processing the file.',
      });
      // The error above can be purely a dropped poll request — the backend
      // import keeps running/completing on its own regardless of whether
      // this client is still listening (see pollImportJob's docstring).
      // Refetch anyway so a real completion shows up instead of the
      // screen being stuck on stale/zeroed counts that look like data loss.
      // Best-effort: swallow errors, this is a courtesy refresh, not the
      // primary error path.
      Promise.all([fetchProfile(), fetchWatchlist(), fetchMovieWatchlist()]).catch(() => {});
    } finally {
      setIsImporting(false);
      setImportJob(null);
    }
  }, [fetchProfile, fetchWatchlist, fetchMovieWatchlist]);

  // ── Export handler ──────────────────────────────────────────────────────────
  const handleExport = useCallback(async () => {
    setIsExporting(true);
    try {
      await exportGlixData();
    } catch (err: any) {
      Alert.alert('Export Failed', err?.message ?? 'An unexpected error occurred.');
    } finally {
      setIsExporting(false);
    }
  }, []);

  // ── Avatar picker ────────────────────────────────────────────────────────
  const handleSelectAvatar = useCallback(
    async (url: string) => {
      setAvatarPickerVisible(false);
      const ok = await updateProfilePicture(url);
      if (!ok) {
        Alert.alert('Update Failed', 'Could not save your new avatar. Please try again.');
      }
    },
    [updateProfilePicture]
  );

  // ── Stats resync ─────────────────────────────────────────────────────────
  // total_time_watched is an incrementally-maintained counter — correct in
  // the common case, but with no built-in way to notice or correct drift.
  // Shows/Movies counts can't actually drift (they're a plain length of the
  // already-fetched arrays), but a full re-fetch is included anyway so one
  // tap is a genuine "re-derive everything from source data right now", not
  // just the one field that could theoretically be wrong. Small utility
  // action, not a celebration moment — a brief Snackbar, not a modal.
  const handleResyncStats = useCallback(async () => {
    if (isResyncingStats) return;
    const [ok] = await Promise.all([resyncStats(), fetchWatchlist(), fetchMovieWatchlist()]);
    if (ok) {
      setSyncSnackbarVisible(true);
    } else {
      Alert.alert('Sync Failed', 'Could not refresh your stats. Please try again.');
    }
  }, [isResyncingStats, resyncStats, fetchWatchlist, fetchMovieWatchlist]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* ── Top Header Row ──────────────────────────────────────────────── */}
        <View style={styles.headerRow}>
          <Text style={[styles.headerTitle, { color: c.textPrimary }]}>Profile</Text>
          <View style={styles.headerActions}>
            <PressableScale
              onPress={() => router.push('/community')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Open community"
            >
              <Users color={c.textPrimary} size={22} />
            </PressableScale>
            <PressableScale
              onPress={() => router.push('/settings')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Open settings"
            >
              <Settings color={c.textPrimary} size={22} />
            </PressableScale>
          </View>
        </View>

        {/* ── Avatar + Name + Edit ─────────────────────────────────────────── */}
        <View style={styles.avatarBlock}>
          <PressableScale onPress={() => setAvatarPickerVisible(true)}>
            {profile?.profile_picture ? (
              <Image
                source={{ uri: profile.profile_picture }}
                style={[styles.avatar, { borderColor: c.accentInk }]}
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: c.glassFill, borderColor: c.accentInk }]}>
                <Text style={[styles.avatarInitials, { color: c.accentInk }]}>{initials}</Text>
              </View>
            )}
          </PressableScale>
          <Text style={[styles.username, { color: c.textPrimary }]}>
            {profile?.username ?? (isLoadingProfile ? 'Loading…' : 'Guest')}
          </Text>
          {profile?.email ? <Text style={[styles.email, { color: c.textSecondary }]}>{profile.email}</Text> : null}
          <PressableScale style={[styles.editBtn, { borderColor: c.hairline }]} onPress={() => setEditProfileVisible(true)}>
            <Text style={[styles.editBtnText, { color: c.textSecondary }]}>EDIT</Text>
          </PressableScale>
        </View>

        {/* ── Social Stats Bar — Shows | Movies | Followers | Following ─────── */}
        <GlassSurface radius={16} style={styles.socialBar}>
          <PressableScale style={styles.socialItem} onPress={() => router.push('/profile/shows' as any)}>
            <Text style={[styles.socialCount, monoValueStyle, { color: c.textPrimary }]}>{totalShows}</Text>
            <Text style={[styles.socialLabel, monoLabelStyle, { color: c.textSecondary }]}>Shows</Text>
          </PressableScale>
          <View style={[styles.socialDivider, { backgroundColor: c.hairline }]} />
          <PressableScale style={styles.socialItem} onPress={() => router.push('/profile/movies' as any)}>
            <Text style={[styles.socialCount, monoValueStyle, { color: c.textPrimary }]}>{totalMovies}</Text>
            <Text style={[styles.socialLabel, monoLabelStyle, { color: c.textSecondary }]}>Movies</Text>
          </PressableScale>
          <View style={[styles.socialDivider, { backgroundColor: c.hairline }]} />
          <PressableScale
            style={styles.socialItem}
            onPress={() => profile?.username && router.push(`/user/${profile.username}/connections?tab=followers` as any)}
          >
            <Text style={[styles.socialCount, monoValueStyle, { color: c.textPrimary }]}>{profile?.follower_count ?? 0}</Text>
            <Text style={[styles.socialLabel, monoLabelStyle, { color: c.textSecondary }]}>Followers</Text>
          </PressableScale>
          <View style={[styles.socialDivider, { backgroundColor: c.hairline }]} />
          <PressableScale
            style={styles.socialItem}
            onPress={() => profile?.username && router.push(`/user/${profile.username}/connections?tab=following` as any)}
          >
            <Text style={[styles.socialCount, monoValueStyle, { color: c.textPrimary }]}>{profile?.following_count ?? 0}</Text>
            <Text style={[styles.socialLabel, monoLabelStyle, { color: c.textSecondary }]}>Following</Text>
          </PressableScale>
        </GlassSurface>

        {/* ── Watch Time Stats Card — tap to resync from source data ────────── */}
        <PressableScale onPress={handleResyncStats} disabled={isResyncingStats}>
          <GlassSurface radius={18} style={[styles.statsCard, { borderColor: c.accentDim }, isResyncingStats && styles.syncingCard]}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, monoValueStyle, { color: c.accentInk }]}>{watchedMonths}</Text>
              <Text style={[styles.statLabel, monoLabelStyle, { color: c.textSecondary }]}>Months</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: c.accentDim }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, monoValueStyle, { color: c.accentInk }]}>{remainderDays}</Text>
              <Text style={[styles.statLabel, monoLabelStyle, { color: c.textSecondary }]}>Days</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: c.accentDim }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, monoValueStyle, { color: c.accentInk }]}>{watchedHours}</Text>
              <Text style={[styles.statLabel, monoLabelStyle, { color: c.textSecondary }]}>Hours</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: c.accentDim }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, monoValueStyle, { color: c.accentInk }]}>{watchedMinutes}</Text>
              <Text style={[styles.statLabel, monoLabelStyle, { color: c.textSecondary }]}>Mins</Text>
            </View>
            {isResyncingStats ? (
              <View style={styles.syncOverlay} pointerEvents="none">
                <ActivityIndicator color={c.accentInk} size="small" />
              </View>
            ) : (
              <View style={styles.syncHint} pointerEvents="none">
                <RefreshCw color={c.textTertiary} size={11} strokeWidth={2} />
              </View>
            )}
          </GlassSurface>
        </PressableScale>

        {/* ── Shows Section ─────────────────────────────────────────────────── */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Shows</Text>
        <PressableScale onPress={() => router.push('/profile/shows' as any)}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <Tv2 color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>My Shows</Text>
              <View style={[styles.countBadge, { backgroundColor: c.accentDim, borderColor: c.accentDim }]}>
                <Text style={[styles.countBadgeText, monoValueStyle, { color: c.accentInk }]}>{totalShows}</Text>
              </View>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>

        {/* ── Movies Section ────────────────────────────────────────────────── */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Movies</Text>
        <PressableScale onPress={() => router.push('/profile/movies' as any)}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <Film color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>My Movies</Text>
              <View style={[styles.countBadge, { backgroundColor: c.accentDim, borderColor: c.accentDim }]}>
                <Text style={[styles.countBadgeText, monoValueStyle, { color: c.accentInk }]}>{totalMovies}</Text>
              </View>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>

        {/* ── Anime Section ─────────────────────────────────────────────────── */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Anime</Text>
        <PressableScale onPress={() => router.push('/profile/anime' as any)}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <ToriiIcon color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>My Anime</Text>
              <View style={[styles.countBadge, { backgroundColor: c.accentDim, borderColor: c.accentDim }]}>
                <Text style={[styles.countBadgeText, monoValueStyle, { color: c.accentInk }]}>{totalAnime}</Text>
              </View>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>

        {/* ── Lists ─────────────────────────────────────────────────────────── */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Lists</Text>
        <PressableScale onPress={() => router.push('/lists' as any)}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <ListChecks color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>My Lists</Text>
              <View style={[styles.countBadge, { backgroundColor: c.accentDim, borderColor: c.accentDim }]}>
                <Text style={[styles.countBadgeText, monoValueStyle, { color: c.accentInk }]}>{lists.length}</Text>
              </View>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>

        {/* ── Badges ────────────────────────────────────────────────────────── */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Badges</Text>
          <PressableScale onPress={() => router.push('/achievements')} hitSlop={8}>
            <Text style={[styles.seeAll, { color: c.accentInk }]}>See all</Text>
          </PressableScale>
        </View>
        {profile?.earned_badges && profile.earned_badges.length > 0 ? (
          <View style={styles.badgeGrid}>
            {profile.earned_badges.slice(0, 6).map((badgeSlug) => {
              const meta = BADGE_META[badgeSlug] ?? { label: badgeSlug, icon: Trophy, description: '' };
              const BadgeIcon = meta.icon;
              return (
                <GlassSurface key={badgeSlug} radius={14} style={styles.badgeCard}>
                  <View style={[styles.badgeIconCircle, { backgroundColor: c.accentDim }]}>
                    <BadgeIcon color={c.accentInk} size={22} strokeWidth={1.75} />
                  </View>
                  <Text style={[styles.badgeLabel, { color: c.textSecondary }]} numberOfLines={2}>
                    {meta.label}
                  </Text>
                </GlassSurface>
              );
            })}
          </View>
        ) : (
          <GlassSurface radius={14} style={styles.emptyBadges}>
            <Text style={[styles.emptyBadgesText, { color: c.textSecondary }]}>
              No badges yet. Watch episodes to start unlocking achievements.
            </Text>
          </GlassSurface>
        )}

        {/* ── Insights ──────────────────────────────────────────────────────── */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Insights</Text>
        <PressableScale onPress={() => router.push('/analytics')}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <BarChart2 color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>Analytics</Text>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>
        <PressableScale onPress={() => router.push('/achievements')}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <Trophy color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>Achievements</Text>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>
        {/* In End Credits season this row becomes the End Credits card. */}
        <EndCreditsBanner variant="profile" fallback={
          <PressableScale onPress={() => router.push('/year-review')}>
            <GlassSurface radius={14} style={styles.settingsRow}>
              <View style={styles.rowLeft}>
                <Star color={c.accentInk} size={18} strokeWidth={1.75} />
                <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>Year in Review</Text>
              </View>
              <ChevronRight color={c.textTertiary} size={18} />
            </GlassSurface>
          </PressableScale>
        } />
        <PressableScale onPress={() => router.push('/profile/reviews' as any)}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <NotebookPen color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>My Reviews</Text>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>

        {/* ── Data & Migration ──────────────────────────────────────────────── */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Data & Migration</Text>
        <GlassSurface radius={18} style={styles.migrationCard}>
          <View style={styles.migrationCardHeader}>
            <Text style={[styles.migrationCardTitle, { color: c.textPrimary }]}>Your Data</Text>
            <Text style={[styles.migrationCardSubtitle, { color: c.textSecondary }]}>
              Bring in your watch history from TV Time, or save a backup of your own.
            </Text>
          </View>

          {/* Import button */}
          <PressableScale
            style={[
              styles.migrationBtn,
              { backgroundColor: c.accentFill, borderColor: c.accentFill },
              isImporting && styles.migrationBtnLoading,
            ]}
            onPress={handleImport}
            disabled={isImporting || isExporting}
          >
            {isImporting ? (
              // Once the worker reports a total we can show real progress;
              // until then (upload + enqueue) there is nothing to measure,
              // so fall back to the indeterminate spinner.
              importJob && importJob.total > 0 ? (
                <ProgressRing
                  percentage={importJob.progress * 100}
                  size={18}
                  strokeWidth={2.5}
                  color={c.onAccent}
                  trackColor={c.onAccentTrack}
                  showLabel={false}
                />
              ) : (
                <ActivityIndicator color={c.onAccent} size="small" />
              )
            ) : (
              <Upload color={c.onAccent} size={16} strokeWidth={2.5} />
            )}
            <Text style={[styles.migrationBtnTextDark, { color: c.onAccent }]}>
              {!isImporting
                ? 'Import from TV Time'
                : importJob && importJob.total > 0
                  ? `Importing ${importJob.processed}/${importJob.total}…`
                  : 'Importing…'}
            </Text>
          </PressableScale>

          {/* Export button */}
          <PressableScale
            style={[
              styles.migrationBtn,
              { backgroundColor: 'transparent', borderColor: c.accentDim },
              isExporting && styles.migrationBtnLoading,
            ]}
            onPress={handleExport}
            disabled={isImporting || isExporting}
          >
            {isExporting ? (
              <ActivityIndicator color={c.accentInk} size="small" />
            ) : (
              <Download color={c.accentInk} size={16} strokeWidth={2} />
            )}
            <Text style={[styles.migrationBtnTextLight, { color: c.accentInk }]}>
              {isExporting ? 'Exporting…' : 'Back Up My Data'}
            </Text>
          </PressableScale>
        </GlassSurface>

        {/* ── More ──────────────────────────────────────────────────────────── */}
        {/* Only Community lives here — App Settings was removed (Phase 74),
            it duplicated the header gear (see headerActions above). */}
        <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>More</Text>
        <PressableScale onPress={() => router.push('/community')}>
          <GlassSurface radius={14} style={styles.settingsRow}>
            <View style={styles.rowLeft}>
              <Users color={c.accentInk} size={18} strokeWidth={1.75} />
              <Text style={[styles.settingsRowText, { color: c.textPrimary }]}>Community</Text>
            </View>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </PressableScale>

      </ScrollView>

      <AvatarPickerModal
        visible={avatarPickerVisible}
        currentAvatar={profile?.profile_picture ?? null}
        onClose={() => setAvatarPickerVisible(false)}
        onSelect={handleSelectAvatar}
      />

      <EditProfileSheet
        visible={editProfileVisible}
        username={profile?.username ?? ''}
        avatarUrl={profile?.profile_picture ?? null}
        avatarInitials={initials}
        onClose={() => setEditProfileVisible(false)}
        onChangePhoto={() => {
          setEditProfileVisible(false);
          setAvatarPickerVisible(true);
        }}
        onSaveUsername={updateUsername}
      />

      <Snackbar
        visible={syncSnackbarVisible}
        message="Stats synced."
        onDismiss={() => setSyncSnackbarVisible(false)}
        durationMs={2000}
      />

      {/* ── Custom Import Result Modal ────────────────────────────────────── */}
      <Modal visible={importModal.visible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: c.bgElevated, borderColor: c.hairline }]}>
            <View style={[styles.modalIconContainer, { backgroundColor: c.accentDim }]}>
              {importModal.type === 'success' ? (
                <CheckCircle color={c.accentInk} size={48} strokeWidth={1.5} />
              ) : (
                <XCircle color={c.negative} size={48} strokeWidth={1.5} />
              )}
            </View>
            <Text style={[styles.modalTitle, { color: c.textPrimary }]}>{importModal.title}</Text>
            <Text style={[styles.modalMessage, { color: c.textSecondary }]}>{importModal.message}</Text>

            {importModal.type === 'success' && importModal.stats && (
              <View style={[styles.modalStatsBox, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
                <View style={styles.modalStatRow}>
                  <Text style={[styles.modalStatLabel, { color: c.textSecondary }]}>Shows Imported</Text>
                  <Text style={[styles.modalStatValue, { color: c.textPrimary }]}>{importModal.stats.shows}</Text>
                </View>
                <View style={styles.modalStatRow}>
                  <Text style={[styles.modalStatLabel, { color: c.textSecondary }]}>Movies Imported</Text>
                  <Text style={[styles.modalStatValue, { color: c.textPrimary }]}>{importModal.stats.movies}</Text>
                </View>
                <View style={styles.modalStatRow}>
                  <Text style={[styles.modalStatLabel, { color: c.textSecondary }]}>Episodes Marked</Text>
                  <Text style={[styles.modalStatValue, { color: c.accentInk }]}>{importModal.stats.episodes}</Text>
                </View>
                {importModal.stats.errors > 0 && (
                  <View style={[styles.modalStatRow, { marginTop: 12, borderTopWidth: 1, borderTopColor: c.hairline, paddingTop: 12 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <AlertTriangle color={c.negative} size={16} />
                      <Text style={[styles.modalStatLabel, { color: c.negative }]}>Skipped / Not Found</Text>
                    </View>
                    <Text style={[styles.modalStatValue, { color: c.negative }]}>{importModal.stats.errors}</Text>
                  </View>
                )}
              </View>
            )}

            {importModal.errorMessages && importModal.errorMessages.length > 0 && (
              <View style={[styles.modalStatsBox, { backgroundColor: c.glassFill, borderColor: c.hairline, alignItems: 'flex-start' }]}>
                {importModal.errorMessages.slice(0, MAX_VISIBLE_IMPORT_ERRORS).map((msg, idx) => (
                  <Text
                    key={idx}
                    style={[styles.modalErrorLine, { color: c.textSecondary }]}
                    numberOfLines={2}
                  >
                    • {msg}
                  </Text>
                ))}
                {importModal.errorMessages.length > MAX_VISIBLE_IMPORT_ERRORS && (
                  <Text style={[styles.modalErrorLine, { color: c.textTertiary }]}>
                    +{importModal.errorMessages.length - MAX_VISIBLE_IMPORT_ERRORS} more
                  </Text>
                )}
              </View>
            )}

            <PressableScale
              style={[styles.modalCloseBtn, { backgroundColor: c.accentFill }]}
              onPress={() => setImportModal((prev) => ({ ...prev, visible: false }))}
            >
              <Text style={[styles.modalCloseText, { color: c.onAccent }]}>Done</Text>
            </PressableScale>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 140, // clears the floating pill tab bar (64 tall + bottom offset)
    gap: 8,
  },

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginBottom: 8,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 18,
  },

  // Avatar block
  avatarBlock: {
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    marginBottom: 4,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2.5,
  },
  avatarFallback: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 28,
    fontWeight: '900',
  },
  username: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 10,
  },
  email: {
    fontSize: 13,
  },
  editBtn: {
    marginTop: 6,
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  // Social stats bar
  socialBar: {
    flexDirection: 'row',
    paddingVertical: 14,
    marginVertical: 4,
  },
  socialItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  socialCount: {
    fontSize: 18,
    fontWeight: '800',
  },
  socialLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  socialDivider: {
    width: StyleSheet.hairlineWidth,
  },

  // Stats card (watch time)
  statsCard: {
    flexDirection: 'row',
    paddingVertical: 18,
    marginVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
  },
  syncingCard: {
    opacity: 0.6,
  },
  syncOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncHint: {
    position: 'absolute',
    top: 8,
    right: 10,
  },

  // Section headers & rows
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 4,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '600',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 4,
  },
  settingsRowText: {
    fontSize: 14,
    fontWeight: '600',
  },

  // Count badge on rows
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Badge grid
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
  badgeCard: {
    width: '30%',
    paddingVertical: 14,
    alignItems: 'center',
    gap: 8,
  },
  badgeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyBadges: {
    padding: 16,
    marginTop: 4,
  },
  emptyBadgesText: {
    fontSize: 13,
    textAlign: 'center',
  },

  // Migration card
  migrationCard: {
    padding: 18,
    gap: 12,
    marginTop: 4,
  },
  migrationCardHeader: {
    gap: 4,
  },
  migrationCardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  migrationCardSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  migrationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  migrationBtnLoading: {
    opacity: 0.6,
  },
  migrationBtnTextDark: {
    fontSize: 14,
    fontWeight: '700',
  },
  migrationBtnTextLight: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    // Matches the app-wide modal-backdrop-scrim convention (CascadeModal,
    // MVPVotingSheet, BadgeUnlockModal) — fixed in both themes by design,
    // was 0.85 here specifically for no documented reason.
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    width: '100%',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
  },
  modalIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  modalStatsBox: {
    width: '100%',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
  },
  modalStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  modalStatLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  modalStatValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalErrorLine: {
    fontSize: 12,
    lineHeight: 17,
  },
  modalCloseBtn: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 100,
    alignItems: 'center',
  },
  modalCloseText: {
    fontSize: 16,
    fontWeight: '800',
  },
});
