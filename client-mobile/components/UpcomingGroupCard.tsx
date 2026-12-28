// client-mobile/components/UpcomingGroupCard.tsx
// Upcoming > List: one expandable card for 2+ episodes of the same show
// dropping on the same day (a full-season binge drop, a double-bill
// premiere). Collapsed it reads as one release — stacked poster, lime
// episode-count pill, compact range — instead of N near-identical rows.
// Expanded it lists every episode with its own watch circle, plus "Mark all".
//
// Expansion state lives in the screen (keyed by group key), not here:
// FlashList recycles cells, so local state would leak between groups.

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Check, ChevronDown } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { pad } from '../lib/dateFormat';
import { staggerEntering, usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { formatEpisodeRange, type UpcomingItem } from '../lib/upcoming';
import PosterTint, { TINT_QUIET } from './PosterTint';
import PressableScale from './PressableScale';
import UpcomingCountdown, { useCountdown } from './UpcomingCountdown';
import { agoLabel, nextEdge, POSTER_URL, spokenWhen } from './UpcomingRow';

interface Props {
  groupKey: string;
  items: UpcomingItem[];
  now: Date;
  past: boolean;
  next: boolean;
  /** The page is on screen, so the countdown may run. */
  live: boolean;
  expanded: boolean;
  onToggle: (groupKey: string) => void;
  onMarkWatched: (item: UpcomingItem) => void;
  onMarkAllWatched: (items: UpcomingItem[]) => void;
}

function UpcomingGroupCard({ groupKey, items, now, past, next, live, expanded, onToggle, onMarkWatched, onMarkAllWatched }: Props) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;
  const still = usePrefersReducedMotion();

  const first = items[0];
  const count = items.length;
  const range = formatEpisodeRange(items);
  const countdown = useCountdown(first, now, live && !past);
  const quiet = past ? c.textSecondary : TINT_QUIET[theme.name];
  const markable = countdown.state === 'out' ? items.filter((i) => i.episodeId != null) : [];

  const rotation = useSharedValue(expanded ? 180 : 0);
  useEffect(() => {
    const to = expanded ? 180 : 0;
    rotation.value = still ? to : withTiming(to, { duration: 220 });
  }, [expanded, rotation, still]);
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  const toggle = () => {
    void Haptics.selectionAsync().catch(() => {});
    onToggle(groupKey);
  };

  return (
    <View style={[styles.card, { backgroundColor: c.glassFill, borderColor: expanded ? c.accentInk : c.hairline }, next && nextEdge(c, still)]}>
      {!past && <PosterTint path={first.posterPath} />}
      <PressableScale
        scaleTo={0.98}
        onPress={toggle}
        style={styles.head}
        accessibilityRole="button"
        accessibilityLabel={`${first.showTitle}, ${count} episodes, ${range}, ${spokenWhen(first, countdown, past, now)}`}
        accessibilityHint={expanded ? 'Hides the episode list' : 'Shows the episode list'}
        accessibilityState={{ expanded }}
      >
        {/* Stacked "deck" behind the poster signals several episodes at a glance. */}
        <View style={styles.deck}>
          <View style={[styles.deckLayer, styles.deckBack, { backgroundColor: c.bgElevated, borderColor: c.hairline }]} />
          <View style={[styles.deckLayer, styles.deckMid, { backgroundColor: c.bgElevated, borderColor: c.hairline }]} />
          <Image
            source={first.posterPath ? { uri: `${POSTER_URL}${first.posterPath}` } : undefined}
            style={[styles.poster, { backgroundColor: c.bgElevated }]}
            contentFit="cover"
            transition={150}
            recyclingKey={groupKey}
            cachePolicy="memory-disk"
          />
        </View>

        <View style={styles.textCol}>
          <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={next ? 2 : 1}>
            {first.showTitle}
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.countPill, { backgroundColor: c.accentFill }]}>
              <Text style={[styles.countText, { color: c.onAccent }]}>{count} episodes</Text>
            </View>
            <Text style={[styles.range, { color: quiet }]} numberOfLines={1}>
              {range}
            </Text>
          </View>
          {past
            ? <Text style={[styles.ago, { color: c.negative }]}>{agoLabel(first, now)}</Text>
            : <UpcomingCountdown countdown={countdown} itemKey={groupKey} next={next} quiet={quiet} />}
        </View>

        <Animated.View style={[styles.chevronBtn, { backgroundColor: expanded ? c.accentFill : c.accentDim }, chevronStyle]}>
          <ChevronDown size={20} strokeWidth={2.5} color={expanded ? c.onAccent : c.accentInk} />
        </Animated.View>
      </PressableScale>

      {expanded && (
        <View style={[styles.body, { borderTopColor: c.hairline }]}>
          {items.map((ep, i) => {
            const canMark = markable.includes(ep);
            return (
              <Animated.View key={ep.key} entering={still ? undefined : staggerEntering(Math.min(i, 8), 28, 220)}>
                <PressableScale
                  scaleTo={0.98}
                  style={[styles.epRow, i > 0 && { borderTopColor: c.hairline, borderTopWidth: StyleSheet.hairlineWidth }]}
                  onPress={() =>
                    ep.episodeId != null
                      ? router.push(`/episode/${ep.episodeId}`)
                      : router.push(`/show/${ep.tmdbShowId}` as any)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Episode ${ep.episodeNumber}, ${ep.episodeTitle}`}
                >
                  <Text style={[styles.epNum, { color: c.textTertiary }]}>
                    {first.seasonNumber !== items[count - 1].seasonNumber ? `S${pad(ep.seasonNumber)}` : ''}E{pad(ep.episodeNumber)}
                  </Text>
                  <Text style={[styles.epTitle, { color: c.textPrimary }]} numberOfLines={1}>
                    {ep.episodeTitle}
                  </Text>
                  {canMark && (
                    <PressableScale
                      onPress={(event) => {
                        event.stopPropagation();
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                        onMarkWatched(ep);
                      }}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`Mark episode ${ep.episodeNumber} as watched`}
                    >
                      <View style={[styles.epCircle, { borderColor: c.accentFill }]} />
                    </PressableScale>
                  )}
                </PressableScale>
              </Animated.View>
            );
          })}

          <View style={styles.footer}>
            <PressableScale
              onPress={() =>
                router.push({
                  pathname: `/show/${first.tmdbShowId}` as any,
                  params: { title: first.showTitle, poster_path: first.posterPath ?? '' },
                })
              }
              style={[styles.footerBtn, styles.footerGhost, { borderColor: c.hairline }]}
              accessibilityRole="button"
              accessibilityLabel={`Open ${first.showTitle}`}
            >
              <Text style={[styles.footerGhostText, { color: c.textPrimary }]}>Open show</Text>
            </PressableScale>
            {markable.length > 0 && (
              <PressableScale
                onPress={() => {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                  onMarkAllWatched(markable);
                }}
                style={[styles.footerBtn, styles.footerPrimary, { backgroundColor: c.accentFill }]}
                accessibilityRole="button"
                accessibilityLabel={`Mark all ${markable.length} episodes watched`}
              >
                <Check size={16} strokeWidth={2.75} color={c.onAccent} />
                <Text style={[styles.footerPrimaryText, { color: c.onAccent }]}>Mark all watched</Text>
              </PressableScale>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

export default React.memo(UpcomingGroupCard);

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    marginBottom: 10,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', gap: 13, padding: 10, alignItems: 'center' },
  deck: { width: 66, height: 94, justifyContent: 'flex-end' },
  deckLayer: { position: 'absolute', width: 58, height: 87, borderRadius: 11, borderWidth: StyleSheet.hairlineWidth },
  deckBack: { left: 8, top: 0, opacity: 0.55 },
  deckMid: { left: 4, top: 3, opacity: 0.85 },
  poster: { width: 58, height: 87, borderRadius: 11 },
  textCol: { flex: 1 },
  title: { fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: -0.2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  countPill: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 1 },
  countText: { fontSize: 12, lineHeight: 16, fontWeight: '800' },
  range: { fontSize: 13, flexShrink: 1 },
  ago: { fontSize: 13, lineHeight: 18, fontWeight: '700', marginTop: 3 },
  chevronBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  body: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingBottom: 12 },
  epRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  epNum: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 30 },
  epTitle: { flex: 1, fontSize: 14, fontWeight: '500' },
  epCircle: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 10 },
  footerBtn: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  footerGhost: { borderWidth: StyleSheet.hairlineWidth },
  footerGhostText: { fontSize: 14, fontWeight: '600' },
  footerPrimary: {},
  footerPrimaryText: { fontSize: 14, fontWeight: '700' },
});
