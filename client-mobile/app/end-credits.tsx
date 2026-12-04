// client-mobile/app/end-credits.tsx
// End Credits route: loads one year (?year=, default the year in season, else
// this year) and plays it with components/EndCreditsStory.tsx.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { Film, X } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import EndCreditsStory from '../components/EndCreditsStory';
import ErrorState from '../components/ErrorState';
import PressableScale from '../components/PressableScale';
import { endCreditsYear } from '../lib/endCredits';
import { useAppTheme } from '../lib/theme';
import { hasCredits, useEndCreditsReview } from '../lib/useEndCredits';
import { useListsStore } from '../store/listsStore';

export default function EndCreditsScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || endCreditsYear(new Date()) || new Date().getFullYear();
  const { review, error, retry } = useEndCreditsReview(year);
  const theater = useListsStore((s) => s.theaterByYear[String(year)]);
  const fetchTheater = useListsStore((s) => s.fetchTheater);
  useEffect(() => { fetchTheater(year); }, [year, fetchTheater]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (review && hasCredits(review)) {
    return <EndCreditsStory review={review} theater={theater} onClose={close}
      onBreakdown={() => router.replace(`/year-review?year=${year}` as any)} />;
  }
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]}>
      <PressableScale onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close End Credits">
        <X color={c.textPrimary} size={22} />
      </PressableScale>
      <View style={styles.center}>
        {error ? <ErrorState message={error} onRetry={retry} />
          : !review ? <><ActivityIndicator size="large" color={c.accentInk} /><Text style={{ color: c.textSecondary }}>Rolling the credits…</Text></>
          : <><Film color={c.accentInk} size={40} /><Text style={[styles.title, { color: c.textPrimary }]}>No credits to roll yet</Text>
            <Text style={{ color: c.textSecondary }}>Nothing logged in {year}. Watch something and come back.</Text></>}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-end', marginRight: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 32 },
  title: { fontSize: 20, fontWeight: '800' },
});
