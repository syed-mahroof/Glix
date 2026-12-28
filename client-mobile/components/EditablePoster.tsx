import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type ImageStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { Check, Pencil, X } from 'lucide-react-native';
import { api } from '../lib/api';
import { darkTheme, useAppTheme, withAlpha } from '../lib/theme';
import { usePrefersReducedMotion } from '../lib/motion';
import { coverKey, useCovers, useLibraryPoster } from '../store/libraryPosters';
import { useWatchStore } from '../store/watchStore';
import PressableScale from './PressableScale';

const base = 'https://image.tmdb.org/t/p/w342';
const ink = darkTheme.colors;

type Props = {
  kind: 'show' | 'movie';
  id: number;
  original: string | null;
  saved: boolean;
  style: ImageStyle;
};

export default function EditablePoster({ kind, id, original, saved, style }: Props) {
  const { theme: { colors: c } } = useAppTheme();
  const reduced = usePrefersReducedMotion();
  const account = useWatchStore(s => s.profile?.id);
  const insets = useSafeAreaInsets();
  const selected = useLibraryPoster(kind, id, original);
  const path = saved ? selected : original;
  const [options, setOptions] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [undo, setUndo] = useState<{ path: string | null } | null>(null);
  const choose = useCovers(s => s.choose);

  useEffect(() => {
    setOptions([]);
    setOpen(false);
    setUndo(null);
    if (!saved || !account || !id) return;
    let active = true;
    api.get<{ posters: string[] }>(`/library/${kind === 'show' ? 'tv' : kind}/${id}/posters/`)
      .then(({ data }) => { if (active) setOptions(data.posters ?? []); })
      .catch(() => {}); // Missing art must never block the title screen.
    return () => { active = false; };
  }, [account, id, kind, saved]);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [undo]);

  const poster = <Image source={path ? { uri: base + path } : undefined}
    style={[style, { backgroundColor: c.bgElevated, borderColor: c.bg }]}
    contentFit="cover" transition={reduced ? 0 : 200} />;
  const choices = Array.from(new Set([original, ...options, path].filter((p): p is string => !!p)));
  if (!account || !saved || choices.length < 2) return poster;
  const key = coverKey(account, kind, id);

  return <View style={{ alignSelf: 'flex-start' }}>
    <PressableScale accessibilityRole="button" accessibilityLabel="Change library poster" onPress={() => setOpen(true)}>
      {poster}
      <View style={[styles.pencil, { backgroundColor: withAlpha(ink.bg, 0.23), borderColor: withAlpha(ink.textPrimary, 0.45) }]}>
        <BlurView intensity={25} tint="dark" style={StyleSheet.absoluteFill} />
        <Pencil size={14} color={ink.textPrimary} />
      </View>
    </PressableScale>
    {undo && <PressableScale accessibilityRole="button" accessibilityLabel="Undo poster change"
      onPress={() => { choose(key, undo.path); setUndo(null); }}
      style={[styles.undo, { backgroundColor: ink.glassFillStrong }]}>
      <Text style={{ color: ink.accentFill, fontWeight: '700' }}>Undo</Text>
    </PressableScale>}
    <Modal visible={open} transparent animationType={reduced ? 'none' : 'slide'} onRequestClose={() => setOpen(false)}>
      <Pressable accessibilityLabel="Dismiss" style={{ flex: 1, backgroundColor: withAlpha(ink.bg, 0.55) }} onPress={() => setOpen(false)} />
      <View style={{ marginTop: -22, paddingBottom: insets.bottom + 14, backgroundColor: c.bgElevated, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
        <View style={styles.heading}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: c.textPrimary }}>Choose poster</Text>
          <PressableScale accessibilityLabel="Close" hitSlop={12} onPress={() => setOpen(false)}><X color={c.textSecondary} size={22} /></PressableScale>
        </View>
        <Text style={{ marginHorizontal: 20, color: c.textSecondary }}>Tap to change it in your library on this device.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 18, gap: 10 }}>
          {choices.map((option, index) => <PressableScale key={option} accessibilityRole="button"
            accessibilityLabel={option === original ? 'Original poster' : `Poster ${index + 1}`}
            accessibilityState={{ selected: option === path }} onPress={() => {
              setOpen(false);
              if (option === path) return;
              setUndo({ path: path === original ? null : path });
              choose(key, option === original ? null : option);
            }}>
            <Image source={{ uri: base + option }} contentFit="cover"
              style={[styles.option, { borderColor: option === path ? c.accentFill : c.hairline, backgroundColor: c.glassFill }]} />
            {option === path && <View style={[styles.tick, { backgroundColor: c.accentFill }]}><Check color={c.onAccent} size={16} /></View>}
            {option === original && <Text style={{ color: c.textSecondary, textAlign: 'center', marginTop: 6 }}>Original</Text>}
          </PressableScale>)}
        </ScrollView>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  pencil: { position: 'absolute', bottom: 8, right: 8, width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 14, overflow: 'hidden', borderWidth: 1 },
  undo: { position: 'absolute', top: 6, left: 6, padding: 10, borderRadius: 12 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 20, marginTop: 20, marginBottom: 5 },
  option: { width: 104, height: 156, borderRadius: 13, borderWidth: 2 },
  tick: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
