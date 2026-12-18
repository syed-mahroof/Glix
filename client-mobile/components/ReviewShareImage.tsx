// client-mobile/components/ReviewShareImage.tsx
// A review as a 9:16 story image (360×640, captured at 1080×1920), in three
// styles the user picks in ReviewShareSheet:
//   • poster — the title's poster on its own blurred art, big stars, verdict
//   • card   — a glass review card floating on the art, reads like a post
//   • ticket — a cinema ticket stub: art on top, tear line, review on the stub
// Always the dark palette (like EndCreditsShareImage) so a share looks the
// same whatever the app theme. Mockup: docs/prototypes/2026-12-02-review-share.html.

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import SharePoster from './SharePoster';
import StarRatingDisplay from './StarRatingDisplay';
import { fitNote, verdict } from '../lib/reviewShare';
import { darkTheme, withAlpha } from '../lib/theme';

export const SHARE_W = 360;
export const SHARE_H = 640;
export type ReviewShareStyle = 'poster' | 'card' | 'ticket';

export interface ReviewShareData {
  kind: 'show' | 'movie';
  title: string;
  year: number | null;
  posterPath: string | null | undefined;
  backdropPath: string | null | undefined;
  rating: number;
  note: string;
  username: string | null | undefined;
  /** Already formatted, e.g. "28 Nov 2026". */
  date: string | null;
}

const c = darkTheme.colors;
const PAPER = '#F2F1EA';
const INK = '#111111';
const POSTER = 'https://image.tmdb.org/t/p/w500';
const BACKDROP = 'https://image.tmdb.org/t/p/w780';

function Art({ path, base, style, blur }: { path: string | null | undefined; base: string; style: object; blur?: number }) {
  const uri = `${base}${path}`;
  if (path && blur) return <Image source={{ uri }} style={style} contentFit="cover" blurRadius={blur} cachePolicy="memory-disk" />;
  return <View style={[style, { backgroundColor: c.bgElevated, overflow: 'hidden' }]}>{path ? <SharePoster key={uri} uri={uri} /> : null}</View>;
}

function Avatar({ name }: { name: string }) {
  return <View style={styles.avatar}><Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text></View>;
}

function Sign({ tagline }: { tagline: string }) {
  return (
    <View style={styles.sign}>
      <Text style={styles.wordmark}>GLIX</Text>
      <Text style={styles.signText}>{tagline}</Text>
    </View>
  );
}

const ReviewShareImage = forwardRef<View, { data: ReviewShareData; variant: ReviewShareStyle; withNote: boolean }>(
  function ReviewShareImage({ data: d, variant, withNote }, ref) {
    const word = verdict(d.rating);
    const user = d.username || 'me';
    const sub = [d.year, d.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ');
    const note = withNote ? d.note.trim() : '';
    const wash = <Art path={d.backdropPath ?? d.posterPath} base={BACKDROP} blur={40} style={styles.wash} />;

    if (variant === 'card') {
      return (
        <View ref={ref} collapsable={false} style={styles.root}>
          {wash}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(c.bg, 0.45) }]} />
          <View style={styles.cardCenter}>
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <View style={styles.who}>
                    <Avatar name={user} />
                    <Text style={styles.whoText}>Review by <Text style={styles.whoName}>{user}</Text></Text>
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={3}>{d.title}{d.year ? <Text style={styles.cardYear}>  {d.year}</Text> : null}</Text>
                  <View style={styles.cardStars}><StarRatingDisplay rating={d.rating} size={17} gap={4} color={c.accentInk} inactiveColor={withAlpha(c.textPrimary, 0.25)} /></View>
                  {d.date && <Text style={styles.cardDate}>Reviewed {d.date}</Text>}
                </View>
                <Art path={d.posterPath} base={POSTER} style={styles.cardPoster} />
              </View>
              {note ? <Text style={styles.cardNote} numberOfLines={12}>{fitNote(note, 420)}</Text> : null}
            </View>
            <Sign tagline="WHAT I'M WATCHING" />
          </View>
        </View>
      );
    }

    if (variant === 'ticket') {
      return (
        <View ref={ref} collapsable={false} style={styles.root}>
          {wash}
          <LinearGradient colors={[withAlpha(c.bg, 0.35), withAlpha(c.bg, 0.75)]} style={StyleSheet.absoluteFill} />
          <View style={styles.cardCenter}>
            <View style={styles.ticket}>
              <View>
                <Art path={d.backdropPath ?? d.posterPath} base={BACKDROP} style={styles.ticketArt} />
                <View style={styles.admit}><Text style={styles.admitText}>ADMIT ONE · GLIX</Text></View>
              </View>
              <View style={styles.perf}>
                <View style={[styles.notch, { left: -10 }]} />
                {Array.from({ length: 20 }, (_, i) => <View key={i} style={styles.dash} />)}
                <View style={[styles.notch, { right: -10 }]} />
              </View>
              <View style={styles.stub}>
                <Text style={styles.ticketTitle} numberOfLines={2}>{d.title}</Text>
                <View style={{ marginTop: 6 }}><StarRatingDisplay rating={d.rating} size={19} gap={4} color={INK} inactiveColor={withAlpha(INK, 0.18)} /></View>
                {note ? <Text style={styles.ticketNote} numberOfLines={7}>“{fitNote(note, 240)}”</Text> : null}
                <View style={styles.meta}>
                  {([['REVIEWED', d.date ?? '—'], ['VERDICT', word ?? '—'], ['BY', `@${user}`]] as const).map(([k, v]) => (
                    <View key={k} style={{ flexShrink: 1 }}>
                      <Text style={styles.metaKey}>{k}</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>{v.toUpperCase()}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
            <Sign tagline={d.kind === 'movie' ? 'FROM MY SEAT' : 'FROM MY COUCH'} />
          </View>
        </View>
      );
    }

    return (
      <View ref={ref} collapsable={false} style={styles.root}>
        {wash}
        <LinearGradient colors={[withAlpha(c.bg, 0.25), withAlpha(c.bg, 0.55), c.bg]} locations={[0, 0.45, 0.88]} style={StyleSheet.absoluteFill} />
        <View style={styles.poster}>
          <Text style={styles.eyebrow}>MY REVIEW</Text>
          <Art path={d.posterPath} base={POSTER} style={styles.posterArt} />
          <Text style={styles.posterTitle} numberOfLines={2}>{d.title}</Text>
          {sub ? <Text style={styles.posterSub}>{sub}</Text> : null}
          <View style={{ marginTop: 12 }}><StarRatingDisplay rating={d.rating} size={26} gap={6} color={c.accentInk} inactiveColor={withAlpha(c.textPrimary, 0.25)} /></View>
          {word && <Text style={styles.posterVerdict}>{word.toUpperCase()}</Text>}
          {note ? <Text style={styles.posterNote} numberOfLines={6}>“{fitNote(note, 210)}”</Text> : null}
          <View style={styles.by}>
            <Avatar name={user} />
            <Text style={styles.byText}>@{user} <Text style={{ opacity: 0.55 }}>on</Text></Text>
            <Text style={styles.wordmark}>GLIX</Text>
          </View>
        </View>
      </View>
    );
  });

export default ReviewShareImage;

const styles = StyleSheet.create({
  root: { width: SHARE_W, height: SHARE_H, backgroundColor: c.bg, overflow: 'hidden' },
  wash: { position: 'absolute', top: -60, left: -60, right: -60, bottom: -60, opacity: 0.9 },
  avatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: c.onAccent, fontSize: 12, fontWeight: '900' },
  sign: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8, marginTop: 22 },
  wordmark: { color: c.accentInk, fontSize: 14, fontWeight: '900', letterSpacing: 3 },
  signText: { color: withAlpha(c.textPrimary, 0.75), fontSize: 9.5, fontWeight: '800', letterSpacing: 1.8 },

  poster: { flex: 1, alignItems: 'center', paddingHorizontal: 26, paddingTop: 34, paddingBottom: 26 },
  eyebrow: { color: c.accentInk, fontSize: 9.5, fontWeight: '800', letterSpacing: 2.4 },
  posterArt: { width: 156, height: 234, borderRadius: 10, marginTop: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(c.textPrimary, 0.25) },
  posterTitle: { color: c.textPrimary, fontSize: 24, fontWeight: '900', letterSpacing: -0.6, textAlign: 'center', marginTop: 16, lineHeight: 27 },
  posterSub: { color: withAlpha(c.textPrimary, 0.6), fontSize: 12, fontWeight: '600', marginTop: 3 },
  posterVerdict: { color: c.accentInk, fontSize: 10, fontWeight: '800', letterSpacing: 2.5, marginTop: 6 },
  posterNote: { color: c.textPrimary, fontSize: 14, lineHeight: 21, fontStyle: 'italic', textAlign: 'center', marginTop: 12 },
  by: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto' },
  byText: { color: withAlpha(c.textPrimary, 0.8), fontSize: 11.5, fontWeight: '600' },

  cardCenter: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  card: { backgroundColor: 'rgba(14,14,14,0.86)', borderRadius: 22, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(c.textPrimary, 0.16) },
  cardTop: { flexDirection: 'row', gap: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  whoText: { color: withAlpha(c.textPrimary, 0.7), fontSize: 11.5 },
  whoName: { color: c.textPrimary, fontWeight: '800' },
  cardTitle: { color: c.textPrimary, fontSize: 20, fontWeight: '900', letterSpacing: -0.5, lineHeight: 24, marginTop: 10 },
  cardYear: { color: withAlpha(c.textPrimary, 0.5), fontSize: 14, fontWeight: '600', letterSpacing: 0 },
  cardStars: { marginTop: 8 },
  cardDate: { color: withAlpha(c.textPrimary, 0.55), fontSize: 11, marginTop: 6 },
  cardPoster: { width: 78, height: 117, borderRadius: 8 },
  cardNote: { color: withAlpha(c.textPrimary, 0.92), fontSize: 14, lineHeight: 21, marginTop: 14 },

  ticket: { transform: [{ rotate: '-3deg' }], shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 24, shadowOffset: { width: 0, height: 18 }, elevation: 12 },
  ticketArt: { height: 190, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  admit: { position: 'absolute', top: 12, left: 12, backgroundColor: c.accentFill, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  admitText: { color: c.onAccent, fontSize: 9, fontWeight: '900', letterSpacing: 2 },
  perf: { height: 20, backgroundColor: PAPER, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  notch: { position: 'absolute', top: 0, width: 20, height: 20, borderRadius: 10, backgroundColor: '#050505' },
  dash: { width: 6, height: 2, borderRadius: 1, backgroundColor: withAlpha(INK, 0.18) },
  stub: { backgroundColor: PAPER, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, paddingHorizontal: 18, paddingTop: 4, paddingBottom: 16 },
  ticketTitle: { color: INK, fontSize: 22, fontWeight: '900', letterSpacing: -0.6, lineHeight: 25 },
  ticketNote: { color: '#333333', fontSize: 13, lineHeight: 19, marginTop: 10 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 14, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: withAlpha(INK, 0.2) },
  metaKey: { color: '#777777', fontSize: 8, fontWeight: '800', letterSpacing: 1.5 },
  metaValue: { color: INK, fontSize: 11, fontWeight: '800', marginTop: 2 },
});
