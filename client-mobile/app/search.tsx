// client-mobile/app/search.tsx
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { ArrowLeft, SearchIcon, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import api from '../lib/api';
import axios from 'axios';

import PressableScale from '../components/PressableScale';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { useDiscoverStore } from '../store/discoverStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

const DEBOUNCE_MS = 400;
const MIN_QUERY_LENGTH = 2;
const HINT_MS = 2800;

/** Placeholder that cycles through trending show titles ("Try "Severance"")
 *  so the empty field suggests something to type. Sits over the input with
 *  pointerEvents none; plain "Search shows" under Reduce Motion or before
 *  the Discover feed has loaded. */
function RotatingHint({ titles, color }: { titles: string[]; color: string }) {
  const still = usePrefersReducedMotion();
  const [i, setI] = useState(0);
  const cycling = !still && titles.length > 1;
  useEffect(() => {
    if (!cycling) return;
    const t = setInterval(() => setI((n) => (n + 1) % titles.length), HINT_MS);
    return () => clearInterval(t);
  }, [cycling, titles.length]);
  const text = still || !titles.length ? 'Search shows' : `Try “${titles[i % titles.length]}”`;
  return (
    <View pointerEvents="none" style={styles.hint}>
      <Animated.Text key={text} entering={cycling ? FadeInDown.duration(260) : undefined} exiting={cycling ? FadeOutUp.duration(200) : undefined}
        style={[styles.hintText, { color }]} numberOfLines={1}>{text}</Animated.Text>
    </View>
  );
}

interface SearchResult {
  tmdb_id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  first_air_date: string | null;
  vote_average: number;
}

export default function SearchScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped per search and per clear; an older, slower answer is dropped.
  const searchSeq = useRef(0);
  const tvFeed = useDiscoverStore((st) => st.feedData.tv);
  const hintTitles = useMemo(() => (tvFeed?.hero ?? []).slice(0, 6).map((h) => h.title), [tvFeed]);

  const runSearch = useCallback(async (text: string) => {
    const seq = ++searchSeq.current;
    setIsSearching(true);
    setError(null);
    try {
      const response = await api.get(`/search/shows/`, {
        params: { query: text, page: 1 },
      });
      if (seq !== searchSeq.current) return;
      setResults(response.data.results ?? []);
    } catch (err) {
      if (seq !== searchSeq.current) return;
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.detail ?? 'Search failed. Try again.');
      } else {
        setError('Search failed. Try again.');
      }
      setResults([]);
    } finally {
      if (seq === searchSeq.current) setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      searchSeq.current += 1;
      setResults([]);
      setIsSearching(false);
      return;
    }

    debounceRef.current = setTimeout(() => {
      runSearch(trimmed);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, runSearch]);

  const handleResultPress = (tmdbId: number) => {
    router.push(`/show/${tmdbId}`);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]}>
      <View style={styles.header}>
        <PressableScale
          onPress={() => router.back()}
          hitSlop={8}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft color={c.textPrimary} size={22} />
        </PressableScale>
        <View style={[styles.inputRow, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
          <SearchIcon color={c.textTertiary} size={18} />
          <View style={styles.inputWrap}>
          {query.length === 0 && <RotatingHint titles={hintTitles} color={c.textTertiary} />}
          <TextInput
            style={[styles.input, { color: c.textPrimary }]}
            accessibilityLabel="Search shows"
            value={query}
            onChangeText={setQuery}
            autoFocus
            autoCapitalize="none"
            returnKeyType="search"
          />
          </View>
          {query.length > 0 && (
            <PressableScale
              onPress={() => setQuery('')}
              hitSlop={13}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <X color={c.textTertiary} size={18} />
            </PressableScale>
          )}
        </View>
      </View>

      {error && (
        <View style={[styles.errorBanner, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}>
          <Text style={[styles.errorText, { color: c.negative }]}>{error}</Text>
        </View>
      )}

      {isSearching ? (
        <View style={styles.centered}>
          <ActivityIndicator color={c.accentInk} size="large" />
        </View>
      ) : query.trim().length < MIN_QUERY_LENGTH ? (
        <View style={styles.centered}>
          <Text style={[styles.emptyText, { color: c.textSecondary }]}>Search TMDB for a show to start tracking.</Text>
        </View>
      ) : results.length === 0 ? (
        <View style={styles.centered}>
          <Text style={[styles.emptyText, { color: c.textSecondary }]}>No shows found for "{query.trim()}".</Text>
        </View>
      ) : (
        <FlashList
          data={results}
          keyExtractor={(item) => String(item.tmdb_id)}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <PressableScale
              style={[styles.resultRow, { backgroundColor: c.glassFill, borderColor: c.hairline }]}
              onPress={() => handleResultPress(item.tmdb_id)}
            >
              <Image
                source={
                  item.poster_path ? { uri: `${POSTER_BASE_URL}${item.poster_path}` } : undefined
                }
                style={[styles.poster, { backgroundColor: c.bgElevated }]}
                contentFit="cover"
                transition={150}
                recyclingKey={String(item.tmdb_id)}
                cachePolicy="memory-disk"
              />
              <View style={styles.resultTextColumn}>
                <Text style={[styles.resultTitle, { color: c.textPrimary }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={[styles.resultMeta, { color: c.accentInk }]} numberOfLines={1}>
                  {item.first_air_date ? item.first_air_date.slice(0, 4) : 'TBA'}
                  {'  ·  '}
                  {'\u2605'} {item.vote_average.toFixed(1)}
                </Text>
                <Text style={[styles.resultOverview, { color: c.textSecondary }]} numberOfLines={2}>
                  {item.overview || 'No description available.'}
                </Text>
              </View>
            </PressableScale>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 44,
  },
  inputWrap: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' },
  input: {
    flex: 1,
    fontSize: 15,
  },
  hint: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', overflow: 'hidden' },
  hintText: { fontSize: 15 },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 12,
  },
  resultRow: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 10,
  },
  poster: {
    width: 56,
    height: 84,
    borderRadius: 8,
  },
  resultTextColumn: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  resultTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  resultMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  resultOverview: {
    fontSize: 12,
    lineHeight: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  errorBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: {
    fontSize: 13,
  },
});