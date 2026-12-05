// client-mobile/components/HorizontalMediaList.tsx
// FlashList-backed horizontal poster row for the Discover Hub's feed sections.

import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import EdgeFade from './EdgeFade';
import PressableScale from './PressableScale';
import { useAppTheme } from '../lib/theme';
import type { WatchProvider } from '../store/discoverStore';

const POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w342';
const LOGO_BASE_URL = 'https://image.tmdb.org/t/p/w92';

export interface MediaItem {
  tmdb_id: number;
  media_type: 'tv' | 'movie';
  title: string;
  poster_path: string | null;
  vote_average: number;
  // Optional — forwarded to the detail screen's optimistic fallback when
  // present (see HeroCarousel.tsx for the same reasoning); not every
  // caller has these, so the detail screen still degrades gracefully
  // without them.
  backdrop_path?: string | null;
  overview?: string;
  /** Only set by the "For You" row (discoverStore's ForYouItem) — a short
   *  "Because you watched X" caption. Omitted entirely by every other
   *  caller (trending/popular/genre rows), so plain feed cards are
   *  untouched. */
  reason?: string;
  /** Only set by the release rail: platform tiles in the poster corner. */
  providers?: WatchProvider[];
}

interface Props {
  title: string;
  subtitle?: string;
  items: MediaItem[];
  /** Side fades in the page colour. Off for a rail drawn over the Discover
   *  hero's colour wash, where page-black edges read as bars (2026-12-05). */
  edgeFade?: boolean;
}

function HorizontalMediaList({ title, subtitle, items, edgeFade = true }: Props) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  if (!items || items.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: c.textPrimary }]}>{title}</Text>
      {subtitle && <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 19, marginHorizontal: 20, marginBottom: 12 }}>{subtitle}</Text>}
      <View style={{ minHeight: 250 }}>
        <FlashList
          data={items}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          keyExtractor={(item) => `${item.media_type}-${item.tmdb_id}`}
          renderItem={({ item }) => {
            const params = {
              title: item.title,
              poster_path: item.poster_path || '',
              vote_average: item.vote_average.toString(),
              backdrop_path: item.backdrop_path || '',
              overview: item.overview || '',
            };
            return (
              <PressableScale
                style={styles.card}
                accessibilityLabel={item.providers?.length
                  ? `${item.title}, on ${item.providers[0].provider_name}${item.providers.length > 1 ? ` and ${item.providers.length - 1} more` : ''}`
                  : undefined}
                onPress={() => {
                  if (item.media_type === 'movie') {
                    router.push({ pathname: `/movie/${item.tmdb_id}` as any, params });
                  } else {
                    router.push({ pathname: `/show/${item.tmdb_id}` as any, params });
                  }
                }}
              >
                <View
                  style={[
                    styles.posterContainer,
                    { backgroundColor: c.glassFill, borderColor: c.hairline },
                  ]}
                >
                  <Image
                    source={item.poster_path ? { uri: `${POSTER_BASE_URL}${item.poster_path}` } : undefined}
                    style={styles.poster}
                    contentFit="cover"
                    transition={200}
                    recyclingKey={`${item.media_type}-${item.tmdb_id}`}
                    cachePolicy="memory-disk"
                  />
                  {/* Rating badge bottom-left — sits on the poster photo itself,
                      so it keeps a fixed dark scrim in both themes (same as
                      SearchResultCard's rating badge). */}
                  <View style={styles.ratingBadge}>
                    <Text style={styles.ratingText}>★ {item.vote_average.toFixed(1)}</Text>
                  </View>
                  {!!item.providers?.length && <ProviderCorner providers={item.providers} />}
                </View>
                <Text style={[styles.mediaTitle, { color: c.textPrimary }]} numberOfLines={2}>
                  {item.title}
                </Text>
                {item.reason && (
                  <Text style={[styles.reasonText, { color: c.textTertiary }]} numberOfLines={1}>
                    {item.reason}
                  </Text>
                )}
              </PressableScale>
            );
          }}
        />
        {edgeFade && <EdgeFade color={c.bg} />}
      </View>
    </View>
  );
}

// Sits on the poster photo, so like the rating badge it keeps fixed colours
// in both themes. Spec: docs/superpowers/specs/2026-12-04-release-platform-logos-design.md
function ProviderCorner({ providers }: { providers: WatchProvider[] }) {
  const tiles = providers.filter((p) => p.logo_path).slice(0, 2);
  const more = providers.length - tiles.length;
  return (
    <View style={styles.corner} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {tiles.length === 0 ? (
        <View style={styles.scrimPill}><Text style={styles.pillText} numberOfLines={1}>{providers[0].provider_name}</Text></View>
      ) : (
        <>
          {tiles.map((p, i) => (
            <Image key={p.provider_id} source={{ uri: `${LOGO_BASE_URL}${p.logo_path}` }}
              style={[styles.logoTile, i > 0 && styles.logoTileBehind]} contentFit="cover" cachePolicy="memory-disk" />
          ))}
          {more > 0 && <View style={[styles.scrimPill, { marginRight: 4 }]}><Text style={styles.pillText}>+{more}</Text></View>}
        </>
      )}
    </View>
  );
}

export default React.memo(HorizontalMediaList);

const styles = StyleSheet.create({
  container: {
    marginTop: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  card: {
    width: 130,
    gap: 8,
    marginRight: 12,
  },
  posterContainer: {
    width: 130,
    height: 195,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  ratingBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  corner: {
    position: 'absolute',
    top: 6,
    right: 6,
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  logoTile: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.35)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  // row-reverse paints later children on top, so the second tile is pulled
  // under the first by zIndex rather than order.
  logoTileBehind: {
    marginRight: -9,
    transform: [{ scale: 0.88 }],
    zIndex: -1,
  },
  scrimPill: {
    maxWidth: 84,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  // Gold rating star — pre-existing non-token color, unrelated to light/dark
  // (same precedent as profile/movies.tsx's rating style and its "watched" green).
  ratingText: {
    color: '#FFD700',
    fontSize: 10,
    fontWeight: '800',
  },
  mediaTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  reasonText: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: -4,
  },
});
