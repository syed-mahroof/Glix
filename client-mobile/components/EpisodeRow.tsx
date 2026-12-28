// client-mobile/components/EpisodeRow.tsx
import { Image } from 'expo-image';
import { Check, Eye } from 'lucide-react-native';
import React, { memo, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { hasAiredAt, pad } from '../lib/dateFormat';
import { useAppTheme } from '../lib/theme';
import { Episode } from '../store/watchStore';
import PressableScale from './PressableScale';
import ScrambleText from './ScrambleText';
import SparkBurst from './SparkBurst';

const STILL_BASE_URL = 'https://image.tmdb.org/t/p/w300';

export interface EpisodeRowProps {
  episode: Episode;
  onToggleWatched: (episodeId: number) => void;
  onPress: (episodeId: number) => void;
  isToggling?: boolean;
  /** The show's broadcast slot, for episodes without an exact air time. */
  airsTime?: string | null;
  airsTimezone?: string | null;
}

function EpisodeRowComponent({
  episode,
  onToggleWatched,
  onPress,
  isToggling = false,
  airsTime,
  airsTimezone,
}: EpisodeRowProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  // Spoiler protection: overview stays hidden behind a blur/placeholder
  // until the episode is watched, or the user explicitly reveals it.
  const [isRevealed, setIsRevealed] = useState(episode.is_watched);

  // Phase 83 perf (FlashList migration): useState's initializer only runs
  // once per component instance, but FlashList reuses instances across
  // rows as it recycles cells during scroll — without this, a cell
  // manually revealed for one episode kept showing "revealed" after being
  // recycled for a different, unwatched episode further down the list,
  // silently leaking its synopsis with no tap. Same reset-on-recycle
  // pattern as ShowRow.tsx, keyed on the episode identity actually
  // changing underneath this instance.
  // Tap-to-reveal decrypts the synopsis in; reset with the cell.
  const [decrypt, setDecrypt] = useState(false);
  useEffect(() => {
    setIsRevealed(episode.is_watched);
    setDecrypt(false);
  }, [episode.tmdb_id, episode.is_watched]);

  const showOverview = episode.is_watched || isRevealed;

  // Spark only on a real unwatched → watched flip of the SAME episode, never
  // on mount or when FlashList recycles this cell for another episode.
  const [spark, setSpark] = useState(0);
  const last = useRef({ id: episode.tmdb_id, watched: episode.is_watched });
  useEffect(() => {
    if (last.current.id === episode.tmdb_id && !last.current.watched && episode.is_watched) setSpark((n) => n + 1);
    last.current = { id: episode.tmdb_id, watched: episode.is_watched };
  }, [episode.tmdb_id, episode.is_watched]);

  // A future episode can't be marked watched — disable its toggle. Un-watching
  // stays possible (an already-watched episode with a bad/late air_date).
  // Gated on the real air instant, not the network-local date (see hasAiredAt).
  const isAired = hasAiredAt(episode.air_date, episode.air_datetime, airsTime, airsTimezone);
  const toggleDisabled = isToggling || (!isAired && !episode.is_watched);
  const title = episode.title || `Episode ${episode.episode_number}`;
  const episodeName = episode.title ? `episode ${episode.episode_number}, ${title}` : `episode ${episode.episode_number}`;
  const overview = episode.overview || 'No description available.';
  const revealSynopsis = () => {
    setIsRevealed(true);
    setDecrypt(true);
  };

  return (
    <View style={[styles.row, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
      <PressableScale
        style={styles.details}
        onPress={() => onPress(episode.tmdb_id)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${episodeName}`}
        accessibilityValue={showOverview ? { text: overview } : undefined}
        accessibilityActions={showOverview ? undefined : [{ name: 'revealSynopsis', label: 'Reveal synopsis' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'revealSynopsis') revealSynopsis();
        }}
      >
        <Image
          source={episode.still_path ? { uri: `${STILL_BASE_URL}${episode.still_path}` } : undefined}
          style={[styles.still, { backgroundColor: c.bgElevated }]}
          contentFit="cover"
          transition={150}
          // FlashList recycles this row: without a key the previous episode's
          // still shows until the new one loads.
          recyclingKey={String(episode.tmdb_id)}
          cachePolicy="memory-disk"
        />

        <View style={styles.textColumn}>
          <Text style={[styles.episodeLabel, { color: c.accentInk }]}>
            E{pad(episode.episode_number)} · {episode.runtime_minutes || '—'} min
          </Text>
          <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={2}>
            {title}
          </Text>

          {showOverview ? (
            decrypt ? (
              <ScrambleText text={overview} style={[styles.overview, { color: c.textSecondary }]} numberOfLines={2} />
            ) : (
              <Text style={[styles.overview, { color: c.textSecondary }]} numberOfLines={2}>
                {overview}
              </Text>
            )
          ) : (
            <PressableScale
              onPress={(event) => {
                event.stopPropagation();
                revealSynopsis();
              }}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.spoilerRow}
              hitSlop={4}
            >
              <Eye color={c.textTertiary} size={12} />
              <Text style={[styles.spoilerText, { color: c.textTertiary }]}>Tap to reveal synopsis</Text>
            </PressableScale>
          )}

          {episode.air_date ? (
            <Text style={[styles.airDate, { color: c.textTertiary }]}>{episode.air_date}</Text>
          ) : null}
        </View>
      </PressableScale>
      <PressableScale
        onPress={() => onToggleWatched(episode.tmdb_id)}
        disabled={toggleDisabled}
        style={styles.watchTarget}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: episode.is_watched, disabled: toggleDisabled }}
        accessibilityLabel={`Mark ${episodeName} as ${episode.is_watched ? 'unwatched' : 'watched'}`}
        accessibilityHint={!isAired && !episode.is_watched ? "Hasn't aired yet" : undefined}
      >
        <View style={[
          styles.watchToggle,
          { borderColor: c.hairline },
          episode.is_watched && { backgroundColor: c.accentFill, borderColor: c.accentFill },
          !isAired && !episode.is_watched && styles.watchToggleDisabled,
        ]}>
          {isToggling ? (
            <ActivityIndicator size="small" color={episode.is_watched ? c.onAccent : c.accentInk} />
          ) : episode.is_watched ? (
            <Check color={c.onAccent} size={16} strokeWidth={3} />
          ) : null}
          <SparkBurst trigger={spark} color={c.accentFill} />
        </View>
      </PressableScale>
    </View>
  );
}

export const EpisodeRow = memo(EpisodeRowComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingLeft: 8,
  },
  details: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    paddingVertical: 8,
  },
  still: {
    width: 92,
    height: 60,
    borderRadius: 8,
  },
  textColumn: {
    flex: 1,
    gap: 3,
  },
  episodeLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
  },
  overview: {
    fontSize: 11,
    lineHeight: 15,
  },
  spoilerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  spoilerText: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  airDate: {
    fontSize: 10,
    marginTop: 1,
  },
  watchTarget: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchToggle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchToggleDisabled: {
    opacity: 0.3,
  },
});
