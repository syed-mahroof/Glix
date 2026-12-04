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

import PressableScale from './PressableScale';
import AutoHeight from './AutoHeight';
import BorderBeam from './BorderBeam';
import RollingText from './RollingText';
import {
  formatCountdown,
  formatDaysAgo,
  hasAiredAt,
  pad,
  resolveAirInstant,
  resolveDisplayDateIso,
  todayLocalIso,
} from '../lib/dateFormat';
import { isReduceMotionEnabled, staggerEntering } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { formatEpisodeRange, type UpcomingItem } from '../lib/upcoming';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w185';

interface Props {
  groupKey: string;
  items: UpcomingItem[];
  now: Date;
  expanded: boolean;
  onToggle: (groupKey: string) => void;
  onMarkWatched: (item: UpcomingItem) => void;
  onMarkAllWatched: (items: UpcomingItem[]) => void;
}

function UpcomingGroupCard({ groupKey, items, now, expanded, onToggle, onMarkWatched, onMarkAllWatched }: Props) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  const first = items[0];
  const count = items.length;
  const range = formatEpisodeRange(items);
  const target = resolveAirInstant(first.airDate, first.airDateTime, first.airsTime, first.airsTimezone);
  const { formatted, isImminent, dayOfWeek } = formatCountdown(target, now);
  const displayDateIso = resolveDisplayDateIso(first.airDate, first.airDateTime, first.airsTime, first.airsTimezone);
  const isOverdue = displayDateIso < todayLocalIso(now);
  const isToday = displayDateIso === todayLocalIso(now);
  const when = isOverdue ? formatDaysAgo(displayDateIso, now) : `${formatted} (${dayOfWeek})`;
  const markable = hasAiredAt(first.airDate, first.airDateTime, first.airsTime, first.airsTimezone, now)
    ? items.filter((i) => i.episodeId != null)
    : [];

  const rotation = useSharedValue(expanded ? 180 : 0);
  useEffect(() => {
    const to = expanded ? 180 : 0;
    rotation.value = isReduceMotionEnabled() ? to : withTiming(to, { duration: 220 });
  }, [expanded, rotation]);
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  const toggle = () => {
    void Haptics.selectionAsync().catch(() => {});
    onToggle(groupKey);
  };

  return (
    <View style={[styles.card, { backgroundColor: c.glassFill, borderColor: expanded ? c.accentInk : c.hairline }]}>
      <PressableScale
        scaleTo={0.98}
        onPress={toggle}
        style={styles.head}
        accessibilityRole="button"
        accessibilityLabel={`${first.showTitle}, ${count} episodes, ${range}, ${when}`}
        accessibilityHint={expanded ? 'Hides the episode list' : 'Shows the episode list'}
        accessibilityState={{ expanded }}
      >
        {/* Stacked "deck" behind the poster signals several episodes at a glance. */}
        <View style={styles.deck}>
          <View style={[styles.deckLayer, styles.deckBack, { backgroundColor: c.bgElevated, borderColor: c.hairline }]} />
          <View style={[styles.deckLayer, styles.deckMid, { backgroundColor: c.bgElevated, borderColor: c.hairline }]} />
          <Image
            source={first.posterPath ? { uri: `${POSTER_BASE_URL}${first.posterPath}` } : undefined}
            style={[styles.poster, { backgroundColor: c.bgElevated }]}
            contentFit="cover"
            transition={150}
            recyclingKey={groupKey}
            cachePolicy="memory-disk"
          />
        </View>

        <View style={styles.textCol}>
          <Text style={[styles.title, { color: c.textPrimary }]} numberOfLines={1}>
            {first.showTitle}
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.countPill, { backgroundColor: c.accentFill }]}>
              <Text style={[styles.countText, { color: c.onAccent }]}>{count} EPISODES</Text>
            </View>
            <Text style={[styles.range, { color: c.textSecondary }]} numberOfLines={1}>
              {range}
            </Text>
          </View>
          <RollingText
            itemKey={groupKey}
            text={when}
            style={[
              styles.countdown,
              { color: c.textSecondary },
              isImminent && { color: c.accentInk },
              isOverdue && { color: c.negative },
            ]}
          />
        </View>

        <Animated.View style={[styles.chevronBtn, { backgroundColor: expanded ? c.accentFill : c.accentDim }, chevronStyle]}>
          <ChevronDown size={20} strokeWidth={2.5} color={expanded ? c.onAccent : c.accentInk} />
        </Animated.View>
      </PressableScale>

      <AutoHeight>
      {expanded && (
        <View style={[styles.body, { borderTopColor: c.hairline }]}>
          {items.map((ep, i) => {
            const canMark = markable.includes(ep);
            return (
              <Animated.View key={ep.key} entering={staggerEntering(Math.min(i, 8), 28, 220)}>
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
      </AutoHeight>
      {isToday && !expanded && <BorderBeam radius={16} color={c.accentFill} />}
    </View>
  );
}

export default React.memo(UpcomingGroupCard);

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    marginBottom: 10,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', gap: 12, padding: 10, alignItems: 'center' },
  deck: { width: 62, height: 84, justifyContent: 'flex-end' },
  deckLayer: { position: 'absolute', width: 54, height: 80, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  deckBack: { left: 8, top: 0, opacity: 0.55 },
  deckMid: { left: 4, top: 2, opacity: 0.85 },
  poster: { width: 54, height: 80, borderRadius: 10 },
  textCol: { flex: 1, gap: 5 },
  title: { fontSize: 15, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  countText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  range: { fontSize: 12, flexShrink: 1 },
  countdown: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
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
