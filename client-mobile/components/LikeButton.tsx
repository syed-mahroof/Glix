// client-mobile/components/LikeButton.tsx
// 2026-12-03: the heart pops (squash, overshoot, settle) with a small lime
// spark when a comment becomes liked. Callers update `liked` optimistically,
// so the heart now stays on screen while the request runs (still disabled
// against double taps) instead of being swapped for a spinner that hid the
// change. Unliking just settles; Reduce Motion skips the pop and spark.
import { Heart } from 'lucide-react-native';
import React, { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import PressableScale from './PressableScale';
import SparkBurst from './SparkBurst';
import { isReduceMotionEnabled } from '../lib/motion';
import { useAppTheme } from '../lib/theme';

export interface LikeButtonProps {
  liked: boolean;
  count: number;
  onToggle: () => Promise<void> | void;
  disabled?: boolean;
  size?: number;
}

function LikeButtonComponent({ liked, count, onToggle, disabled = false, size = 15 }: LikeButtonProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scale = useSharedValue(1);
  const [spark, setSpark] = useState(0);
  const wasLiked = useRef(liked);

  useEffect(() => {
    const became = liked && !wasLiked.current;
    wasLiked.current = liked;
    if (!became || isReduceMotionEnabled()) return;
    scale.value = withSequence(withTiming(0.7, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 320 }));
    setSpark((n) => n + 1);
  }, [liked, scale]);

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handlePress = async () => {
    if (disabled || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onToggle();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PressableScale onPress={handlePress} disabled={disabled || isSubmitting} hitSlop={8} style={styles.row}>
      <Animated.View style={pop}>
        <Heart
          color={liked ? c.accentInk : c.textSecondary}
          fill={liked ? c.accentInk : 'transparent'}
          size={size}
        />
        <SparkBurst trigger={spark} color={c.accentInk} size={size + 10} />
      </Animated.View>
      <View style={styles.countWrap}>
        <Text style={[styles.count, { color: liked ? c.accentInk : c.textSecondary }]}>{count}</Text>
      </View>
    </PressableScale>
  );
}

export const LikeButton = memo(LikeButtonComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
  },
  countWrap: {
    minWidth: 12,
  },
  count: {
    fontSize: 12,
    fontWeight: '600',
  },
});