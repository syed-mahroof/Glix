// client-mobile/components/AchievementCard.tsx
import { LinearGradient } from 'expo-linear-gradient';
import { Award } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import type { AchievementItem } from '../store/watchStore';
import { BADGE_ICON_MAP } from '../lib/badges';
import { useAppTheme } from '../lib/theme';

/** Earned badges catch the light once as the card appears: one sweep, not a
 *  loop, so a long list never runs dozens of endless animations. */
function Sheen() {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(250, withTiming(1, { duration: 900, reduceMotion: ReduceMotion.System }));
  }, [t]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -48 + t.value * 96 }, { rotate: '20deg' }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.sheen, style]}>
      <LinearGradient
        colors={['transparent', 'rgba(255,255,255,0.55)', 'transparent']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

interface AchievementCardProps {
  item: AchievementItem;
}

export default function AchievementCard({ item }: AchievementCardProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const IconComponent = BADGE_ICON_MAP[item.icon] ?? Award;
  const earned = item.earned;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.glassFill, borderColor: earned ? c.accentDim : c.hairline },
      ]}
    >
      <View
        style={[
          styles.iconWrap,
          { backgroundColor: earned ? c.accentDim : c.trackRing },
        ]}
      >
        <IconComponent
          color={earned ? c.accentInk : c.textTertiary}
          size={22}
          strokeWidth={1.75}
        />
        {earned && <Sheen />}
      </View>

      <View style={styles.body}>
        <Text style={[styles.label, { color: earned ? c.textPrimary : c.textTertiary }]} numberOfLines={1}>
          {earned ? item.label : '???'}
        </Text>
        <Text style={[styles.desc, { color: c.textSecondary }]} numberOfLines={2}>
          {earned ? item.description : item.progress_label}
        </Text>

        {/* Progress bar */}
        <View style={[styles.progressTrack, { backgroundColor: c.trackRing }]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.min(item.progress * 100, 100)}%`,
                backgroundColor: c.accentFill,
                opacity: earned ? 1 : 0.45,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 14,
    gap: 12,
    alignItems: 'center',
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    top: -12,
    bottom: -12,
    width: 26,
  },
  body: {
    flex: 1,
    gap: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  desc: {
    fontSize: 11,
    lineHeight: 15,
  },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    marginTop: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: 3,
    borderRadius: 2,
  },
});
