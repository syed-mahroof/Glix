// client-mobile/components/ShowPosterCard.tsx
// Grid card of the Shows tab: nothing on the artwork. The progress line, the
// episode, how much is left and the tick sit below the poster. The name is
// drawn under the image, so a show without a poster can still be read.

import { useLibraryPoster } from '../store/libraryPosters';
import { flyPoster } from '../lib/posterFlight';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isReduceMotionEnabled } from '../lib/motion';
import { highlightStyles, useCardHighlight } from '../lib/useCardHighlight';
import { useQuickPeek } from './QuickPeek';
import { useDeferredCommit } from '../lib/useDeferredCommit';
import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';
import WatchTick, { TICK_MS, useWatchTick } from './WatchTick';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w342';

export interface ShowPosterCardProps {
  highlightEnabled?: boolean;
  showId: number;
  title: string;
  posterPath: string | null;
  /** The episode, "S01 E04". */
  label: string;
  /** Writes the show's name under the poster, in place of the progress line. */
  named?: boolean;
  /** Under the episode: "2 left", or when it airs. */
  note?: string;
  /** Lime note, for an episode that airs today or tomorrow. */
  noteHot?: boolean;
  /** Episode title, for the hold-to-preview card. */
  subtitle?: string;
  /** 0–100, the line under the poster. */
  progressPercentage?: number;
  /** Omit when there is nothing to mark (a show with no episode data). */
  checkmark?: {
    isWatched: boolean;
    disabled?: boolean;
    onPress: () => void;
    /** Stable identity for the checked item (e.g. the episode's tmdb_id).
     *  Drives the reset-on-recycle effect below so a FlashList cell reused
     *  for a different episode snaps to that episode's real state instead
     *  of inheriting an in-flight tap animation from whatever used to be
     *  in this slot. */
    itemId?: number | string;
  };
}

// Not memoized before (Phase 74 perf pass) — same reasoning as ShowRow:
// the grid-view list re-rendered every visible card on any watchlist
// mutation anywhere, not just the card that actually changed.
function ShowPosterCardComponent({
  showId,
  title,
  posterPath: originalPoster,
  label,
  named = false,
  note,
  noteHot,
  subtitle,
  progressPercentage,
  checkmark,
  highlightEnabled = false,
}: ShowPosterCardProps) {
  const router = useRouter();
  const posterPath = useLibraryPoster('show', showId, originalPoster);
  const { theme } = useAppTheme();
  const c = theme.colors;

  const { highlighted, highlightProps } = useCardHighlight('show', showId, highlightEnabled);
  const peekProps = useQuickPeek(() => ({ kind: 'show', tmdbId: showId, title, posterPath, subtitle, badge: label, progress: progressPercentage,
    action: checkmark ? { label: checkmark.isWatched ? 'Watched' : `Mark ${label} watched`, done: checkmark.isWatched, disabled: checkmark.isWatched || checkmark.disabled, run: checkmark.onPress } : undefined }), highlightEnabled);
  const deferCommit = useDeferredCommit(showId + ':' + (checkmark?.itemId ?? ''));
  const isAnimating = useRef(false);
  const tick = useWatchTick(!!checkmark?.isWatched);

  useEffect(() => {
    isAnimating.current = false;
    tick.settle(!!checkmark?.isWatched);
  }, [showId, checkmark?.itemId, checkmark?.isWatched, tick]);

  const handleCheckPress = useCallback(() => {
    if (!checkmark || checkmark.disabled || isAnimating.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (isReduceMotionEnabled() || checkmark.isWatched) { checkmark.onPress(); return; }
    isAnimating.current = true;
    tick.play(false);
    deferCommit(checkmark.onPress, TICK_MS, () => { isAnimating.current = false; });
  }, [checkmark, deferCommit, tick]);

  const ink = highlighted ? c.onAccent : c.textPrimary;

  return (
    <View style={styles.wrap}>
      <PressableScale
        {...highlightProps}
        {...peekProps}
        style={[highlightStyles.gridSurface, highlighted && { backgroundColor: c.accentFill }]}
        onPress={(event) => { flyPoster(event, posterPath, false); router.push(`/show/${showId}`); }}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityValue={{ text: [label, note].filter(Boolean).join(', ') }}
      >
        <View style={[styles.posterFrame, { backgroundColor: c.bgElevated }]}>
          <Text style={[styles.name, { color: c.textSecondary }]} numberOfLines={4} accessibilityElementsHidden importantForAccessibility="no">{title}</Text>
          <Image
            source={posterPath ? { uri: `${POSTER_BASE_URL}${posterPath}` } : undefined}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
            recyclingKey={String(showId)}
            cachePolicy="memory-disk"
          />
          <View pointerEvents="none" style={[highlightStyles.posterOutline, highlighted ? { borderColor: c.accentFill } : { borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }]} />
        </View>

        {named ? (
          <Text style={[styles.under, { color: ink }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{title}</Text>
        ) : (
          <View style={[styles.track, { backgroundColor: highlighted ? c.onAccentTrack : c.trackRing }]}>
            {!!progressPercentage && (
              <View style={[styles.fill, { backgroundColor: ink === c.onAccent ? c.onAccent : c.accentFill, width: `${Math.min(progressPercentage, 100)}%` }]} />
            )}
          </View>
        )}
        <View style={[styles.foot, !checkmark && styles.footPlain, named && styles.footNamed]}>
          <View style={styles.words}>
            <Text style={[styles.label, named && styles.labelNamed, { color: named && !highlighted ? c.textSecondary : ink }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
            {!!note && (
              <Text style={[styles.note, { color: highlighted ? c.onAccent : noteHot ? c.accentInk : c.textSecondary }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{note}</Text>
            )}
          </View>
          {checkmark && (
            <Pressable
              onPress={(event) => { event.stopPropagation(); handleCheckPress(); }}
              onLongPress={highlightProps.onLongPress}
              disabled={checkmark.disabled}
              hitSlop={8}
              style={checkmark.disabled && styles.checkDisabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: checkmark.isWatched, disabled: checkmark.disabled }}
              accessibilityLabel={checkmark.disabled ? "Hasn't aired yet" : checkmark.isWatched ? 'Mark as unwatched' : 'Mark as watched'}
            >
              <WatchTick tick={tick} size={34} highlighted={highlighted} />
            </Pressable>
          )}
        </View>
      </PressableScale>
    </View>
  );
}

// Custom equality (not memo()'s default shallow-props compare) — `checkmark`
// arrives as a fresh object literal from every parent render (see index.tsx/
// movies.tsx's renderGridRow: `checkmark={{ isWatched, disabled, itemId,
// onPress: () => ... }}`), so comparing it by reference would defeat memo()
// on every single grid render regardless of whether anything user-visible
// actually changed — the exact "checkmark object defeats memoization" issue.
// Compares checkmark's own fields by value instead, and deliberately does
// NOT compare checkmark.onPress by reference: when every other field here is
// unchanged too, the still-mounted instance's existing onPress closure was
// built from the same showId/episodeId/etc. a fresh render would produce
// anyway, so calling the "stale" one is behaviorally identical.
function arePropsEqual(prev: ShowPosterCardProps, next: ShowPosterCardProps): boolean {
  return (
    prev.highlightEnabled === next.highlightEnabled &&
    prev.showId === next.showId &&
    prev.title === next.title &&
    prev.posterPath === next.posterPath &&
    prev.label === next.label &&
    prev.named === next.named &&
    prev.note === next.note &&
    prev.noteHot === next.noteHot &&
    prev.subtitle === next.subtitle &&
    prev.progressPercentage === next.progressPercentage &&
    prev.checkmark?.isWatched === next.checkmark?.isWatched &&
    prev.checkmark?.disabled === next.checkmark?.disabled &&
    prev.checkmark?.itemId === next.checkmark?.itemId
  );
}

export default memo(ShowPosterCardComponent, arePropsEqual);

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 5, paddingVertical: 6 },
  posterFrame: { width: '100%', aspectRatio: 2 / 3, borderRadius: 14, overflow: 'hidden', justifyContent: 'center' },
  name: { padding: 8, fontSize: 13, lineHeight: 17, fontWeight: '700', textAlign: 'center' },
  track: { marginTop: 8, marginHorizontal: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, minHeight: 36, marginTop: 6, marginHorizontal: 1 },
  under: { marginTop: 7, marginHorizontal: 1, fontSize: 13, lineHeight: 17, fontWeight: '700' },
  // No tick to make room for: the words sit right under the bar.
  footPlain: { minHeight: 20 },
  footNamed: { marginTop: 0, minHeight: 34, alignItems: 'flex-start' },
  labelNamed: { fontSize: 12, fontWeight: '600' },
  words: { flex: 1 },
  label: { fontSize: 13, lineHeight: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  note: { fontSize: 12, lineHeight: 15, fontWeight: '600' },
  checkDisabled: { opacity: 0.35 },
});
