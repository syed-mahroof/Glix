import React from 'react';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown } from 'lucide-react-native';

import { BADGE_META } from '../lib/badges';
import { usePrefersReducedMotion } from '../lib/motion';
import { avatarSource, profileFrame, type ProfileAppearance } from '../lib/profileAppearance';
import { darkTheme, useAppTheme, withAlpha } from '../lib/theme';

export function ProfileCover({ path, crop = 50, inset = 0 }: { path: string; crop?: number; inset?: number }) {
  const { theme: { colors: c } } = useAppTheme();
  const reduced = usePrefersReducedMotion();
  const height = 263 + inset;
  return (
    // Inside the scroll content, before the header, so the image leaves with it.
    <View pointerEvents="none" testID="profile-cover" style={{ height, marginBottom: -height - 8, marginHorizontal: -20 }}>
      <Image
        testID="profile-cover-image"
        source={{ uri: 'https://image.tmdb.org/t/p/w780' + path }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={{ left: `${crop}%`, top: '50%' }}
        transition={reduced ? 0 : 240}
        cachePolicy="memory-disk"
      />
      <LinearGradient
        colors={[withAlpha(darkTheme.colors.bg, 0.70), withAlpha(darkTheme.colors.bg, 0.12), withAlpha(c.bg, 0.12), c.bg]}
        locations={[0, 0.36, 0.61, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

export function ProfileCoverStatusBar({ height }: { height: number }) {
  const focused = useIsFocused();
  return (
    <View pointerEvents="none" style={[styles.statusScrim, { height }]}>
      {focused && <StatusBar style="light" />}
      <LinearGradient colors={[withAlpha(darkTheme.colors.bg, 0.83), withAlpha(darkTheme.colors.bg, 0.42)]}
        style={StyleSheet.absoluteFill} />
    </View>
  );
}

export function ProfileAvatar({ appearance, url, initials, size = 88 }: {
  appearance?: ProfileAppearance; url?: string | null; initials: string; size?: number;
}) {
  const { theme: { colors: c } } = useAppTheme();
  const source = avatarSource(appearance?.avatar, url);
  const frame = profileFrame(appearance, c.accentInk);
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (source) return <Image source={source} contentFit="cover" cachePolicy="memory-disk"
    style={[shape, { borderWidth: 2.5, borderColor: frame, backgroundColor: c.glassFill }]} />;
  return <View style={[shape, styles.initials, { borderColor: frame, backgroundColor: c.glassFill }]}>
    <Text style={{ color: frame, fontSize: size * 0.32, fontWeight: '900' }}>{initials}</Text>
  </View>;
}

export function PinnedProfileBadge({ appearance, earned }: { appearance?: ProfileAppearance; earned?: string[] }) {
  const { theme: { colors: c } } = useAppTheme();
  const badge = appearance?.badge;
  if (!badge || !earned?.includes(badge) || !BADGE_META[badge]) return null;
  const frame = profileFrame(appearance, c.accentInk);
  return <View style={[styles.badge, { backgroundColor: c.glassFillStrong, borderColor: c.hairline }]}>
    <Crown size={12} color={frame} />
    <Text style={{ color: frame, fontSize: 11, fontWeight: '600' }}>{BADGE_META[badge].label}</Text>
  </View>;
}

const styles = StyleSheet.create({
  statusScrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  initials: { alignItems: 'center', justifyContent: 'center', borderWidth: 2.5 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14, paddingHorizontal: 8, paddingVertical: 3 },
});
