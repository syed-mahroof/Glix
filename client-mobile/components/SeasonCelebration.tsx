import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { CompletedShowInfo } from '../store/watchStore';
import { useAppTheme } from '../lib/theme';
import { usePrefersReducedMotion } from '../lib/motion';

export default function SeasonCelebration({ info, dismiss }: { info: CompletedShowInfo; dismiss: () => void }) {
  const reduced = usePrefersReducedMotion();
  const { theme: { colors: c } } = useAppTheme();
  const progress = useSharedValue(0);
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  useEffect(() => {
    progress.value = reduced ? 1 : withTiming(1, { duration: 850 });
    const timer = setTimeout(dismiss, 2600);
    return () => clearTimeout(timer);
  }, [info, reduced, dismiss, progress]);
  if (!info.season) return null;
  const { number, count, minutes, backdrop } = info.season;
  const art = backdrop || info.posterPath;
  return <Modal transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={dismiss} statusBarTranslucent>
    <Pressable accessibilityRole="button" accessibilityHint="Dismiss" onPress={dismiss}
      style={{ flex: 1, backgroundColor: '#080808' }}>
      {art && <Image source={{ uri: 'https://image.tmdb.org/t/p/w780' + art }} style={StyleSheet.absoluteFill} contentFit="cover" />}
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', justifyContent: 'center', padding: 30 }}>
        <Animated.View entering={reduced ? undefined : FadeIn.duration(350)} style={{ gap: 14, alignItems: 'center' }}>
          <Text style={{ color: c.accentFill, fontSize: 13, letterSpacing: 2, fontWeight: '700' }}>SEASON COMPLETE</Text>
          <Text style={{ color: 'white', fontSize: 58, fontWeight: '800' }}>{count} / {count}</Text>
          <Text style={{ color: 'white', fontSize: 18, textAlign: 'center', fontWeight: '600' }}>{info.title} · Season {number}</Text>
          <View style={{ width: '100%', height: 5, backgroundColor: '#ffffff40', borderRadius: 3 }}>
            <Animated.View style={[{ height: 5, backgroundColor: c.accentFill, borderRadius: 3 }, fill]} />
          </View>
          {minutes != null && <Text style={{ color: 'white' }}>{count} {count === 1 ? 'episode' : 'episodes'} · {Math.floor(minutes / 60) || ''}{minutes >= 60 ? 'h ' : ''}{minutes % 60}m watched</Text>}
        </Animated.View>
      </View>
    </Pressable>
  </Modal>;
}
