// client-mobile/app/community.tsx
// Phase 74: restructured from a single comment aggregator into a hub with
// Discussions | Activity | People segments. Phase 75.6: Discussions was a
// client-side fan-out (up to 8 parallel GET /comments/?show_id= requests,
// one per tracked show, merged in JS) — replaced with a single call to the
// backend's own GET /comments/feed/ (CommentFeedView), which does the same
// "recent comments across your tracked shows" query server-side in one
// round trip instead of eight.

import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { Search, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ActivityRow from '../components/ActivityRow';
import { CommentCard, episodeCode } from '../components/CommentCard';
import ErrorState from '../components/ErrorState';
import PageHead from '../components/PageHead';
import PressableScale from '../components/PressableScale';
import { CommentItem } from '../components/ReplyCard';
import { SegmentedControl } from '../components/SegmentedControl';
import UserRow from '../components/UserRow';
import { api } from '../lib/api';
import { extractErrorMessage } from '../lib/errors';
import { useAppTheme } from '../lib/theme';
import { useColdStartHint } from '../lib/warmup';
import { useSocialStore } from '../store/socialStore';
import HaloGlow from '../components/HaloGlow';

interface PaginatedComments {
  results: CommentItem[];
}

type Segment = 'discussions' | 'activity' | 'people';

function DiscussionsTab() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  const [feed, setFeed] = useState<CommentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    setError(null);
    try {
      const response = await api.get<PaginatedComments>('/comments/feed/', { params: { page: 1 } });
      setFeed(response.data.results);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  // The thread the comment is in: its episode's, or its show's.
  const openThread = ({ about, show, episode }: CommentItem) => {
    const id = about?.show ?? show;
    if (!id) return;
    const params: Record<string, string> = { id: String(id) };
    if (about) {
      params.title = about.title;
      if (about.poster_path) params.art = about.poster_path;
      const code = episodeCode(about);
      if (episode && code) {
        params.episode = String(episode);
        params.label = code;
      }
    }
    router.push({ pathname: '/show/[id]/comments', params: params as { id: string } });
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadFeed();
    setIsRefreshing(false);
  };

  // Community has no persisted fallback — same reasoning as Discover's own
  // useColdStartHint call (lib/warmup.ts), a fresh Render redeploy leaves
  // this tab's first-ever fetch with nothing to show but a bare spinner
  // for however long the free-tier dyno takes to wake.
  const isWakingBackend = useColdStartHint(isLoading);

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={c.accentInk} size="large" />
        {isWakingBackend && (
          <Text style={[styles.wakingText, { color: c.textTertiary }]}>
            Waking up the server — this can take up to a minute.
          </Text>
        )}
      </View>
    );
  }

  return (
    <FlashList
      maintainVisibleContentPosition={{ disabled: true }}
      data={feed}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
      ListHeaderComponent={
        error && feed.length > 0 ? (
          <View style={[styles.errorBanner, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}>
            <Text style={[styles.errorBannerText, { color: c.negative }]}>{error}</Text>
          </View>
        ) : feed.length === 0 ? null : (
          <Text style={[styles.subtitle, { color: c.textSecondary }]}>Recent comments from shows you're tracking</Text>
        )
      }
      ListEmptyComponent={
        error ? (
          <ErrorState message={error} onRetry={handleRefresh} />
        ) : (
          <View style={styles.centered}>
            <Text style={[styles.emptyText, { color: c.textSecondary }]}>
              Add shows to your watchlist to see their discussions here.
            </Text>
          </View>
        )
      }
      renderItem={({ item }) => (
        <View style={styles.cardWrap}>
          <CommentCard
            comment={item}
            onPress={() => openThread(item)}
          />
        </View>
      )}
    />
  );
}

function ActivityTab() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const activityFeed = useSocialStore((s) => s.activityFeed);
  const activityFeedFetchedAt = useSocialStore((s) => s.activityFeedFetchedAt);
  const isLoadingFeed = useSocialStore((s) => s.isLoadingFeed);
  const hasMoreFeed = useSocialStore((s) => s.hasMoreFeed);
  const feedPage = useSocialStore((s) => s.feedPage);
  const error = useSocialStore((s) => s.error);
  const fetchActivityFeed = useSocialStore((s) => s.fetchActivityFeed);

  useEffect(() => {
    fetchActivityFeed(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isWakingBackend = useColdStartHint(isLoadingFeed && activityFeed.length === 0);

  // C13 stale-while-revalidate: activityFeed can now paint immediately from
  // a persisted snapshot on a cold start (store/socialStore.ts) while
  // fetchActivityFeed(1)'s always-fires-on-mount call above revalidates it
  // in the background — flag it rather than silently presenting old
  // activity as current.
  const isRevalidatingStaleSnapshot =
    isLoadingFeed &&
    activityFeed.length > 0 &&
    activityFeedFetchedAt !== null &&
    Date.now() - activityFeedFetchedAt > 30 * 60 * 1000;

  if (isLoadingFeed && activityFeed.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={c.accentInk} size="large" />
        {isWakingBackend && (
          <Text style={[styles.wakingText, { color: c.textTertiary }]}>
            Waking up the server — this can take up to a minute.
          </Text>
        )}
      </View>
    );
  }

  if (error && activityFeed.length === 0) {
    return <ErrorState message={error} onRetry={() => fetchActivityFeed(1)} />;
  }

  return (
    <FlashList
      maintainVisibleContentPosition={{ disabled: true }}
      data={activityFeed}
      keyExtractor={(item, index) => `${item.media_type}-${item.user_id}-${item.tmdb_id}-${item.updated_at}-${index}`}
      contentContainerStyle={styles.list}
      refreshing={isLoadingFeed && activityFeed.length > 0}
      onRefresh={() => fetchActivityFeed(1)}
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (hasMoreFeed && !isLoadingFeed) fetchActivityFeed(feedPage + 1);
      }}
      ListHeaderComponent={
        isRevalidatingStaleSnapshot ? (
          <View style={styles.updatingBadge}>
            <ActivityIndicator size="small" color={c.textTertiary} />
            <Text style={[styles.updatingText, { color: c.textTertiary }]}>Updating…</Text>
          </View>
        ) : null
      }
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={[styles.emptyText, { color: c.textSecondary }]}>
            Follow people to see what they're watching here.
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.cardWrap}>
          <ActivityRow card={item} />
        </View>
      )}
    />
  );
}

function PeopleTab() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [query, setQuery] = useState('');
  const searchResults = useSocialStore((s) => s.searchResults);
  const isSearching = useSocialStore((s) => s.isSearching);
  const searchError = useSocialStore((s) => s.searchError);
  const searchUsers = useSocialStore((s) => s.searchUsers);
  const clearSearch = useSocialStore((s) => s.clearSearch);

  useEffect(() => {
    const handle = setTimeout(() => {
      searchUsers(query);
    }, 300);
    return () => clearTimeout(handle);
  }, [query, searchUsers]);

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.searchBar, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
        <Search color={c.textTertiary} size={16} strokeWidth={2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search people by username"
          placeholderTextColor={c.textTertiary}
          style={[styles.searchInput, { color: c.textPrimary }]}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {query.length > 0 && (
          <PressableScale
            accessibilityLabel="Clear search"
            onPress={() => {
              setQuery('');
              clearSearch();
            }}
            hitSlop={8}
          >
            <X color={c.textTertiary} size={16} />
          </PressableScale>
        )}
      </View>

      {isSearching && searchResults.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator color={c.accentInk} size="large" />
        </View>
      ) : searchError ? (
        <View style={styles.centered}>
          <Text style={[styles.emptyText, { color: c.textSecondary }]}>{searchError}</Text>
        </View>
      ) : (
        <FlashList
          maintainVisibleContentPosition={{ disabled: true }}
          data={searchResults}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <UserRow
              username={item.username}
              profilePicture={item.profile_picture}
              isFollowing={item.is_following}
              isSelf={item.is_self}
            />
          )}
          ListEmptyComponent={
            <View style={styles.centered}>
              <Text style={[styles.emptyText, { color: c.textSecondary }]}>
                {query.trim().length < 2 ? 'Type at least 2 characters to search.' : 'No users found.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

export default function CommunityScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [segment, setSegment] = useState<Segment>('discussions');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      <HaloGlow variant="subtle" />
      <PageHead title="Community" />

      <View style={styles.segmentWrap}>
        <SegmentedControl
          segments={[
            { value: 'discussions', label: 'Discussions' },
            { value: 'activity', label: 'Activity' },
            { value: 'people', label: 'People' },
          ]}
          selectedValue={segment}
          onValueChange={(v) => setSegment(v as Segment)}
        />
      </View>

      {segment === 'discussions' && <DiscussionsTab />}
      {segment === 'activity' && <ActivityTab />}
      {segment === 'people' && <PeopleTab />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  segmentWrap: {
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    padding: 0,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
    gap: 12,
  },
  wakingText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  updatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  updatingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  subtitle: {
    fontSize: 12,
    marginBottom: 14,
  },
  cardWrap: {
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  errorBanner: {
    marginBottom: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorBannerText: {
    fontSize: 12,
  },
});
