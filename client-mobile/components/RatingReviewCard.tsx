// client-mobile/components/RatingReviewCard.tsx
// Half-star (0.5-5, Letterboxd-style) rating + optional note (Phase L;
// 2026-12-02: verdict word, saved note as a quote, review date, and a
// Share review button opening ReviewShareSheet's story image;
// Phase 59 added save confirmation, an explicit note-save button, and a
// per-star pop animation; Phase 74 upgraded whole-star to half-star).
// Self-contained: fetches the current user's review for this title on
// mount, saves via the backend's update_or_create semantics (POST always
// upserts — no separate create/update UI distinction), offers delete once
// a review exists. Deliberately local to the detail screen rather than a
// global store slice — the read-only StarRatingDisplay.tsx is what
// app/profile/reviews.tsx's list rows use instead of duplicating this.
// Private by default — see ShowReview's model docstring for why this isn't
// wired into the public Comment system. Save confirmation is reported to
// the caller via onSaved rather than shown here directly — the host
// screens already render their added/removed-from-watchlist Snackbars as
// a ScrollView sibling at the screen root (an absolutely-positioned toast
// nested inside scrolling content would scroll away with it), so this
// reuses that same root-level Snackbar instead of adding a second one.

import { LinearGradient } from 'expo-linear-gradient';
import { Share2, Star, Trash2 } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, type GestureResponderEvent, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { api } from '../lib/api';
import { extractErrorMessage } from '../lib/errors';
import { ABSOLUTE_CINEMA, pickReviewVerdict, reviewDate, verdict } from '../lib/reviewShare';
import { useAppTheme, withAlpha } from '../lib/theme';
import { useWatchStore } from '../store/watchStore';
import { usePreferencesStore } from '../store/preferencesStore';
import AutoHeight from './AutoHeight';
import Highlight from './Highlight';
import IntroTip from './IntroTip';
import * as Haptics from 'expo-haptics';
import { usePrefersReducedMotion } from '../lib/motion';
import PressableScale from './PressableScale';
import type { ReviewShareData } from './ReviewShareImage';
import ReviewShareSheet from './ReviewShareSheet';

interface ReviewResponse {
  rating: number;
  note: string;
  updated_at?: string;
}

const STAR_SIZE = 36;
const SHARE_TIP = 'review-share';

interface RatingReviewCardProps {
  mediaType: 'show' | 'movie';
  tmdbId: number;
  /** Fired after a rating, note, or delete successfully round-trips to the
   *  backend, with a short human-readable message for the caller's own
   *  screen-level Snackbar. */
  onSaved?: (message: string) => void;
  /** Whether the backend would currently accept a review for this title —
   *  at least one episode watched for a show, marked watched for a movie
   *  (Phase 75.3's gate on ShowReviewView/MovieReviewView.post). When
   *  false the stars render dimmed and disabled and the note editor is
   *  replaced with a hint, rather than letting the user compose a review
   *  the backend will 403 on save. */
  canReview: boolean;
  /** The title as the story share image shows it; omit to hide Share. */
  share?: Pick<ReviewShareData, 'kind' | 'title' | 'year' | 'posterPath' | 'backdropPath'>;
}

interface AnimatedStarProps {
  preview: number | null;
  /** This star's integer position, 1-5 — used for the ripple stagger
   *  delay and the half/full hit-zone math, NOT the rating value itself. */
  value: number;
  /** How much of *this* star is filled: 0 (empty), 0.5 (half), or 1 (full). */
  fillLevel: 0 | 0.5 | 1;
  color: string;
  inactiveColor: string;
  disabled: boolean;
  /** Fired with the exact rating this star represents once tapped — 0.5
   *  less than `value` for a left-half tap, `value` for a right-half tap. */
  onSelect: (starValue: number) => void;
}

function AnimatedStar({ preview, value, fillLevel, color, inactiveColor, disabled, onSelect }: AnimatedStarProps) {
  const scale = useSharedValue(1);
  const reduced = usePrefersReducedMotion();
  const prevFillLevel = useRef(fillLevel);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
    } else if (preview !== null) {
      scale.value = withTiming(Math.ceil(preview) === value ? 1.16 : 1, { duration: 75 });
    } else if (fillLevel > prevFillLevel.current) {
      // Ripple left-to-right (staggered by position) so jumping straight
      // from e.g. 1 to 5 stars reads as one sweeping gesture instead of
      // five stars popping in unison. Keyed on "fill increased" (not
      // "became active") so 3→3.5 pops the 4th star and 3.5→3 doesn't
      // re-pop it.
      scale.value = withDelay(
        (value - 1) * 35,
        withSequence(withTiming(1.35, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 300 }))
      );
    } else {
      scale.value = withTiming(1, { duration: 100 });
    }
    prevFillLevel.current = fillLevel;
  }, [fillLevel, value, reduced, preview, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  // Two-zone hit target (left half -> value-0.5, right half -> value) derived
  // from touch position on a single PressableScale — deliberately not two
  // nested Pressables, which would win the touch and kill the outer scale
  // animation above.
  const handlePress = (e: GestureResponderEvent) => {
    const isLeftHalf = e.nativeEvent.locationX < STAR_SIZE / 2;
    onSelect(isLeftHalf ? value - 0.5 : value);
  };

  return (
    <PressableScale
      onPress={handlePress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`Rate ${value} stars`}
      accessibilityHint="Tap the left half of the star for a half rating"
    >
      <Animated.View style={[animatedStyle, { width: STAR_SIZE, height: STAR_SIZE }]}>
        <Star color={inactiveColor} fill="transparent" size={STAR_SIZE} />
        {fillLevel > 0 && (
          // Left-anchored clip, not StyleSheet.absoluteFill (which also
          // sets `right:0` — combined with an explicit `width` that's an
          // ambiguous double-constraint on Yoga's layout). top/left/height
          // + a plain width is unambiguous: it always clips from the left.
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              height: STAR_SIZE,
              width: fillLevel >= 1 ? STAR_SIZE : STAR_SIZE / 2,
              overflow: 'hidden',
            }}
          >
            <Star color={color} fill={color} size={STAR_SIZE} />
          </View>
        )}
      </Animated.View>
    </PressableScale>
  );
}

export default function RatingReviewCard({ mediaType, tmdbId, onSaved, canReview, share }: RatingReviewCardProps) {
  const { theme, name } = useAppTheme();
  const c = theme.colors;
  const light = name === 'light';
  const username = useWatchStore((s) => s.profile?.username);
  const endpoint = mediaType === 'show' ? `/reviews/shows/${tmdbId}/` : `/reviews/movies/${tmdbId}/`;

  const [isLoading, setIsLoading] = useState(true);
  const [reviewRating, setReviewRating] = useState<{ rating: number; phrases: Partial<Record<number, string>> }>({
    rating: 0,
    phrases: {},
  });
  const { rating, phrases } = reviewRating;
  const [note, setNote] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [hasReview, setHasReview] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  // Any load failure other than 404 hides the stars: editing from an empty
  // state would POST note '' over a saved note the screen never received.
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isMounted = true;
    if (Number.isNaN(tmdbId)) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadFailed(false);
    (async () => {
      try {
        const res = await api.get<ReviewResponse>(endpoint);
        if (!isMounted) return;
        const savedRating = res.data.rating;
        const defaultPhrase = verdict(savedRating);
        setReviewRating({ rating: savedRating, phrases: defaultPhrase ? { [savedRating]: defaultPhrase } : {} });
        setNote(res.data.note ?? '');
        setSavedNote(res.data.note ?? '');
        setUpdatedAt(res.data.updated_at ?? null);
        setHasReview(true);
      } catch (err) {
        if (!isMounted) return;
        if ((err as { response?: { status?: number } })?.response?.status !== 404) {
          setLoadFailed(true);
          return;
        }
        // 404 = no review left yet — the normal starting state, not an
        // error worth surfacing.
        setReviewRating({ rating: 0, phrases: {} });
        setNote('');
        setSavedNote('');
        setHasReview(false);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [endpoint, tmdbId, reloadKey]);

  const stars = useRef<View>(null);
  const drag = useRef({ x: 0, y: 0, left: 0, value: 0 });
  const [preview, setPreview] = useState<number | null>(null);
  const scrub = ({ nativeEvent }: GestureResponderEvent) => {
    const offset = nativeEvent.pageX - drag.current.left;
    const value = Math.min(5, Math.max(0.5, (Math.floor((offset + 5) / ((STAR_SIZE + 10) / 2)) + 1) / 2));
    if (value === drag.current.value) return;
    drag.current.value = value;
    setPreview(value);
    void Haptics.selectionAsync().catch(() => {});
  };

  const handleSelectStar = async (value: number) => {
    if (isSaving || Number.isNaN(tmdbId)) return;

    // Re-tapping the exact current rating clears it — but only when there's
    // no note to lose. DELETE removes the note too, so auto-firing it on a
    // re-tap when a note exists would be real data loss for a fat-fingered
    // user; the explicit Trash2 button remains the path in that case (a
    // silent no-op here, not an error, since the tap itself is a normal,
    // expected gesture).
    if (hasReview && value === rating) {
      if (savedNote) return;
      await handleDelete();
      return;
    }

    const phrase = pickReviewVerdict(value, phrases[value]);
    if (!phrase) return;

    const nextReviewRating = { rating: value, phrases: { ...phrases, [value]: phrase } };
    const previousHasReview = hasReview;
    setReviewRating(nextReviewRating);
    setHasReview(true);
    setIsSaving(true);
    setError(null);
    try {
      const res = await api.post<ReviewResponse>(endpoint, { rating: value, note });
      useWatchStore.getState().setMyRating(mediaType, tmdbId, value);
      setSavedNote(note);
      setUpdatedAt(res.data?.updated_at ?? new Date().toISOString());
      onSaved?.('Rating saved');
    } catch (err) {
      setReviewRating((current) => current === nextReviewRating ? reviewRating : current);
      setHasReview(previousHasReview);
      setError(extractErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveNote = async () => {
    if (isSaving || Number.isNaN(tmdbId) || rating === 0 || note === savedNote) return;
    setIsSaving(true);
    setError(null);
    try {
      const res = await api.post<ReviewResponse>(endpoint, { rating, note });
      setSavedNote(note);
      setUpdatedAt(res.data?.updated_at ?? new Date().toISOString());
      setEditing(false);
      onSaved?.('Note saved');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  // A written note is hard to retype, so ask first; a bare rating stays one tap.
  const confirmDelete = () => {
    if (!savedNote) {
      void handleDelete();
      return;
    }
    Alert.alert('Delete your review?', 'Your rating and note will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void handleDelete(); } },
    ]);
  };

  const handleDelete = async () => {
    if (isSaving || !hasReview) return;
    setIsSaving(true);
    setError(null);
    try {
      await api.delete(endpoint);
      useWatchStore.getState().setMyRating(mediaType, tmdbId, null);
      setReviewRating((current) => ({ ...current, rating: 0 }));
      setNote('');
      setSavedNote('');
      setUpdatedAt(null);
      setEditing(false);
      setHasReview(false);
      onSaved?.('Review deleted');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const isNoteDirty = note !== savedNote;
  const word = phrases[rating] ?? verdict(rating);
  const date = reviewDate(updatedAt);
  // Light theme: ink stars and a lime highlighter behind the verdict — lime
  // as a foreground on paper reads as muddy olive (same call as End Credits).
  const starColor = !canReview ? c.textTertiary : light ? c.textPrimary : c.accentInk;
  const surface = light ? c.bgElevated : c.glassFill;

  if (isLoading) {
    return (
      <View style={[styles.card, { backgroundColor: surface, borderColor: c.hairline }]}>
        <ActivityIndicator color={c.accentInk} />
      </View>
    );
  }

  if (loadFailed) {
    return (
      <View style={[styles.card, { backgroundColor: surface, borderColor: c.hairline }]}>
        <Text style={[styles.errorText, { color: c.negative }]}>Couldn't load your review.</Text>
        <PressableScale onPress={() => setReloadKey((k) => k + 1)} hitSlop={8} accessibilityRole="button">
          <Text style={{ color: c.accentInk, fontWeight: '600' }}>Retry</Text>
        </PressableScale>
      </View>
    );
  }

  const verdictContent = (
    <>
      <Text style={[styles.verdict, { color: word ? (light ? c.onAccent : c.accentInk) : c.textPrimary }]}>
        {word ?? 'How was it?'}
      </Text>
      {word === ABSOLUTE_CINEMA && (
        <View testID="absolute-cinema-reaction" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={styles.cinemaReaction}>
          <Text allowFontScaling={false} style={[styles.cinemaPalm, styles.cinemaLeftPalm]}>🖐🏻</Text>
          <Text allowFontScaling={false} style={styles.cinemaFace}>👨🏻‍🦳</Text>
          <Text allowFontScaling={false} style={[styles.cinemaPalm, styles.cinemaRightPalm]}>🖐🏻</Text>
        </View>
      )}
    </>
  );

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: c.hairline }]}>
      {rating > 0 && (
        <LinearGradient pointerEvents="none" colors={[withAlpha(c.accentFill, light ? 0.22 : 0.14), withAlpha(c.accentFill, 0)]} locations={[0, light ? 0.5 : 1]}
          start={{ x: 0, y: 0 }} end={{ x: 0.75, y: 0.65 }} style={StyleSheet.absoluteFill} />
      )}
      <View style={styles.headerRow}>
        <Text style={[styles.eyebrow, { color: c.accentInk }]}>YOUR REVIEW</Text>
        {hasReview && (
          <PressableScale
            onPress={confirmDelete}
            disabled={isSaving}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel="Delete rating"
          >
            <Trash2 color={c.textTertiary} size={16} />
          </PressableScale>
        )}
      </View>

      {canReview && (light && word ? (
        <Highlight color={c.accentFill} radius={7} trigger={word} style={styles.verdictWrap}>
          {verdictContent}
        </Highlight>
      ) : (
        <View style={[styles.verdictWrap, styles.verdictBare]}>
          {verdictContent}
        </View>
      ))}

      <View
        ref={stars}
        style={styles.starsRow}
        onStartShouldSetResponderCapture={({ nativeEvent: e }) => {
          const start = { x: e.pageX, y: e.pageY, left: e.pageX - e.locationX, value: 0 };
          drag.current = start;
          stars.current?.measureInWindow(left => { start.left = left; });
          return false;
        }}
        onMoveShouldSetResponderCapture={({ nativeEvent: e }) => {
          const dx = Math.abs(e.pageX - drag.current.x);
          return canReview && !isSaving && dx > 7 && dx > Math.abs(e.pageY - drag.current.y);
        }}
        onResponderGrant={scrub}
        onResponderMove={scrub}
        onResponderTerminate={() => setPreview(null)}
        onResponderRelease={(event) => {
          scrub(event);
          setPreview(null);
          const value = drag.current.value;
          if (canReview && value !== rating) void handleSelectStar(value);
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Rating"
        accessibilityValue={{ text: `${rating} of 5 stars` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          if (!canReview) return;
          const next = Math.min(5, Math.max(0.5, rating + (event.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)));
          if (next !== rating) handleSelectStar(next);
        }}
      >
        {[1, 2, 3, 4, 5].map((value) => {
          // rating only ever moves in 0.5 steps (see ALLOWED_RATINGS on the
          // backend), so this clamp always lands on exactly 0, 0.5, or 1.
          const fillLevel = Math.max(0, Math.min(1, (preview ?? rating) - (value - 1))) as 0 | 0.5 | 1;
          return (
            <AnimatedStar
              key={value}
              value={value}
              preview={preview}
              fillLevel={fillLevel}
              color={starColor}
              inactiveColor={light ? withAlpha(c.textPrimary, 0.22) : c.textTertiary}
              disabled={isSaving || !canReview}
              onSelect={handleSelectStar}
            />
          );
        })}
      </View>

      <Text style={[styles.noteCaption, { color: c.textTertiary }]}>
        {!canReview
          ? mediaType === 'show' ? 'Watch an episode to rate' : 'Mark as watched to rate'
          : preview !== null ? `${preview} of 5` : rating > 0 ? `${rating} of 5 · tap or drag to rate` : 'Tap or drag to rate. Left half gives a half star.'}
      </Text>

      <AutoHeight>
      {canReview && rating > 0 && (
        savedNote && !editing ? (
          <PressableScale onPress={() => setEditing(true)} accessibilityRole="button" accessibilityLabel="Edit your review note"
            style={[styles.quote, { backgroundColor: light ? c.bg : withAlpha(c.textPrimary, 0.05), borderLeftColor: light ? c.textPrimary : c.accentInk }]}>
            <Text style={[styles.quoteText, { color: c.textPrimary }]}>“{savedNote}”</Text>
            <Text style={[styles.quoteEdit, { color: c.textTertiary }]}>Edit · only you can see this</Text>
          </PressableScale>
        ) : (
          <View style={styles.noteBlock}>
            <Text style={[styles.noteCaption, { color: c.textTertiary }]}>Private — only visible to you</Text>
            <TextInput
              style={[styles.noteInput, { color: c.textPrimary, borderColor: c.hairline, backgroundColor: light ? c.bg : 'transparent' }]}
              placeholder="What stayed with you?"
              placeholderTextColor={c.textTertiary}
              value={note}
              onChangeText={setNote}
              onBlur={() => (isNoteDirty ? handleSaveNote() : setEditing(false))}
              autoFocus={editing}
              multiline
              maxLength={2000}
            />
            <PressableScale
              onPress={handleSaveNote}
              disabled={isSaving || !isNoteDirty}
              hitSlop={8}
              style={styles.saveNoteButton}
              accessibilityRole="button"
              accessibilityLabel="Save note"
            >
              <Text style={[styles.saveNoteText, { color: isNoteDirty ? c.accentInk : c.textTertiary }]}>
                {isSaving ? 'Saving…' : 'Save note'}
              </Text>
            </PressableScale>
          </View>
        )
      )}
      </AutoHeight>

      {hasReview && rating > 0 && (date || share) && (
        <View style={styles.footer}>
          <Text style={[styles.footerDate, { color: c.textSecondary }]}>{date ? `Reviewed ${date}` : ''}</Text>
          {share && (
            <PressableScale onPress={() => { setShareOpen(true); usePreferencesStore.getState().markTipSeen(SHARE_TIP); }} accessibilityRole="button" accessibilityLabel="Share review"
              style={[styles.sharePill, { backgroundColor: c.accentFill }]}>
              <Share2 color={c.onAccent} size={15} strokeWidth={2.4} />
              <Text style={[styles.shareText, { color: c.onAccent }]}>Share review</Text>
            </PressableScale>
          )}
        </View>
      )}
      {share && hasReview && rating > 0 && (
        <IntroTip id={SHARE_TIP} title="Share it as a story" body="Turn this review into a Poster, Card or Ticket for Instagram." />
      )}

      {error && <Text style={[styles.errorText, { color: c.negative }]}>{error}</Text>}

      {share && (
        <ReviewShareSheet visible={shareOpen} onClose={() => setShareOpen(false)}
          data={{ ...share, rating, note: savedNote, username, date }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
  verdictWrap: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  verdictBare: {
    paddingHorizontal: 0,
  },
  verdict: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  cinemaReaction: {
    width: 43,
    height: 28,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  cinemaPalm: {
    position: 'absolute',
    top: 0,
    fontSize: 14,
    includeFontPadding: false,
  },
  cinemaLeftPalm: {
    left: 0,
    transform: [{ rotate: '-15deg' }],
  },
  cinemaRightPalm: {
    right: 0,
    transform: [{ scaleX: -1 }, { rotate: '-15deg' }],
  },
  cinemaFace: {
    fontSize: 19,
    includeFontPadding: false,
  },
  starsRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  noteBlock: {
    gap: 6,
  },
  noteCaption: {
    fontSize: 11,
    fontWeight: '600',
  },
  noteInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  saveNoteButton: {
    alignSelf: 'flex-end',
  },
  saveNoteText: {
    fontSize: 12,
    fontWeight: '700',
  },
  quote: {
    borderLeftWidth: 3,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
    gap: 8,
  },
  quoteText: {
    fontSize: 14,
    lineHeight: 21,
    fontStyle: 'italic',
  },
  quoteEdit: {
    fontSize: 11,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  footerDate: {
    fontSize: 12,
  },
  sharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  shareText: {
    fontSize: 13,
    fontWeight: '800',
  },
  errorText: {
    fontSize: 12,
  },
});
