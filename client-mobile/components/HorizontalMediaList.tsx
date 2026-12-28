// client-mobile/components/HorizontalMediaList.tsx
// FlashList-backed horizontal row for the Discover Hub's feed sections. Three
// looks (2026-12-28): clean posters, wide pictures with the service and an add
// button (New on Streaming), and big numbers (Top 10 this week).

import { flyPoster } from '../lib/posterFlight';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Check, Plus, RotateCw } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Text as SvgText } from 'react-native-svg';

import EdgeFade from './EdgeFade';
import PressableScale from './PressableScale';
import { usePeekWatchlist } from './QuickPeek';
import { isLowEndDevice, prefersStill } from '../lib/motion';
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
  release_date?: string | null;
  /** Only set by the "For You" row (discoverStore's ForYouItem) — a short
   *  "Because you watched X" caption. Omitted entirely by every other
   *  caller (trending/popular/genre rows), so plain feed cards are
   *  untouched. */
  reason?: string;
  /** Only set by the release rail: the service named on the wide picture. */
  providers?: WatchProvider[];
}

export interface PosterSelection {
  item: MediaItem;
  x: number;
  y: number;
  onDetails: () => void;
}

interface Props {
  onPeek?: (selection: PosterSelection) => void;
  title: string;
  subtitle?: string;
  items: MediaItem[];
  look?: 'poster' | 'wide' | 'rank';
  /** Side fades in the page colour. Off for a rail drawn over the Discover
   *  hero's colour wash, where page-black edges read as bars (2026-12-05). */
  edgeFade?: boolean;
}

/** "★ 8.4 · 2022", leaving out what is not known. */
function ratingAndYear(item: MediaItem): string {
  return [item.vote_average > 0 && `★ ${item.vote_average.toFixed(1)}`, item.release_date?.slice(0, 4)].filter(Boolean).join(' · ');
}

function HorizontalMediaList({ title, subtitle, items: all, look = 'poster', edgeFade = true, onPeek }: Props) {
  const items = look === 'rank' ? all.slice(0, 10) : all;
  const { width: screen, fontScale } = useWindowDimensions();
  const router = useRouter();
  const { theme } = useAppTheme();
  const c = theme.colors;

  if (!items || items.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: c.textPrimary }]}>{title}</Text>
      {subtitle && <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 19, marginHorizontal: 20, marginBottom: 12 }}>{subtitle}</Text>}
      <View style={{ minHeight: look === 'wide' ? WIDE_HEIGHT + 4 : look === 'rank' ? RANK_HEIGHT + 4 : POSTER_HEIGHT + 12 + 36 * Math.max(1, fontScale) }}>
        <FlashList
          data={items}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          keyExtractor={(item) => `${item.media_type}-${item.tmdb_id}`}
          renderItem={({ item, index }) => {
            const poster = onPeek ? React.createRef<View>() : undefined;
            const params = {
              title: item.title,
              poster_path: item.poster_path || '',
              vote_average: item.vote_average.toString(),
              backdrop_path: item.backdrop_path || '',
              overview: item.overview || '',
            };
            const onDetails = () => {
              if (item.media_type === 'movie') {
                router.push({ pathname: `/movie/${item.tmdb_id}` as any, params });
              } else {
                router.push({ pathname: `/show/${item.tmdb_id}` as any, params });
              }
            };
            return (
              <PressableScale
                style={look === 'wide' ? [styles.wide, { width: Math.min(286, screen - 60), borderColor: c.hairline, backgroundColor: c.glassFill }]
                  : look === 'rank' ? [styles.rank, index === 9 && { width: RANK_WIDTH + 52 }] : styles.card}
                accessibilityLabel={item.providers?.length
                  ? `${item.title}, on ${item.providers[0].provider_name}${item.providers.length > 1 ? ` and ${item.providers.length - 1} more` : ''}`
                  : look === 'rank' ? `Number ${index + 1}, ${item.title}` : undefined}
                onPress={(event) => {
                  // A wide picture has no poster to fly.
                  if (look !== 'wide') flyPoster(event, item.poster_path, item.media_type === 'movie', undefined, item.backdrop_path, poster?.current);
                  onDetails();
                }}
                accessibilityHint={onPeek ? 'Long press for Quick Peek' : undefined}
                delayLongPress={onPeek ? 380 : undefined}
                onLongPress={onPeek ? (event) => {
                  const { pageX, pageY } = event.nativeEvent;
                  if (!poster?.current?.measureInWindow) {
                    onPeek({ item, onDetails, x: pageX, y: pageY });
                    return;
                  }
                  poster.current.measureInWindow((left, top, width, height) => {
                    onPeek({ item, onDetails, x: left + width / 2, y: top + height / 2 });
                  });
                } : undefined}
              >
                {look === 'rank' && <RankNumber value={index + 1} ink={c.accentInk} fill={c.bg} />}
                {look === 'wide' ? <WideFace item={item} innerRef={poster} /> : (
                  <View
                    ref={poster}
                    style={[
                      look === 'rank' ? styles.rankPoster : styles.posterContainer,
                      { backgroundColor: look === 'rank' ? c.bgElevated : c.glassFill, borderColor: c.hairline },
                    ]}
                  >
                    <Image
                      source={item.poster_path ? { uri: `${POSTER_BASE_URL}${item.poster_path}` } : undefined}
                      style={styles.poster}
                      contentFit="cover"
                      transition={prefersStill() ? 0 : 200}
                      recyclingKey={`${item.media_type}-${item.tmdb_id}`}
                      cachePolicy="memory-disk"
                    />
                    {/* A ranked card has no words under it, so a missing poster names itself. */}
                    {look === 'rank' && !item.poster_path && (
                      <Text numberOfLines={5} style={[styles.blankTitle, { color: c.textPrimary }]}>{item.title}</Text>
                    )}
                  </View>
                )}
                {look === 'poster' && (
                  <View style={styles.words}>
                    <Text style={[styles.mediaTitle, { color: c.textPrimary }]} numberOfLines={1}>{item.title}</Text>
                    {!!ratingAndYear(item) && (
                      <Text style={[styles.meta, { color: c.textSecondary }]} numberOfLines={1}>{ratingAndYear(item)}</Text>
                    )}
                    {item.reason && (
                      <Text style={[styles.meta, { color: c.textTertiary }]} numberOfLines={1}>{item.reason}</Text>
                    )}
                  </View>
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

/** The numeral behind a Top 10 poster, drawn as an outline. */
function RankNumber({ value, ink, fill }: { value: number; ink: string; fill: string }) {
  return (
    <View pointerEvents="none" style={[styles.numeral, value === 1 && styles.numeralOne]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={170} height={118}>
        <SvgText x={2} y={110} fontSize={136} fontWeight="900" letterSpacing={-10} fill={fill} stroke={ink} strokeWidth={3}>{value}</SvgText>
      </Svg>
    </View>
  );
}

// Words and controls sit on the picture, so they keep fixed colours in both
// themes.
function WideFace({ item, innerRef }: { item: MediaItem; innerRef?: React.Ref<View> }) {
  const service = item.providers?.[0];
  const more = (item.providers?.length ?? 0) - 1;
  const meta = [ratingAndYear(item), more > 0 && `+${more} more`].filter(Boolean).join(' · ');
  const art = item.backdrop_path
    ? `https://image.tmdb.org/t/p/${isLowEndDevice() ? 'w300' : 'w780'}${item.backdrop_path}`
    : item.poster_path ? `${POSTER_BASE_URL}${item.poster_path}` : null;
  return (
    <View ref={innerRef} style={StyleSheet.absoluteFill}>
      <Image
        source={art ? { uri: art } : undefined}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        transition={prefersStill() ? 0 : 200}
        recyclingKey={`${item.media_type}-${item.tmdb_id}`}
        cachePolicy="memory-disk"
      />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.9)']} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.wideFoot}>
        {service && (service.logo_path
          ? <Image source={{ uri: `${LOGO_BASE_URL}${service.logo_path}` }} style={styles.logo} contentFit="cover" cachePolicy="memory-disk" />
          : <View style={styles.servicePill}><Text maxFontSizeMultiplier={1.2} style={styles.pillText} numberOfLines={1}>{service.provider_name}</Text></View>)}
        <View style={styles.wideWords}>
          <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={styles.wideTitle}>{item.title}</Text>
          {!!meta && <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={styles.wideMeta}>{meta}</Text>}
        </View>
        <AddButton key={`${item.media_type}-${item.tmdb_id}`} item={item} />
      </View>
    </View>
  );
}

function AddButton({ item }: { item: MediaItem }) {
  const { theme: { colors: c } } = useAppTheme();
  const { saving, failed, add, onWatchlist } = usePeekWatchlist({ kind: item.media_type === 'movie' ? 'movie' : 'show', tmdbId: item.tmdb_id });
  return (
    <PressableScale
      onPress={(event) => { event.stopPropagation(); void add(); }}
      disabled={saving || onWatchlist}
      hitSlop={7}
      accessibilityLabel={onWatchlist ? `${item.title} is on your watchlist` : failed ? `Could not add ${item.title}. Try again` : `Add ${item.title} to your watchlist`}
      accessibilityState={{ disabled: saving || onWatchlist, busy: saving }}
      style={[styles.add, onWatchlist && { backgroundColor: c.accentFill }]}
    >
      {saving ? <ActivityIndicator size="small" color="#FFFFFF" />
        : onWatchlist ? <Check size={17} strokeWidth={3} color={c.onAccent} />
          : failed ? <RotateCw size={16} strokeWidth={2.6} color="#FFFFFF" /> : <Plus size={18} strokeWidth={2.6} color="#FFFFFF" />}
    </PressableScale>
  );
}

export default React.memo(HorizontalMediaList);

const POSTER_WIDTH = 118;
const POSTER_HEIGHT = 177;
const WIDE_HEIGHT = 168;
const RANK_WIDTH = 152;
const RANK_HEIGHT = 172;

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
    width: POSTER_WIDTH,
    gap: 8,
    marginRight: 12,
  },
  posterContainer: {
    width: POSTER_WIDTH,
    height: POSTER_HEIGHT,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  words: { gap: 1 },
  mediaTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  meta: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  blankTitle: { position: 'absolute', left: 8, right: 8, top: 10, fontSize: 13, fontWeight: '700' },
  rank: { width: RANK_WIDTH, height: RANK_HEIGHT, marginRight: 14 },
  rankPoster: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 115,
    height: RANK_HEIGHT,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  numeral: { position: 'absolute', left: -2, bottom: -6 },
  // A 1 is narrow and sits right in its box; moved out so its stem shows.
  numeralOne: { left: -14 },
  wide: {
    height: WIDE_HEIGHT,
    marginRight: 12,
    borderRadius: 19,
    borderWidth: 1,
    overflow: 'hidden',
  },
  wideFoot: { position: 'absolute', left: 13, right: 11, bottom: 11, flexDirection: 'row', alignItems: 'center', gap: 10 },
  wideWords: { flex: 1, gap: 1 },
  wideTitle: { color: '#FFFFFF', fontSize: 16.5, lineHeight: 20, fontWeight: '800', letterSpacing: -0.2 },
  wideMeta: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },
  logo: { width: 32, height: 32, borderRadius: 9 },
  servicePill: { maxWidth: 84, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 5 },
  pillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  add: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
});
