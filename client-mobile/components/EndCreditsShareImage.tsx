// client-mobile/components/EndCreditsShareImage.tsx
// The End Credits share image: a 9:16 "movie poster" of the user's year,
// laid out at 360×640 and captured at 1080×1920 so it fills a story edge to
// edge. Draws on Spotify's top-5 cards, Apple Replay's art collage and
// Letterboxd's film feel, and closes with a film-poster billing block
// ("Starring …") — the End Credits idea. Always uses the dark palette so a
// shared year looks the same whatever the app theme.

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { primeTime, watcherType } from '../lib/endCredits';
import { darkTheme, withAlpha } from '../lib/theme';
import type { YearReview } from '../store/watchStore';
import SharePoster from './SharePoster';

export const SHARE_W = 360;
export const SHARE_H = 640;
const c = darkTheme.colors;
const TMDB = 'https://image.tmdb.org/t/p/w500';

function Poster({ path, style }: { path: string | null | undefined; style: object }) {
  return <View style={[styles.poster, style]}>{path ? <SharePoster uri={`${TMDB}${path}`} style={styles.posterImage} /> : null}</View>;
}

const EndCreditsShareImage = forwardRef<View, { r: YearReview }>(function EndCreditsShareImage({ r }, ref) {
  const shows = r.watched_shows ?? [];
  const movies = r.watched_movies ?? [];
  const lead = shows[0] ?? movies[0];
  const side = [...shows.slice(1), ...movies].filter((t) => t.poster_path).slice(0, 4);
  const starring = (shows.length ? shows : movies).slice(0, 5).map((t) => t.title);
  const featuring = shows.length ? movies.slice(0, 3).map((t) => t.title) : [];
  const prime = primeTime(r.hour_counts);
  const type = watcherType(r);
  const stats: [string, string][] = [
    [String(r.episodes_watched), 'EPISODES'],
    [String(r.unique_movies ?? 0), 'FILMS'],
    [String(r.longest_streak), 'DAY STREAK'],
  ];
  const extra = [
    r.favorite_genre && ['GENRE', r.favorite_genre],
    prime && ['PRIME TIME', prime],
    r.favorite_weekday && ['FAVOURITE DAY', `${r.favorite_weekday}s`],
  ].filter(Boolean) as [string, string][];
  const B = ({ children }: { children: React.ReactNode }) => <Text style={styles.billStrong}>{children}</Text>;

  return (
    <View ref={ref} collapsable={false} style={styles.root}>
      {lead && <Image source={{ uri: `${TMDB}${lead.backdrop_path ?? lead.poster_path}` }} style={styles.wash} blurRadius={40} contentFit="cover" />}
      <LinearGradient colors={[withAlpha(c.bg, 0.15), withAlpha(c.bg, 0.55), c.bg]} locations={[0, 0.45, 0.8]} style={StyleSheet.absoluteFill} />

      <View style={styles.head}>
        <Text style={[styles.eyebrow, { color: c.accentInk }]}>GLIX PRESENTS</Text>
        <Text style={[styles.eyebrow, { color: c.textPrimary }]}>END CREDITS</Text>
      </View>

      <View style={styles.collage}>
        {side.map((t, i) => {
          const left = i % 2 === 0;
          const tier = Math.floor(i / 2);
          return <Poster key={`${t.media_type}-${t.tmdb_id}`} path={t.poster_path}
            style={[styles.sidePoster, { [left ? 'left' : 'right']: 28 - tier * 22, top: 30 + tier * 18, opacity: 1 - tier * 0.25,
              transform: [{ rotate: `${(left ? -1 : 1) * (8 + tier * 6)}deg` }], zIndex: 2 - tier }]} />;
        })}
        <Poster path={lead?.poster_path} style={styles.leadPoster} />
      </View>

      <Text style={[styles.year, { color: c.accentInk }]}>{r.year}</Text>
      <Text style={[styles.hours, { color: c.textPrimary }]}>{Math.round(r.hours_watched)} HOURS OF STORIES</Text>

      <View style={[styles.stats, { borderColor: withAlpha(c.textPrimary, 0.18) }]}>
        {stats.map(([v, l], i) => (
          <View key={l} style={[styles.stat, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(c.textPrimary, 0.18) }]}>
            <Text style={[styles.statValue, { color: c.textPrimary }]}>{v}</Text>
            <Text style={[styles.statLabel, { color: c.textSecondary }]}>{l}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.typeLabel, { color: c.textSecondary }]}>WATCHER TYPE</Text>
      <Text style={[styles.type, { color: c.accentInk }]}>{type.title}</Text>

      <View style={styles.bill}>
        <Text style={[styles.billText, { color: c.textSecondary }]}>
          STARRING <B>{starring.join(' · ').toUpperCase()}</B>
          {featuring.length > 0 && <>{'   '}ALSO FEATURING <B>{featuring.join(' · ').toUpperCase()}</B></>}
          {extra.map(([k, v]) => <React.Fragment key={k}>{'   '}{k} <B>{v.toUpperCase()}</B></React.Fragment>)}
        </Text>
        <View style={styles.sign}>
          <Text style={[styles.wordmark, { color: c.accentInk }]}>GLIX</Text>
          <Text style={[styles.signText, { color: c.textTertiary }]}>MY {r.year} IN WATCHES</Text>
        </View>
      </View>
    </View>
  );
});

export default EndCreditsShareImage;

const styles = StyleSheet.create({
  root: { width: SHARE_W, height: SHARE_H, backgroundColor: c.bg, overflow: 'hidden', paddingHorizontal: 22, paddingTop: 22 },
  wash: { position: 'absolute', top: -40, left: -40, right: -40, height: 460, opacity: 0.8 },
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 2.4 },
  poster: { borderRadius: 8, backgroundColor: c.bgElevated },
  posterImage: { ...StyleSheet.absoluteFillObject, borderRadius: 8 }, // on the image: clipping the box would cut its shadow
  collage: { height: 222, marginTop: 14, alignItems: 'center' },
  leadPoster: { width: 136, height: 204, zIndex: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(c.textPrimary, 0.25), shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 12 } },
  sidePoster: { position: 'absolute', width: 96, height: 144 },
  year: { fontSize: 96, fontWeight: '900', letterSpacing: -6, lineHeight: 98, textAlign: 'center', marginTop: -6 },
  hours: { fontSize: 13, fontWeight: '800', letterSpacing: 3, textAlign: 'center' },
  stats: { flexDirection: 'row', marginTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  statLabel: { fontSize: 8, fontWeight: '700', letterSpacing: 1.6, marginTop: 2 },
  typeLabel: { fontSize: 8, fontWeight: '700', letterSpacing: 2, textAlign: 'center', marginTop: 14 },
  type: { fontSize: 24, fontWeight: '900', letterSpacing: -0.6, textAlign: 'center', marginTop: 2 },
  bill: { marginTop: 'auto', paddingTop: 14, paddingBottom: 18, alignItems: 'center' },
  billText: { fontSize: 8.5, lineHeight: 12, letterSpacing: 0.6, textAlign: 'center', fontWeight: '600' },
  billStrong: { fontWeight: '900', color: c.textPrimary },
  sign: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 12 },
  wordmark: { fontSize: 15, fontWeight: '900', letterSpacing: 3 },
  signText: { fontSize: 8, fontWeight: '700', letterSpacing: 2 },
});
