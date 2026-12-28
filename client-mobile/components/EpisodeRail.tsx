// The season as a row of numbers on the episode page. A tap opens that
// episode in place. A FlatList, because a season can hold hundreds.

import React, { useEffect, useRef } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { pad } from '../lib/dateFormat';
import { usePrefersReducedMotion } from '../lib/motion';
import type { ThemeColors } from '../lib/theme';
import type { Episode } from '../store/watchStore';
import PressableScale from './PressableScale';

const GAP = 6;
const CHIP = 44;
const CURRENT = 60;

export default function EpisodeRail({ episodes, currentId, isWatched, hasAired, onOpen, colors: c }: {
  episodes: Episode[];
  currentId: number;
  isWatched: (episode: Episode) => boolean;
  hasAired: (episode: Episode) => boolean;
  onOpen: (episode: Episode) => void;
  /** The strip lies on the photo, so the page picks its colours. */
  colors: ThemeColors;
}) {
  const still = usePrefersReducedMotion();
  const list = useRef<FlatList<Episode>>(null);
  const index = Math.max(0, episodes.findIndex((ep) => ep.tmdb_id === currentId));

  useEffect(() => {
    list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: !still });
  }, [index, still]);

  return (
    <FlatList
      ref={list}
      horizontal
      data={episodes}
      extraData={[currentId, isWatched]}
      keyExtractor={(ep) => String(ep.tmdb_id)}
      showsHorizontalScrollIndicator={false}
      initialScrollIndex={Math.max(0, index - 3)}
      getItemLayout={(_, i) => ({ length: (i === index ? CURRENT : CHIP) + GAP, offset: i * (CHIP + GAP) + (i > index ? CURRENT - CHIP : 0), index: i })}
      style={styles.rail}
      contentContainerStyle={styles.content}
      renderItem={({ item }) => {
        const current = item.tmdb_id === currentId;
        const watched = isWatched(item);
        const aired = hasAired(item);
        return (
          <PressableScale
            onPress={() => { if (!current) onOpen(item); }}
            accessibilityRole="button"
            accessibilityLabel={`Episode ${item.episode_number}${watched ? ', watched' : aired ? '' : ', not aired yet'}`}
            accessibilityState={{ selected: current }}
            style={[styles.touch, { minWidth: current ? CURRENT : CHIP }]}
          >
            <View style={[
              styles.chip,
              { backgroundColor: watched ? c.accentDim : c.glassFill },
              !aired && !watched && { backgroundColor: 'transparent', borderWidth: 1, borderColor: c.hairline },
              current && { borderWidth: 2, borderColor: c.textPrimary },
            ]}>
              <Text maxFontSizeMultiplier={1.3} style={[styles.number, { color: current ? c.textPrimary : watched ? c.accentInk : aired ? c.textSecondary : c.textTertiary }]}>
                {pad(item.episode_number)}
              </Text>
            </View>
          </PressableScale>
        );
      }}
    />
  );
}

/** The height the strip takes, so the page does not jump when it arrives. */
export const RAIL_HEIGHT = 48;

const styles = StyleSheet.create({
  rail: { height: RAIL_HEIGHT, flexGrow: 0, marginHorizontal: -20 },
  content: { flexGrow: 1, paddingHorizontal: 20 - GAP / 2 },
  touch: { flexGrow: 1, height: RAIL_HEIGHT, justifyContent: 'center', marginHorizontal: GAP / 2 },
  chip: { height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 13.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
