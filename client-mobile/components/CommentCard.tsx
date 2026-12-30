// client-mobile/components/CommentCard.tsx
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, ChevronUp, X } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { api } from '../lib/api';
import { extractErrorMessage } from '../lib/errors';
import { useAppTheme } from '../lib/theme';
import { CommentActions } from './CommentActions';
import { CommentComposer } from './CommentComposer';
import PressableScale from './PressableScale';
import { CommentItem, ReplyCard, viewReplies } from './ReplyCard';
import { SpoilerOverlay } from './SpoilerOverlay';

const REPORT_REASONS: { value: string; label: string }[] = [
  { value: 'SPAM', label: 'Spam' },
  { value: 'HARASSMENT', label: 'Harassment or abuse' },
  { value: 'SPOILER', label: 'Unmarked spoiler' },
  { value: 'OFF_TOPIC', label: 'Off-topic' },
  { value: 'OTHER', label: 'Other' },
];

interface PaginatedComments {
  count: number;
  total_pages: number;
  current_page: number;
  next: string | null;
  previous: string | null;
  results: CommentItem[];
}

function timeAgo(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(isoDate).toLocaleDateString();
}

type About = NonNullable<CommentItem['about']>;

/** "S03 E06", or undefined for a comment on the whole show. */
export function episodeCode({ season, episode }: About): string | undefined {
  if (season === null || episode === null) return undefined;
  return `S${String(season).padStart(2, '0')} E${String(episode).padStart(2, '0')}`;
}

/** Community mixes shows, so each comment starts with what it is about. */
function AboutRow({ about }: { about: About }) {
  const router = useRouter();
  const { theme: { colors: c } } = useAppTheme();
  const code = episodeCode(about);
  return (
    <PressableScale
      style={[styles.about, { borderBottomColor: c.hairline }]}
      onPress={() => router.push(`/show/${about.show}`)}
      accessibilityRole="button"
      accessibilityLabel={`${about.title}${code ? `, ${code}` : ''}. Open the show`}
    >
      <Image
        source={about.poster_path ? { uri: `https://image.tmdb.org/t/p/w92${about.poster_path}` } : undefined}
        style={[styles.aboutPoster, { backgroundColor: c.bgElevated }]}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={about.poster_path}
      />
      <Text style={[styles.aboutTitle, { color: c.textPrimary }]} numberOfLines={1}>{about.title}</Text>
      {code && <Text style={[styles.aboutCode, { color: c.textSecondary }]}>{code}</Text>}
      <View style={styles.aboutEnd}>
        <ChevronRight color={c.textTertiary} size={18} />
      </View>
    </PressableScale>
  );
}

export interface CommentCardProps {
  comment: CommentItem;
  onPress?: () => void;
  /** What a spoiler here spoils, on a page that is about one thing. */
  spoils?: string;
}

function CommentCardComponent({ comment: initialComment, onPress, spoils }: CommentCardProps) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [comment, setComment] = useState(initialComment);
  // Read from the feed's own row: the answer to an edit does not repeat it.
  const { about } = initialComment;
  const spoiled = about ? episodeCode(about) ?? about.title : spoils;
  const [isReplying, setIsReplying] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isReportVisible, setIsReportVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [replies, setReplies] = useState<CommentItem[]>([]);
  const [areRepliesLoaded, setAreRepliesLoaded] = useState(false);
  const [areRepliesExpanded, setAreRepliesExpanded] = useState(false);
  const [isLoadingReplies, setIsLoadingReplies] = useState(false);

  // Phase 83 perf (FlashList migration): every piece of state above is
  // local to whichever comment this cell currently shows — useState's
  // initializer only runs once per component *instance*, but FlashList
  // reuses instances across rows as it recycles cells during scroll.
  // Without this, a cell recycled for a different comment kept showing the
  // previous comment's optimistic like state, open reply composer,
  // expanded/loaded replies, and even its stale `comment` body — not just
  // a cosmetic glitch, since is_liked_by_user/reply_count could genuinely
  // belong to the wrong comment. Same reset-on-recycle pattern as
  // ShowRow.tsx/EpisodeRow.tsx, keyed on the comment identity actually
  // changing underneath this instance (not on every prop update — an
  // in-place refresh of the same comment intentionally leaves in-progress
  // local state, e.g. optimistic like/edit, untouched, matching this
  // component's pre-existing behavior for that case).
  useEffect(() => {
    setComment(initialComment);
    setIsReplying(false);
    setIsEditing(false);
    setIsReportVisible(false);
    setError(null);
    setReplies([]);
    setAreRepliesLoaded(false);
    setAreRepliesExpanded(false);
    setIsLoadingReplies(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialComment.id]);

  const handleToggleLike = useCallback(async () => {
    const previous = comment;
    setComment((prev) => ({
      ...prev,
      is_liked_by_user: !prev.is_liked_by_user,
      like_count: prev.like_count + (prev.is_liked_by_user ? -1 : 1),
    }));
    try {
      await api.post(`/comments/${comment.id}/like/`);
    } catch (err) {
      setComment(previous);
      setError(extractErrorMessage(err));
    }
  }, [comment]);

  const loadReplies = useCallback(async () => {
    if (isLoadingReplies) return;
    setIsLoadingReplies(true);
    try {
      const response = await api.get<PaginatedComments>(`/comments/${comment.id}/replies/`);
      setReplies(response.data.results);
      setAreRepliesLoaded(true);
      setAreRepliesExpanded(true);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsLoadingReplies(false);
    }
  }, [comment.id, isLoadingReplies]);

  const handleToggleReplies = () => {
    if (!areRepliesLoaded) {
      loadReplies();
    } else {
      setAreRepliesExpanded((prev) => !prev);
    }
  };

  const handleSubmitReply = async (body: string, isSpoiler: boolean) => {
    const response = await api.post<CommentItem>(`/comments/${comment.id}/replies/`, {
      body,
      is_spoiler: isSpoiler,
    });
    setReplies((prev) => [...prev, response.data]);
    setAreRepliesLoaded(true);
    setAreRepliesExpanded(true);
    setComment((prev) => ({ ...prev, reply_count: prev.reply_count + 1 }));
    setIsReplying(false);
  };

  const handleSubmitEdit = async (body: string, isSpoiler: boolean) => {
    const response = await api.patch<CommentItem>(`/comments/${comment.id}/`, {
      body,
      is_spoiler: isSpoiler,
    });
    setComment(response.data);
    setIsEditing(false);
  };

  const handleDelete = () => {
    Alert.alert('Delete comment?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/comments/${comment.id}/`);
            setComment((prev) => ({ ...prev, is_deleted: true }));
          } catch (err) {
            setError(extractErrorMessage(err));
          }
        },
      },
    ]);
  };

  const submitReport = async (reason: string) => {
    setIsReportVisible(false);
    try {
      await api.post(`/comments/${comment.id}/report/`, { reason });
      Alert.alert('Reported', 'Thanks — a moderator will review this.');
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <PressableScale onPress={onPress} disabled={!onPress} style={[styles.card, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
      {about && <AboutRow about={about} />}
      <PressableScale
        style={styles.headerRow}
        onPress={() => router.push(`/user/${comment.user.username}` as any)}
        hitSlop={4}
      >
        {comment.user.profile_picture ? (
          <Image source={{ uri: comment.user.profile_picture }} recyclingKey={comment.user.profile_picture} style={[styles.avatar, { backgroundColor: c.bgElevated }]} />
        ) : (
          <View style={[styles.avatarFallback, { backgroundColor: c.accentDim }]}>
            <Text style={[styles.avatarFallbackText, { color: c.accentInk }]}>
              {comment.user.username.slice(0, 2).toUpperCase()}
            </Text>
          </View>
        )}
        <View style={styles.headerTextColumn}>
          <Text style={[styles.username, { color: c.textPrimary }]} numberOfLines={1}>{comment.user.username}</Text>
          <Text style={[styles.timestamp, { color: c.textTertiary }]}>
            {timeAgo(comment.created_at)}
            {comment.is_edited ? ' · edited' : ''}
          </Text>
        </View>
      </PressableScale>

      {isEditing ? (
        <CommentComposer
          initialBody={comment.body}
          initialIsSpoiler={comment.is_spoiler}
          submitLabel="Save"
          onSubmit={handleSubmitEdit}
          onCancel={() => setIsEditing(false)}
        />
      ) : comment.is_deleted ? (
        <Text style={[styles.deletedText, { color: c.textTertiary }]}>[This comment was deleted]</Text>
      ) : (
        <SpoilerOverlay key={comment.id} isSpoiler={comment.is_spoiler} about={spoiled}>
          <Text style={[styles.body, { color: c.textPrimary }]}>{comment.body}</Text>
        </SpoilerOverlay>
      )}

      {error && <Text style={[styles.errorText, { color: c.negative }]}>{error}</Text>}

      {!comment.is_deleted && !isEditing && (
        <CommentActions
          isLiked={comment.is_liked_by_user}
          likeCount={comment.like_count}
          onToggleLike={handleToggleLike}
          onReplyPress={() => setIsReplying((prev) => !prev)}
          onReportPress={() => setIsReportVisible(true)}
          isOwner={comment.is_owner}
          onEditPress={() => setIsEditing(true)}
          onDeletePress={handleDelete}
        />
      )}

      {isReplying && (
        <View style={styles.composerWrap}>
          <CommentComposer
            placeholder={`Reply to ${comment.user.username}...`}
            submitLabel="Reply"
            onSubmit={handleSubmitReply}
            onCancel={() => setIsReplying(false)}
            autoFocus
          />
        </View>
      )}

      {comment.reply_count > 0 && (
        <PressableScale onPress={handleToggleReplies} style={styles.viewRepliesButton} hitSlop={6}>
          {isLoadingReplies ? (
            <ActivityIndicator size="small" color={c.accentInk} />
          ) : areRepliesExpanded ? (
            <ChevronUp color={c.accentInk} size={14} />
          ) : (
            <ChevronDown color={c.accentInk} size={14} />
          )}
          <Text style={[styles.viewRepliesText, { color: c.accentInk }]}>
            {areRepliesExpanded ? 'Hide replies' : viewReplies(comment.reply_count)}
          </Text>
        </PressableScale>
      )}

      {areRepliesExpanded &&
        replies.map((reply) => (
          <ReplyCard
            key={reply.id}
            reply={reply}
            depth={1}
            spoils={spoiled}
            onDeleted={(id) =>
              setReplies((prev) => prev.map((r) => (r.id === id ? { ...r, is_deleted: true } : r)))
            }
          />
        ))}

      <Modal visible={isReportVisible} transparent animationType="fade" onRequestClose={() => setIsReportVisible(false)}>
        <Pressable style={styles.reportBackdrop} onPress={() => setIsReportVisible(false)}>
          <View style={[styles.reportSheet, { backgroundColor: c.bg, borderColor: c.hairline }]}>
            <View style={styles.reportHeader}>
              <Text style={[styles.reportTitle, { color: c.textPrimary }]}>Report comment</Text>
              <PressableScale accessibilityLabel="Close" onPress={() => setIsReportVisible(false)} hitSlop={8}>
                <X color={c.textPrimary} size={18} />
              </PressableScale>
            </View>
            {REPORT_REASONS.map((reason) => (
              <PressableScale
                key={reason.value}
                style={[styles.reportOption, { borderTopColor: c.hairline }]}
                onPress={() => submitReport(reason.value)}
              >
                <Text style={[styles.reportOptionText, { color: c.textPrimary }]}>{reason.label}</Text>
              </PressableScale>
            ))}
          </View>
        </Pressable>
      </Modal>
    </PressableScale>
  );
}

export const CommentCard = memo(CommentCardComponent);

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 14,
  },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 48,
    marginTop: -4,
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  aboutPoster: { width: 27, height: 40, borderRadius: 5 },
  aboutTitle: { flexShrink: 1, fontSize: 14, fontWeight: '800' },
  aboutCode: { fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  aboutEnd: { flex: 1, alignItems: 'flex-end' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  avatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    fontSize: 12,
    fontWeight: '800',
  },
  headerTextColumn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  username: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  timestamp: {
    fontSize: 12,
  },
  body: {
    fontSize: 14.5,
    lineHeight: 21,
    marginTop: 8,
  },
  deletedText: {
    fontSize: 13,
    fontStyle: 'italic',
    marginTop: 8,
  },
  composerWrap: {
    marginTop: 10,
  },
  viewRepliesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    marginBottom: -8,
  },
  viewRepliesText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errorText: {
    fontSize: 11,
    marginTop: 6,
  },
  reportBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  reportSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: 24,
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  reportTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  reportOption: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  reportOptionText: {
    fontSize: 14,
  },
});