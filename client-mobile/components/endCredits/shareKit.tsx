// The last page of every edition IS the picture it shares: one 360 x 640 artwork, shown scaled by `ShareStage`
// and captured at its own size. Each edition draws its artwork in <Edition>Share.tsx with the pieces below.
import * as Sharing from 'expo-sharing';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { topTitles, yearTotals, type TopTitle } from '../../lib/endCreditsFacts';
import { contrastRatio } from '../../lib/endCreditsTint';
import { extractErrorMessage } from '../../lib/errors';
import type { YearReview } from '../../store/watchStore';
import { SHARE_H, SHARE_W } from '../EndCreditsShareImage';

export interface Share {
  frame: React.RefObject<View | null>; /** Posters still loading. */ pending: Set<string>; label: string; tint: string;
  capturing: boolean; share(): void; error: string | null; clearError(): void;
}
export const ShareCtx = createContext<Share>({ frame: { current: null }, pending: new Set(), label: '', tint: '#888888', capturing: false, share: () => {}, error: null, clearError: () => {} });
export const useShare = () => useContext(ShareCtx);

const POSTER_WAIT = 40; // x 100 ms: after 4 s a poster that will not load is shared as it is

/** `label`: the small line on the picture, e.g. "VOL. 1 · CONTOUR". */
export function useEditionShare(year: number, label: string, tint: string): Share {
  const frame = useRef<View>(null), pending = useRef(new Set<string>()).current;
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []); // unmounted mid-share: drop the pending capture
  const pause = () => new Promise((res) => { wait.current = setTimeout(res, 100); });
  const share = async () => {
    if (capturing) return;
    setCapturing(true);
    let uri: string | undefined;
    try {
      if (!(await Sharing.isAvailableAsync())) { setError('Sharing is not available on this device.'); return; }
      for (let i = 0; i < POSTER_WAIT && pending.size; i++) await pause();
      await pause(); // a poster that just loaded still has to be drawn
      uri = await captureRef(frame, { format: 'png', quality: 1, width: SHARE_W * 3, height: SHARE_H * 3 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `My ${year} End Credits on GLIX` });
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      if (uri) releaseCapture(uri);
      setCapturing(false);
    }
  };
  return { frame, pending, label, tint, capturing, share, error, clearError: () => setError(null) };
}

/** Fits the artwork between the chrome and the buttons. `top` and `bottom` are the room to leave on each side. */
export function ShareStage({ r, top, bottom, radius = 18, children }: { r: YearReview; top: number; bottom: number; radius?: number; children: React.ReactNode }) {
  const { width: W, height: H } = useWindowDimensions(), { frame } = useShare();
  const [box, setBox] = useState({ w: W - 32, h: H - top - bottom }); // a guess until laid out: some editions draw on a narrower page
  const k = Math.max(0.1, Math.min(box.w / SHARE_W, box.h / SHARE_H, 1.2));
  const said = `Your share picture. ${topTitles(r).map((t) => t.title).join(', ')}. ${yearTotals(r).map((t) => t.join(' ')).join(', ')}.`;
  return (
    <View testID="share-stage" pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel={said} style={[styles.stage, { top, bottom }]}
      onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (w > 0 && h > 0) setBox({ w, h }); }}>
      <View style={[styles.shadow, { width: SHARE_W * k, height: SHARE_H * k, borderRadius: radius * k }]}>
        <View style={[StyleSheet.absoluteFill, { borderRadius: radius * k, overflow: 'hidden' }]}>
          <View style={[styles.art, { transform: [{ scale: k }] }]}>
            <View ref={frame} testID="share-art" collapsable={false} style={styles.art}>{children}</View>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Every word on the picture: a fixed size, because it is a picture. */
export const T = ({ children, style, lines = 1, ...p }: { children: React.ReactNode; style?: StyleProp<TextStyle>; lines?: number; testID?: string }) => (
  <Text allowFontScaling={false} numberOfLines={lines} {...p} style={style}>{children}</Text>
);

/** A poster (or `path` from another shape), or a tile with the title when there is none.
 *  React Native's own Image, not expo-image: Android's capture cannot draw the hardware bitmaps Glide hands out. */
export function Art({ t, path = t.poster, w, h = w * 1.5, res = 'w500', tile, style }: {
  t: TopTitle; path?: string | null; w: number; h?: number; res?: 'w500' | 'w780'; /** The tile; without `ink`, black or white, whichever reads better on `bg`. */ tile: { bg: string; ink?: string; type?: TextStyle; /** For a poster lying partly under another: its place in the list, set where it shows, instead of a cut title. */ side?: 'left' | 'right' }; style?: StyleProp<ViewStyle>;
}) {
  const { pending } = useShare();
  const [failed, setFailed] = useState(false);
  const key = `${t.id}${path}${res}`, show = !!path && !failed;
  useEffect(() => { if (show) pending.add(key); return () => { pending.delete(key); }; }, [show, key, pending]);
  const done = () => { pending.delete(key); };
  // Faces sit high on a poster: one cut shorter than 2:3 loses most of its foot, not its head.
  const size = tile.side ? w * 0.3 : Math.max(9, w * 0.13);
  const full = path === t.poster ? Math.max(h, w * 1.5) : h;
  return (
    <View style={[{ width: w, height: h, backgroundColor: tile.bg, overflow: 'hidden' }, style]}>
      {show ? <Image testID="share-poster" source={{ uri: `https://image.tmdb.org/t/p/${res}${path}` }} onLoad={done} onError={() => { done(); setFailed(true); }} fadeDuration={0} resizeMode="cover" style={[styles.photo, { width: w, height: full, top: (h - full) * 0.2 }]} />
        : <View style={styles.tile}><T lines={5} style={[styles.tileText, tile.type, { textAlign: tile.side, color: tile.ink ?? (contrastRatio('#ffffff', tile.bg) >= contrastRatio('#111111', tile.bg) ? '#ffffff' : '#111111'), fontSize: size, lineHeight: size * 1.15 }]}>{tile.side ? t.mark : t.title}</T></View>}
    </View>
  );
}

const WIDE = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7ff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60]/g;
/** Type for a name in `width`: the full size, or smaller, or below `min` two lines, up to `two` if they fit. `ratio` is the font's average letter width.
 *  Worked out here because `adjustsFontSizeToFit` gives every row of a list its own size. */
export function nameFit(text: string, width: number, max: number, min: number, ratio: number, two = min) {
  const wide = (text.match(WIDE) ?? []).length, one = width / ((text.length - wide) * ratio + wide || 1);
  return one >= min ? { size: Math.min(max, Math.floor(one * 2) / 2), lines: 1 } : { size: Math.max(min, Math.min(two, Math.floor(one * 3.4) / 2)), lines: 2 };
}

/** A year with few titles still fills the picture: up to 1.8 times the row height, and the artwork takes what is left of the five rows. */
export const listHeight = (n: number, row: number) => row * Math.min(5, n * 1.8);

/** The ranked names: mark, title, hours. Every row is equally high, whatever the name needs; `row` is the height with five. */
export function Names({ items, width, row: row5, max: max5, min, ratio, type, ink, accent, sub, note = 3, thumb, line }: {
  items: TopTitle[]; width: number; row: number; max: number; min: number; ratio: number; type(size: number): TextStyle; ink: string; accent: string; sub: string; /** Width of the hours, in `max` sizes. */ note?: number;
  thumb?: (t: TopTitle) => React.ReactNode; line?: string;
}) {
  const row = listHeight(items.length, row5) / (items.length || 1), max = max5 * Math.min(1.35, row / row5);
  const left = max * 1.35, right = max * note, name = width - left - right - (thumb ? row5 * 0.62 + 8 : 0);
  return (
    <View style={{ width }}>
      {items.map((t, i) => {
        const f = nameFit(t.title, name, max, min, ratio, Math.min(max, row / 2.3));
        return (
          <View key={t.id} style={[styles.row, { height: row }, !!line && i > 0 && { borderTopWidth: 1, borderColor: line }]}>
            <T style={[type(max), { width: left, color: accent }]}>{t.mark}</T>
            {thumb ? <View style={{ width: row5 * 0.62, marginRight: 8 }}>{thumb(t)}</View> : null}
            <T testID="share-name" lines={f.lines} style={[type(f.size), { flex: 1, lineHeight: f.size * 1.14, color: ink }]}>{t.title}</T>
            <T style={[type(Math.max(11, max * 0.82)), { width: right, textAlign: 'right', color: sub }]}>{t.note}</T>
          </View>
        );
      })}
    </View>
  );
}

/** GLIX and the year on the left, the volume and look on the right. */
export function Signature({ r, ink, style, type }: { r: YearReview; ink: string; style?: StyleProp<ViewStyle>; type?: TextStyle }) {
  const { label } = useShare();
  return (
    <View style={[styles.sign, style]}>
      <T style={[styles.glix, type, { color: ink }]}>{`GLIX  ${r.year}`}</T>
      <T style={[styles.label, { color: ink }]}>{label}</T>
    </View>
  );
}

/** The five titles and the totals, worked out once per review. */
export const useYear = (r: YearReview) => useMemo(() => ({ items: topTitles(r), totals: yearTotals(r) }), [r]);

const styles = StyleSheet.create({
  stage: { position: 'absolute', left: 16, right: 16, alignItems: 'center', justifyContent: 'center' },
  shadow: { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 24, shadowOffset: { width: 0, height: 14 } },
  art: { position: 'absolute', left: 0, top: 0, width: SHARE_W, height: SHARE_H, overflow: 'hidden', transformOrigin: 'top left' },
  photo: { position: 'absolute', left: 0 },
  tile: { flex: 1, justifyContent: 'flex-end', padding: 7 },
  tileText: { fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center' },
  sign: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glix: { fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 1.6 },
});
