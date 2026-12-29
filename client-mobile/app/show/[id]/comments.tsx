// client-mobile/app/show/[id]/comments.tsx
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ArtworkWash from '../../../components/ArtworkWash';
import { CommentCard } from '../../../components/CommentCard';
import { CommentComposer } from '../../../components/CommentComposer';
import HaloGlow from '../../../components/HaloGlow';
import PageHead from '../../../components/PageHead';
import { CommentItem } from '../../../components/ReplyCard';
import { api } from '../../../lib/api';
import { extractErrorMessage } from '../../../lib/errors';
import { useAppTheme } from '../../../lib/theme';

interface PaginatedComments {
  count: number;
  total_pages: number;
  current_page: number;
  next: string | null;
  previous: string | null;
  results: CommentItem[];
}

export default function ShowCommentsScreen() {
  const { theme } = useAppTheme();
  const c = theme.colors;
  // `episode` and `label` come from the episode page: the same thread, for
  // one episode. `title` and `art` name and colour the page after its show.
  const { id, episode, label, title, art } = useLocalSearchParams<{ id: string; episode?: string; label?: string; title?: string; art?: string }>();
  const showId = Number(id);
  const episodeId = episode ? Number(episode) : null;

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [nextPage, setNextPage] = useState<number | null>(2);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFirstPage = useCallback(async () => {
    if (Number.isNaN(showId)) {
      setError('Invalid show id.');
      setIsLoading(false);
      return;
    }
    setError(null);
    try {
      const response = await api.get<PaginatedComments>('/comments/', {
        params: { ...(episodeId ? { episode_id: episodeId } : { show_id: showId }), page: 1 },
      });
      setComments(response.data.results);
      setTotalCount(response.data.count);
      setNextPage(response.data.next ? 2 : null);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [showId, episodeId]);

  useEffect(() => {
    loadFirstPage();
  }, [loadFirstPage]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadFirstPage();
    setIsRefreshing(false);
  };

  const handleLoadMore = async () => {
    if (nextPage === null || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const response = await api.get<PaginatedComments>('/comments/', {
        params: { ...(episodeId ? { episode_id: episodeId } : { show_id: showId }), page: nextPage },
      });
      setComments((prev) => [...prev, ...response.data.results]);
      setNextPage(response.data.next ? nextPage + 1 : null);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handlePostComment = async (body: string, isSpoiler: boolean) => {
    const response = await api.post<CommentItem>('/comments/', {
      ...(episodeId ? { episode: episodeId } : { show: showId }),
      body,
      is_spoiler: isSpoiler,
    });
    setComments((prev) => [response.data, ...prev]);
    setTotalCount((prev) => prev + 1);
  };

  // No count until the thread was read: "0 comments" would be a guess.
  const count = isLoading || (error && !comments.length) ? null : `${totalCount} ${totalCount === 1 ? 'comment' : 'comments'}`;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={['top']}>
      {art ? <ArtworkWash path={art} artHeight={0} washHeight={440} /> : <HaloGlow variant="subtle" />}
      <PageHead title="Comments" sub={[title, label, count].filter(Boolean).join(' · ')} />

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={c.accentInk} size="large" />
        </View>
      ) : (
        <FlashList
          maintainVisibleContentPosition={{ disabled: true }}
          data={comments}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          onEndReachedThreshold={0.4}
          onEndReached={handleLoadMore}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              {error && (
                <View style={[styles.errorBanner, { backgroundColor: c.negativeDim, borderColor: c.negativeBorder }]}>
                  <Text style={[styles.errorBannerText, { color: c.negative }]}>{error}</Text>
                </View>
              )}
              <CommentComposer onSubmit={handlePostComment} placeholder="Share your thoughts..." />
            </View>
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <Text style={[styles.emptyText, { color: c.textSecondary }]}>No comments yet. Be the first.</Text>
            </View>
          }
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator color={c.accentInk} size="small" />
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <View style={styles.cardWrap}>
              <CommentCard comment={item} spoils={label ?? title} />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  listHeader: {
    gap: 12,
    marginBottom: 16,
  },
  cardWrap: {
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  footerLoader: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  errorBanner: {
    padding: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorBannerText: {
    fontSize: 12,
  },
});