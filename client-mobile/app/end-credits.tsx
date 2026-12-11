// client-mobile/app/end-credits.tsx
// End Credits route: loads one year (?year=, default the year in season, else
// this year) and plays it with components/endCredits/EditionPlayer.tsx.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { Film, X } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ErrorState from '../components/ErrorState';
import EditionPlayer from '../components/endCredits/EditionPlayer';
import PressableScale from '../components/PressableScale';
import { endCreditsUnlocked, endCreditsYear } from '../lib/endCredits';
import { previewAllowed, previewOverride } from '../lib/endCreditsPreview';
import { useAppTheme } from '../lib/theme';
import { hasCredits, releaseEndCreditsYear, useEndCreditsReview } from '../lib/useEndCredits';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { useListsStore } from '../store/listsStore';

export default function EndCreditsScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const params = useLocalSearchParams<{ year?: string; edition?: string; look?: string; sample?: string }>();
  const year = Number(params.year) || endCreditsYear(new Date()) || new Date().getFullYear();
  const override = previewOverride(params, previewAllowed());
  const locked = !override && !endCreditsUnlocked(year, new Date());
  const { review: fetched, error, retry } = useEndCreditsReview(locked || override?.sample ? null : year);
  const review = override?.sample === 'worst' ? { ...WORST_CASE_REVIEW, year } : override?.sample ? { ...SAMPLE_REVIEW, year } : fetched;
  const theater = useListsStore((s) => s.theaterByYear[String(year)]);
  const fetchTheater = useListsStore((s) => s.fetchTheater);
  useEffect(() => { if (!locked) fetchTheater(year); }, [year, locked, fetchTheater]);
  // Out of season the review must not linger in memory; in season the banner shares the entry.
  useEffect(() => () => { if (endCreditsYear(new Date()) == null) releaseEndCreditsYear(year); }, [year]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (review && hasCredits(review)) {
    return <EditionPlayer review={review} theater={theater} year={year} override={override} onClose={close}
      onBreakdown={() => router.replace(`/year-review?year=${year}` as any)} />;
  }
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]}>
      <PressableScale onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close End Credits">
        <X color={c.textPrimary} size={22} />
      </PressableScale>
      <View style={styles.center}>
        {locked ? <><Film color={c.accentInk} size={40} /><Text style={[styles.title, { color: c.textPrimary }]}>Your {year} End Credits arrive Dec 1</Text></>
          : error ? <ErrorState message={error} onRetry={retry} />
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
