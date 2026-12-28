// The round "mark watched" button of the Upcoming views: the same tick the
// Shows and Movies tabs draw, then the change is saved.

import * as Haptics from 'expo-haptics';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { isReduceMotionEnabled } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { useDeferredCommit } from '../lib/useDeferredCommit';
import PressableScale from './PressableScale';
import WatchTick, { TICK_MS, useWatchTick } from './WatchTick';

export default function TickButton({ id, label, onPress, size = 40, lime = false, onArt = false }: {
  /** The episode: a recycled cell clears the tick when this changes. */
  id: number;
  label: string;
  onPress: () => void;
  size?: number;
  /** Lime ring, for the release that is out now. */
  lime?: boolean;
  /** On a picture: a dark disc behind the ring. */
  onArt?: boolean;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const tick = useWatchTick(false);
  const commit = useDeferredCommit(id);
  useEffect(() => tick.settle(false), [id, tick]);
  const reach = Math.max(0, Math.ceil((48 - size) / 2));

  return (
    <PressableScale
      onPress={(event) => {
        event.stopPropagation();
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        if (isReduceMotionEnabled()) { onPress(); return; }
        tick.play(true);
        commit(onPress, TICK_MS);
      }}
      hitSlop={reach}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[{ borderRadius: size / 2 }, onArt && styles.art, lime && { borderWidth: 1.5, borderColor: c.accentInk }]}>
        <WatchTick tick={tick} size={size} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  art: { backgroundColor: 'rgba(0, 0, 0, 0.6)' },
});
