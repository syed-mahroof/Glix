// The top of a pushed page: round back button, large title, and one quiet line
// under it. Community, comments and followers use it.

import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';

export default function PageHead({ title, sub }: { title: string; sub?: string }) {
  const router = useRouter();
  const { theme: { colors: c } } = useAppTheme();
  return (
    <View style={styles.row}>
      <PressableScale
        style={[styles.back, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
        onPress={() => router.back()}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <ArrowLeft color={c.textPrimary} size={22} />
      </PressableScale>
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={[styles.sub, { color: c.textSecondary }]} numberOfLines={1}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: 12.5, fontWeight: '600', marginTop: 1 },
});
