import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronDown, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { api } from '../lib/api';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { useWatchStore } from '../store/watchStore';
import GlassSurface from './GlassSurface';
import PressableScale from './PressableScale';
import { ProgressRing } from './ProgressRing';

type Match = {
  shared: number;
  agreed: number;
  favourites: { kind: 'show' | 'movie'; title: string; tmdb_id: number; poster_path: string | null }[];
};

function Reveal({ result }: { result: Match }) {
  const { theme: { colors: c } } = useAppTheme();
  const router = useRouter();
  const reduced = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(reduced);
  const [expanded, setExpanded] = useState(false);
  const angle = useSharedValue(0);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  useEffect(() => {
    const frame = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const { shared, agreed, favourites } = result;
  if (!shared) return <Text style={{ color: c.textSecondary }}>No ratings in common yet. Rate the same movie or show to see a match.</Text>;
  const score = Math.round(100 * agreed / shared);
  return <View style={{ gap: 16 }}>
    <View style={styles.row}>
      <ProgressRing size={100} strokeWidth={7} labelFontSize={25} showLabel percentage={revealed ? score : 0} celebrate={!reduced} />
      <Animated.View entering={reduced ? undefined : FadeInUp.delay(160).duration(260)} style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.heading, { color: c.textPrimary }]}>{agreed} of {shared} agree</Text>
        <Text style={{ color: c.textSecondary }}>You rated these titles within one star of each other.</Text>
      </Animated.View>
    </View>
    {favourites.length > 0 && <PressableScale accessibilityRole="button" accessibilityState={{ expanded }}
      onPress={() => {
        angle.value = reduced ? (expanded ? 0 : 180) : withTiming(expanded ? 0 : 180, { duration: 180 });
        setExpanded(!expanded);
      }} style={[styles.row, { paddingVertical: 9 }]}>
      <Text style={{ color: c.accentInk, fontWeight: '700', flex: 1 }}>Shared favourites</Text>
      <Animated.View style={chevron}><ChevronDown color={c.accentInk} size={19} /></Animated.View>
    </PressableScale>}
    {expanded && <View style={{ gap: 10 }}>
      <Text style={{ color: c.textSecondary }}>You both gave these at least 4 stars.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {favourites.map((item, i) => <Animated.View key={item.kind + item.tmdb_id}
          entering={reduced ? undefined : FadeInDown.delay(Math.min(i, 4) * 55).duration(250)}>
          <PressableScale accessibilityRole="button" accessibilityLabel={item.title} style={{ width: 96, gap: 6 }}
            onPress={() => router.push(item.kind === 'movie' ? `/movie/${item.tmdb_id}` : `/show/${item.tmdb_id}`)}>
            <Image source={item.poster_path ? { uri: 'https://image.tmdb.org/t/p/w185' + item.poster_path } : undefined}
              style={{ width: 96, height: 144, backgroundColor: c.glassFill, borderRadius: 12 }} />
            <Text numberOfLines={2} style={{ color: c.textPrimary, fontWeight: '600', fontSize: 13 }}>{item.title}</Text>
          </PressableScale>
        </Animated.View>)}
      </ScrollView>
    </View>}
  </View>;
}

export default function TasteComparison({ username }: { username: string }) {
  const { theme: { colors: c } } = useAppTheme();
  const router = useRouter();
  const profile = useWatchStore(s => s.profile);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Match | string | null>(null);
  const enabled = !!profile?.share_taste && !profile.is_private;

  useFocusEffect(useCallback(() => {
    if (!open || !enabled) return;
    let active = true;
    api.get<Match>(`/users/${encodeURIComponent(username)}/taste/`).then(({ data }) => {
      if (active) setResult(data);
    }).catch(error => {
      if (active) setResult(error.response?.status === 404 ? 'Comparison is unavailable. Both people need to opt in.' :
        'Could not compare right now. Close and reopen to try again.');
    });
    return () => { active = false; setResult(null); };
  }, [open, enabled, username, profile?.id]));

  return <GlassSurface radius={18} style={{ padding: 16, gap: 14, marginTop: 16 }}>
    <PressableScale accessibilityRole="button" accessibilityState={{ expanded: open }}
      style={styles.row} onPress={() => setOpen(!open)}>
      <Sparkles size={20} color={c.accentInk} />
      <Text style={[styles.heading, { color: c.textPrimary, flex: 1 }]}>Compare taste</Text>
      <ChevronDown size={20} color={c.textSecondary} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
    </PressableScale>
    {open && (!enabled ? <View style={{ gap: 10 }}>
      <Text style={{ color: c.textSecondary }}>Both accounts must be public and have Taste comparison enabled in Settings → Privacy.</Text>
      <PressableScale onPress={() => router.push('/settings')} accessibilityRole="button" style={{ paddingVertical: 10 }}>
        <Text style={{ color: c.accentInk, fontWeight: '700' }}>Open settings</Text>
      </PressableScale>
    </View> : !result ? <ActivityIndicator color={c.accentInk} /> :
      typeof result === 'string' ? <Text style={{ color: c.textSecondary }}>{result}</Text> : <Reveal result={result} />)}
  </GlassSurface>;
}

const styles = StyleSheet.create({
  heading: { fontSize: 17, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
