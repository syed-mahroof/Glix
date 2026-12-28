// client-mobile/app/episode/[id].tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Check, ChevronRight, Clapperboard, Eye, MessageCircle, PenTool, Share2, WifiOff } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import ArtworkWash from '../../components/ArtworkWash';
import CascadeModal from '../../components/CascadeModal';
import CastFaces, { CastPerson } from '../../components/CastFaces';
import { EmotionPicker } from '../../components/EmotionPicker';
import EpisodeRail, { RAIL_HEIGHT } from '../../components/EpisodeRail';
import GlassSurface from '../../components/GlassSurface';
import PressableScale from '../../components/PressableScale';
import { ProviderBadge } from '../../components/ProviderBadge';
import Snackbar from '../../components/Snackbar';
import TitleShade, { titleInk } from '../../components/TitleShade';
import { api } from '../../lib/api';
import { comingDay, hasAiredAt, monthDay, pad, resolveDisplayDateIso, watchedLabel } from '../../lib/dateFormat';
import { extractErrorMessage } from '../../lib/errors';
import { SNAP_SPRING, usePrefersReducedMotion } from '../../lib/motion';
import { goBack } from '../../lib/navigation';
import { useAppTheme, withAlpha } from '../../lib/theme';
import { useCatchupCascade } from '../../lib/useCatchupCascade';
import { useDiscoverStore } from '../../store/discoverStore';
import { Emotion, Episode, rewatchDetailPending, useWatchStore } from '../../store/watchStore';

const STILL_BASE_URL = 'https://image.tmdb.org/t/p/w780';
const NEXT_STILL_BASE_URL = 'https://image.tmdb.org/t/p/w300';
const STILL_HEIGHT = 262;

interface EpisodeShowSummary {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  // Broadcast slot, for the mark-watched gate (hasAiredAt).
  airs_time?: string | null;
  airs_timezone?: string | null;
  /** Absent on an older server: the next season is then looked up blind. */
  total_seasons?: number;
}

interface EpisodeCredits {
  cast: CastPerson[];
  guest_stars: CastPerson[];
  directors: string[];
  writers: string[];
}

interface EpisodeInteractionState {
  emotion_emoji: Emotion | '';
  mvp_character_id: number | null;
  mvp_character_name: string;
}

interface EpisodeDetail {
  tmdb_id: number;
  season_number: number;
  episode_number: number;
  title: string;
  overview: string;
  air_date: string | null;
  air_datetime?: string | null;
  runtime_minutes: number;
  still_path: string | null;
  is_watched: boolean;
  /** When it was watched. Absent on an older server. */
  watched_at?: string | null;
  comment_count?: number;
  show: EpisodeShowSummary;
  credits: EpisodeCredits;
  interaction: EpisodeInteractionState | null;
}

const NO_CREDITS: EpisodeCredits = { cast: [], guest_stars: [], directors: [], writers: [] };

interface ProviderItem {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
}

export default function EpisodeDetailScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { id } = useLocalSearchParams<{ id: string }>();
  // The strip, the swipe and the Next card change the episode in place, so
  // Back always leaves for the page that opened this one.
  const [episodeId, setEpisodeId] = useState(Number(id));
  const wantedId = useRef(episodeId);
  const providersFor = useRef<number | null>(null);
  /** Ticks made on this page. A detail answer that left the server before the
   *  tick must not undo it. */
  const ticks = useRef(new Map<number, string | null>());

  const fetchProfile = useWatchStore((state) => state.fetchProfile);
  const fetchWatchlist = useWatchStore((state) => state.fetchWatchlist);
  const bulkToggleWatchState = useWatchStore((state) => state.bulkToggleWatchState);
  const fetchShowRewatchDetail = useWatchStore((state) => state.fetchShowRewatchDetail);
  const toggleRewatchEpisode = useWatchStore((state) => state.toggleRewatchEpisode);

  const [episode, setEpisode] = useState<EpisodeDetail | null>(null);
  /** Seasons of this show by number: null when one could not be read. */
  const [seasons, setSeasons] = useState<Record<number, Episode[] | null>>({});
  const askedSeasons = useRef(new Set<number>());
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const [isTogglingWatched, setIsTogglingWatched] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [emotion, setEmotion] = useState<Emotion | null>(null);
  const [mvpCharacterId, setMvpCharacterId] = useState<number | null>(null);
  const [mvpCharacterName, setMvpCharacterName] = useState<string>('');
  const [isSavingEmotion, setIsSavingEmotion] = useState(false);
  const [isSavingMvp, setIsSavingMvp] = useState(false);

  // Rewatch (Phase 75.7) — this episode's watched checkmark switches to
  // reflecting the active round's tick instead of the original
  // `episode.is_watched` whenever the show has one in progress; see
  // effectiveIsWatched below. `episode` isn't set until loadEpisode
  // resolves, so this reads null (no active round) until then.
  const showRewatchDetail = useWatchStore((state) =>
    episode ? state.showRewatchDetail[episode.show.tmdb_id] ?? null : null
  );
  const isRewatchActive = showRewatchDetail != null;

  const loadEpisode = useCallback(async () => {
    if (Number.isNaN(episodeId)) {
      setError('Invalid episode id.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<EpisodeDetail>(`/episodes/${episodeId}/`);
      // Another episode was opened meanwhile.
      if (wantedId.current !== episodeId) return;
      const data = response.data;
      const tick = ticks.current.get(episodeId);
      setEpisode(tick === undefined ? data : { ...data, is_watched: tick !== null, watched_at: tick });
      setIsRevealed((shown) => shown || data.is_watched);
      const saved = data.interaction;
      if (saved) {
        // A choice made while this was loading is newer.
        setEmotion((picked) => picked ?? (saved.emotion_emoji || null));
        setMvpCharacterId((picked) => picked ?? saved.mvp_character_id);
        setMvpCharacterName((picked) => picked || saved.mvp_character_name);
      }

      if (providersFor.current !== data.show.tmdb_id) {
        providersFor.current = data.show.tmdb_id;
        api.get<ProviderItem[]>(
          `/shows/${data.show.tmdb_id}/watch-providers/`,
          { params: { region: useDiscoverStore.getState().watchRegion } }
        )
          .then((res) => setProviders(res.data))
          // Non-critical: the section stays empty for this region or show.
          .catch(() => {});
        // Keeps the store (Shows pills, widgets) in step with this episode
        // after going back. Not awaited: this page draws from its own state.
        fetchWatchlist();
      }
    } catch (err) {
      if (wantedId.current === episodeId) setError(extractErrorMessage(err));
    } finally {
      if (wantedId.current === episodeId) setIsLoading(false);
    }
  }, [episodeId, fetchWatchlist]);

  useEffect(() => {
    loadEpisode();
  }, [loadEpisode]);

  useEffect(() => {
    if (episode) fetchShowRewatchDetail(episode.show.tmdb_id);
    // Only re-fetch when the show changes, not on every episode state
    // update (this effect would otherwise re-run after every optimistic
    // is_watched patch below).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [episode?.show.tmdb_id]);

  const showId = episode?.show.tmdb_id;
  const seasonNumber = episode?.season_number;
  const season = seasonNumber === undefined ? undefined : seasons[seasonNumber];
  const totalSeasons = episode?.show.total_seasons;
  const askSeason = useCallback((show: number, number: number) => {
    if (askedSeasons.current.has(number)) return;
    askedSeasons.current.add(number);
    api.get<Episode[]>(`/shows/${show}/season/${number}/`)
      .then((res) => {
        setSeasons((all) => ({
          ...all,
          [number]: res.data.map((ep) => (ticks.current.has(ep.tmdb_id) ? { ...ep, is_watched: ticks.current.get(ep.tmdb_id) !== null } : ep)),
        }));
      })
      // The page works without the strip and the Next card.
      .catch(() => setSeasons((all) => ({ ...all, [number]: null })));
  }, []);

  const place = season?.findIndex((ep) => ep.tmdb_id === episode?.tmdb_id) ?? -1;
  const isLast = !!season && place === season.length - 1;
  // Specials (season 0) lead nowhere.
  const nextSeason = isLast && seasonNumber && (totalSeasons === undefined || seasonNumber < totalSeasons) ? seasonNumber + 1 : null;
  useEffect(() => {
    if (showId === undefined || seasonNumber === undefined) return;
    askSeason(showId, seasonNumber);
    if (nextSeason !== null) askSeason(showId, nextSeason);
  }, [askSeason, showId, seasonNumber, nextSeason]);

  const previous = place > 0 ? season![place - 1] : undefined;
  const next = nextSeason !== null ? seasons[nextSeason]?.[0] : place >= 0 ? season![place + 1] : undefined;

  /** Shows another episode at once from what the season list already holds;
   *  its cast and reactions follow. */
  const openEpisode = (to: Episode) => {
    if (!episode) return;
    const tick = ticks.current.get(to.tmdb_id);
    wantedId.current = to.tmdb_id;
    setEpisodeId(to.tmdb_id);
    setEpisode({
      ...to, overview: to.overview ?? '', still_path: to.still_path ?? null, watched_at: tick,
      show: episode.show, credits: NO_CREDITS, interaction: null,
    });
    setIsRevealed(to.is_watched);
    setEmotion(null);
    setMvpCharacterId(null);
    setMvpCharacterName('');
    setSectionError(null);
  };

  // A swipe on the title moves one episode. Only the title takes it: the rows
  // below scroll sideways, and the left edge belongs to the Back gesture.
  const still = usePrefersReducedMotion();
  const drag = useSharedValue(0);
  const stepBy = (forward: boolean) => {
    const to = forward ? next : previous;
    if (to) openEpisode(to);
  };
  const swipe = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-12, 12])
    .hitSlop({ left: -30 })
    .onUpdate((e) => { if (!still) drag.value = e.translationX * 0.3; })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 60 || Math.abs(e.velocityX) > 600) runOnJS(stepBy)(e.translationX < 0);
    })
    .onFinalize(() => { drag.value = still ? 0 : withSpring(0, SNAP_SPRING); });
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateX: drag.value }] }));

  /** One place that changes a tick, for the page and for the strip. */
  const markLocal = useCallback((ids: number[], watched: boolean) => {
    const at = watched ? new Date().toISOString() : null;
    ids.forEach((one) => ticks.current.set(one, at));
    setEpisode((prev) => (prev && ids.includes(prev.tmdb_id) ? { ...prev, is_watched: watched, watched_at: at } : prev));
    setSeasons((all) => Object.fromEntries(Object.entries(all).map(([number, list]) => [
      number, list && list.map((ep) => (ids.includes(ep.tmdb_id) ? { ...ep, is_watched: watched } : ep)),
    ])));
  }, []);

  /** Marks the given episode ids watched via the batched endpoint —
   *  shared `onFinalize` for the Catch-Up modal's three outcomes. This
   *  page flips its own copies at once (the episode and the strip); the
   *  Zustand store is updated by bulkToggleWatchState itself. */
  const finalizeEpisodeWatch = useCallback(
    async (ids: number[], watched: boolean) => {
      setIsTogglingWatched(true);
      markLocal(ids, watched);
      if (watched && ids.includes(wantedId.current)) setIsRevealed(true);
      setSectionError(null);
      const ok = await bulkToggleWatchState(ids, watched);
      setIsTogglingWatched(false);
      if (!ok) {
        // The store rolled back; this screen's own copy must too.
        markLocal(ids, !watched);
        setSectionError(useWatchStore.getState().error ?? "Couldn't save. Check your connection and try again.");
      }
      fetchProfile();
      fetchWatchlist();
    },
    [bulkToggleWatchState, fetchProfile, fetchWatchlist, markLocal]
  );

  const catchup = useCatchupCascade(finalizeEpisodeWatch);

  /** Rewatch-mode tap — a presence toggle within the active round, no
   *  catch-up check and no mutation of `episode.is_watched` (the original
   *  watch-through's own field, untouched by rewatch by design). The
   *  store's fetchShowRewatchDetail refetch inside toggleRewatchEpisode is
   *  what updates showRewatchDetail/effectiveIsWatched after this. */
  const handleToggleRewatchEpisode = async () => {
    if (!episode || isTogglingWatched) return;
    setIsTogglingWatched(true);
    await toggleRewatchEpisode(episode.tmdb_id, episode.show.tmdb_id);
    setIsTogglingWatched(false);
  };

  const handleToggleWatched = async () => {
    if (!episode || isTogglingWatched || rewatchDetailPending(episode.show.tmdb_id)) return;

    if (isRewatchActive) {
      handleToggleRewatchEpisode();
      return;
    }

    if (episode.is_watched) {
      // Un-watching: no catch-up concern, immediate single toggle.
      setIsTogglingWatched(true);
      markLocal([episode.tmdb_id], false);
      try {
        await api.post('/watch-state/toggle/', { episode_id: episode.tmdb_id });
        fetchProfile();
        fetchWatchlist();
      } catch (err) {
        markLocal([episode.tmdb_id], true);
        setSectionError(extractErrorMessage(err));
      } finally {
        setIsTogglingWatched(false);
      }
      return;
    }

    // Can't mark a future episode watched.
    if (!hasAiredAt(episode.air_date, episode.air_datetime, episode.show.airs_time, episode.show.airs_timezone)) return;

    // Watching: check for chronologically-prior unwatched episodes first.
    // isTogglingWatched covers both this async check and the eventual
    // toggle, so the button shows its loading state for the whole flow
    // rather than looking unresponsive while the check is in flight.
    setIsTogglingWatched(true);
    const label = `S${pad(episode.season_number)}E${pad(episode.episode_number)}`;
    const shown = await catchup.checkEpisode(episode.show.tmdb_id, episode.tmdb_id, episode.show.title, label);
    if (!shown) {
      await finalizeEpisodeWatch([episode.tmdb_id], true);
    } else {
      setIsTogglingWatched(false);
    }
  };

  const persistInteraction = async (payload: {
    emotion_emoji?: Emotion;
    mvp_character_id?: number;
    mvp_character_name?: string;
  }) => {
    if (!episode) return;
    await api.post('/episode/interaction/', { episode_id: episode.tmdb_id, ...payload });
  };

  const handleSelectEmotion = async (selected: Emotion) => {
    if (isSavingEmotion) return;
    const previous = emotion;
    const forId = episodeId;
    setEmotion(selected);
    setIsSavingEmotion(true);
    try {
      await persistInteraction({ emotion_emoji: selected });
    } catch (err) {
      if (wantedId.current === forId) {
        setEmotion(previous);
        setSectionError(extractErrorMessage(err));
      }
    } finally {
      setIsSavingEmotion(false);
    }
  };

  const handleMvpVote = async (person: CastPerson) => {
    if (isSavingMvp) return;
    const previousPick = { id: mvpCharacterId, name: mvpCharacterName };
    const forId = episodeId;
    const name = person.character || person.name;
    setMvpCharacterId(person.person_id);
    setMvpCharacterName(name);
    setIsSavingMvp(true);
    try {
      await persistInteraction({ mvp_character_id: person.person_id, mvp_character_name: name });
    } catch (err) {
      if (wantedId.current === forId) {
        setMvpCharacterId(previousPick.id);
        setMvpCharacterName(previousPick.name);
        setSectionError(extractErrorMessage(err));
      }
    } finally {
      setIsSavingMvp(false);
    }
  };

  if (isLoading && !episode) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]}>
        <View style={styles.centered}>
          <ActivityIndicator color={c.accentInk} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  if (!episode) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]}>
        <View style={styles.header}>
          <PressableScale accessibilityLabel="Go back" onPress={() => goBack(router)} hitSlop={8} style={[styles.backButton, { backgroundColor: c.glassFill, borderColor: c.hairline, borderWidth: StyleSheet.hairlineWidth }]}>
            <ArrowLeft color={c.textPrimary} size={22} />
          </PressableScale>
        </View>
        <View style={styles.centered}>
          <GlassSurface radius={18} style={styles.errorCard}>
            <WifiOff color={c.textTertiary} size={32} strokeWidth={1.5} />
            <Text style={[styles.errorText, { color: c.textSecondary }]}>{error ?? 'Episode not found.'}</Text>
            <PressableScale style={[styles.retryBtn, { backgroundColor: c.accentDim, borderColor: c.accentInk }]} onPress={loadEpisode}>
              <Text style={[styles.retryText, { color: c.accentInk }]}>Retry</Text>
            </PressableScale>
          </GlassSurface>
        </View>
      </SafeAreaView>
    );
  }

  // Rewatch mode displays the active round's tick instead of the original
  // watch-through's is_watched — episode.is_watched itself is never read
  // for display below this point, only effectiveIsWatched.
  const effectiveIsWatched = isRewatchActive
    ? (showRewatchDetail?.watched_episode_ids.includes(episode.tmdb_id) ?? false)
    : episode.is_watched;
  const showOverview = effectiveIsWatched || isRevealed;
  const { airs_time: airsTime, airs_timezone: airsTimezone } = episode.show;
  const hasAired = (ep: Episode) => hasAiredAt(ep.air_date, ep.air_datetime, airsTime, airsTimezone);
  const isAired = hasAiredAt(episode.air_date, episode.air_datetime, airsTime, airsTimezone);
  // Un-watching stays possible regardless of the air date; only marking
  // waits for the episode to air.
  const lockedUnaired = !isRewatchActive && !isAired && !effectiveIsWatched;
  const day = (ep: { air_date: string | null; air_datetime?: string | null }) =>
    ep.air_date ? resolveDisplayDateIso(ep.air_date, ep.air_datetime, airsTime, airsTimezone) : null;
  const airDay = day(episode);
  const code = `S${pad(episode.season_number)}E${pad(episode.episode_number)}`;
  const title = episode.title || `Episode ${episode.episode_number}`;
  const meta = [
    `Episode ${episode.episode_number}${season ? ` of ${season.length}` : ''}`,
    airDay && `${monthDay(new Date(`${airDay}T00:00:00`))}, ${airDay.slice(0, 4)}`,
    episode.runtime_minutes ? `${episode.runtime_minutes} min` : null,
  ].filter(Boolean).join(' · ');
  const watchedOn = watchedLabel(episode.watched_at);
  const watchText = effectiveIsWatched
    ? isRewatchActive || !episode.watched_at ? 'Watched' : `Watched ${watchedOn === 'Today' ? 'today' : watchedOn}`
    : lockedUnaired ? "Hasn't aired yet" : 'Mark watched';
  const nextAired = !!next && hasAired(next);
  // Once this one is watched, the lime moves on to the next step.
  const nextLit = effectiveIsWatched && nextAired;
  const nextInk = nextLit ? c.onAccent : c.textPrimary;
  const nextCode = next && (nextSeason !== null ? `S${pad(next.season_number)}E${pad(next.episode_number)}` : `E${pad(next.episode_number)}`);
  const nextDay = next && day(next);
  const nextNote = !next ? '' : nextAired ? (next.runtime_minutes ? `${next.runtime_minutes} min` : '') : nextDay ? comingDay(nextDay) : 'Date to come';
  const nextKicker = nextSeason !== null ? 'Next season' : 'Next episode';
  const photo = episode.still_path ?? episode.show.backdrop_path;
  /** Colours for the words that lie on the photo, down to the number strip. */
  const ink = titleInk(theme, photo);
  const underTitle = 12 + (isRewatchActive ? 28 : 0) + (season === undefined || (season && season.length > 1) ? RAIL_HEIGHT : 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.stillWrap}>
          <Image
            source={photo ? { uri: `${STILL_BASE_URL}${photo}` } : undefined}
            style={[StyleSheet.absoluteFill, { backgroundColor: c.bgElevated }]}
            contentFit="cover"
            transition={still ? 0 : 200}
          />
          {/* Dark at the top only, for the white buttons, in both themes. */}
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.1)', 'rgba(0,0,0,0)']} locations={[0, 0.45, 0.8]} style={StyleSheet.absoluteFill} />
        </View>
        {/* The photo melts into the page (after the photo, before the text). */}
        <ArtworkWash path={photo} artHeight={STILL_HEIGHT} washHeight={420} />
        <View style={styles.headerFloating}>
          <PressableScale accessibilityLabel="Go back" onPress={() => goBack(router)} hitSlop={4} style={styles.iconButton}>
            <ArrowLeft color="#FFFFFF" size={22} />
          </PressableScale>
          <PressableScale
            accessibilityLabel="Share"
            onPress={() => { Share.share({ message: `Check out ${episode.show.title} ${code} on Glix!` }).catch(() => {}); }}
            hitSlop={4}
            style={styles.iconButton}
          >
            <Share2 color="#FFFFFF" size={20} />
          </PressableScale>
        </View>

        <GestureDetector gesture={swipe}>
          <Animated.View style={[styles.titleBlock, dragStyle]}>
            {/* Behind the words, so they read on any photo: page colour in
                dark theme, a dark shade in light. */}
            <TitleShade path={photo} extend={underTitle} />
            {ink === c && <LinearGradient
              pointerEvents="none"
              colors={[withAlpha(c.bg, 0), withAlpha(c.bg, 0.5), withAlpha(c.bg, 0.5), withAlpha(c.bg, 0)]}
              locations={[0, 0.4, 0.75, 1]}
              style={styles.titleShade}
            />}
            <PressableScale onPress={() => router.push(`/show/${episode.show.tmdb_id}`)} accessibilityLabel={`Open ${episode.show.title}`} hitSlop={{ top: 14, bottom: 6 }}>
              <Text numberOfLines={1} style={[styles.kicker, { color: ink.accentInk }]}>
                {episode.show.title} · {episode.season_number === 0 ? 'Specials' : `Season ${episode.season_number}`}
              </Text>
            </PressableScale>
            <Text accessibilityRole="header" style={[styles.title, { color: ink.textPrimary }]}>{title}</Text>
            <Text style={[styles.metaText, { color: ink.textSecondary }]}>{meta}</Text>
          </Animated.View>
        </GestureDetector>

        <View style={styles.content}>
          {isRewatchActive && (
            <Text style={[styles.metaText, { color: ink.accentInk }]}>
              Rewatching · Round {showRewatchDetail!.round_number}
            </Text>
          )}

          {season === undefined ? <View style={{ height: RAIL_HEIGHT }} /> : season && season.length > 1 ? (
            <EpisodeRail
              episodes={season}
              currentId={episode.tmdb_id}
              isWatched={(ep) => (isRewatchActive ? showRewatchDetail!.watched_episode_ids.includes(ep.tmdb_id) : ep.is_watched)}
              hasAired={hasAired}
              onOpen={openEpisode}
              colors={ink}
            />
          ) : null}

          <PressableScale
            onPress={handleToggleWatched}
            disabled={isTogglingWatched || lockedUnaired}
            accessibilityRole="button"
            accessibilityLabel={watchText}
            accessibilityState={{ selected: effectiveIsWatched, busy: isTogglingWatched, disabled: lockedUnaired }}
            style={[
              styles.watchButton,
              effectiveIsWatched || lockedUnaired
                ? { backgroundColor: c.glassFill, borderColor: c.hairline }
                : { backgroundColor: c.accentFill, borderColor: c.accentFill },
            ]}
          >
            {isTogglingWatched ? (
              <ActivityIndicator size="small" color={effectiveIsWatched ? c.accentInk : c.onAccent} />
            ) : (
              <>
                {!lockedUnaired && <Check color={effectiveIsWatched ? c.accentInk : c.onAccent} size={18} strokeWidth={2.8} />}
                <Text style={[styles.watchButtonText, { color: lockedUnaired ? c.textTertiary : effectiveIsWatched ? c.textPrimary : c.onAccent }]}>
                  {watchText}
                </Text>
              </>
            )}
          </PressableScale>

          {next && (
            <PressableScale
              onPress={() => openEpisode(next)}
              accessibilityRole="button"
              accessibilityLabel={`${nextKicker}, ${nextCode}, ${next.title || `Episode ${next.episode_number}`}${nextNote ? `, ${nextNote}` : ''}`}
              style={[styles.nextCard, nextLit
                ? { backgroundColor: c.accentFill, borderColor: c.accentFill }
                : { backgroundColor: c.glassFill, borderColor: c.hairline }]}
            >
              <Image
                source={next.still_path ?? episode.show.backdrop_path ? { uri: `${NEXT_STILL_BASE_URL}${next.still_path ?? episode.show.backdrop_path}` } : undefined}
                style={[styles.nextImage, { backgroundColor: c.bgElevated }]}
                contentFit="cover"
              />
              <View style={styles.nextText}>
                <Text numberOfLines={1} style={[styles.nextKicker, { color: nextLit ? c.onAccent : c.accentInk }]}>{nextKicker}</Text>
                <Text numberOfLines={2} style={[styles.nextTitle, { color: nextInk }]}>{next.title || `Episode ${next.episode_number}`}</Text>
                <Text numberOfLines={1} style={[styles.metaText, { color: nextLit ? c.onAccent : c.textSecondary }]}>{[nextCode, nextNote].filter(Boolean).join(' · ')}</Text>
              </View>
              <ChevronRight color={nextInk} size={20} />
            </PressableScale>
          )}

          {(sectionError ?? error) && (
            <View style={[styles.errorBanner, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}>
              <Text style={[styles.errorBannerText, { color: c.negative }]}>{sectionError ?? error}</Text>
            </View>
          )}

          {showOverview ? (
            <Text style={[styles.overview, { color: c.textSecondary }]}>{episode.overview || 'No description available.'}</Text>
          ) : (
            <PressableScale onPress={() => setIsRevealed(true)} style={styles.spoilerRow}>
              <Eye color={c.textTertiary} size={14} />
              <Text style={[styles.spoilerText, { color: c.textTertiary }]}>Tap to reveal synopsis</Text>
            </PressableScale>
          )}

          {(episode.credits.directors.length > 0 || episode.credits.writers.length > 0) && (
            <View style={styles.creditsRow}>
              {episode.credits.directors.length > 0 && (
                <View style={styles.creditsLine}>
                  <Clapperboard color={c.textSecondary} size={13} />
                  <Text style={[styles.creditsText, { color: c.textSecondary }]} numberOfLines={1}>
                    {episode.credits.directors.join(', ')}
                  </Text>
                </View>
              )}
              {episode.credits.writers.length > 0 && (
                <View style={styles.creditsLine}>
                  <PenTool color={c.textSecondary} size={13} />
                  <Text style={[styles.creditsText, { color: c.textSecondary }]} numberOfLines={1}>
                    {episode.credits.writers.join(', ')}
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.section}>
            <View style={styles.reactionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>How did it feel?</Text>
              {isSavingEmotion && <ActivityIndicator size="small" color={c.accentInk} />}
            </View>
            <EmotionPicker value={emotion} onSelect={handleSelectEmotion} disabled={isSavingEmotion} />
          </View>

          {(episode.credits.cast.length > 0 || !!mvpCharacterName) && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Episode MVP</Text>
              <Text style={[styles.metaText, { color: c.textSecondary }]}>
                {mvpCharacterName ? `Your pick: ${mvpCharacterName}` : 'Tap a face to vote'}
              </Text>
              <CastFaces people={episode.credits.cast} chosenId={mvpCharacterId} onChoose={handleMvpVote} disabled={isSavingMvp} />
            </View>
          )}

          {episode.credits.guest_stars.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Guest Stars</Text>
              <CastFaces people={episode.credits.guest_stars} chosenId={mvpCharacterId} onChoose={handleMvpVote} disabled={isSavingMvp} />
            </View>
          )}

          {providers.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>Where to Watch</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalListInset}
              >
                {providers.map((provider) => (
                  <ProviderBadge
                    key={provider.provider_id}
                    providerName={provider.provider_name}
                    logoPath={provider.logo_path}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          <PressableScale
            onPress={() => router.push({ pathname: '/show/[id]/comments', params: { id: String(episode.show.tmdb_id), episode: String(episode.tmdb_id), label: code, title: episode.show.title, ...(episode.show.poster_path && { art: episode.show.poster_path }) } })}
            accessibilityRole="button"
            accessibilityLabel={`Comments${episode.comment_count ? `, ${episode.comment_count}` : ''}`}
            style={[styles.commentsRow, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
          >
            <MessageCircle color={c.accentInk} size={19} />
            <Text style={[styles.commentsText, { color: c.textPrimary }]}>Comments</Text>
            {!!episode.comment_count && <Text style={[styles.metaText, { color: c.textSecondary }]}>{episode.comment_count}</Text>}
            <ChevronRight color={c.textTertiary} size={17} />
          </PressableScale>
        </View>
      </ScrollView>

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
        visible={catchup.undoVisible}
        message={`Marked ${catchup.undoCount} episode${catchup.undoCount !== 1 ? 's' : ''} watched`}
        actionLabel="UNDO"
        onAction={catchup.performUndo}
        onDismiss={catchup.dismissUndo}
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
  stillWrap: {
    height: STILL_HEIGHT,
  },
  headerFloating: {
    position: 'absolute',
    top: 8,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // White on a dark disc, for reading on any photo in both themes.
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    marginTop: -22,
    paddingHorizontal: 20,
    gap: 3,
  },
  titleShade: {
    position: 'absolute',
    top: -60,
    bottom: -40,
    left: -60,
    right: -60,
  },
  kicker: {
    fontSize: 13,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 11,
  },
  title: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  metaText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  watchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 50,
  },
  watchButtonText: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  nextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderRadius: 17,
    paddingVertical: 9,
    paddingLeft: 9,
    paddingRight: 13,
  },
  nextImage: { width: 106, height: 66, borderRadius: 11 },
  nextText: { flex: 1, gap: 2 },
  nextKicker: { fontSize: 12, fontWeight: '700' },
  nextTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  commentsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 52,
    paddingHorizontal: 15,
    marginTop: 12,
  },
  commentsText: { flex: 1, fontSize: 15, fontWeight: '700' },
  overview: {
    fontSize: 14,
    lineHeight: 21,
  },
  spoilerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  spoilerText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  creditsRow: {
    gap: 4,
  },
  creditsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  creditsText: {
    fontSize: 12,
  },
  section: {
    marginTop: 10,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  reactionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  horizontalListInset: {
    gap: 10,
    paddingRight: 4,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
  },
  errorBanner: {
    padding: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorBannerText: {
    fontSize: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  errorCard: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 28,
    paddingHorizontal: 24,
  },
  retryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '700',
  },
});