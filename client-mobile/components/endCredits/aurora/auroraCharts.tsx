// Aurora charts drawn in light: month/hour ribbons, ranked light bars, genre rings and the hours count-up.
// Everything animates transform/opacity on the UI thread once per activation (instant under Reduce Motion).
// Each chart is one labelled element for screen readers; its bars and rings are hidden from them.
import React, { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import Svg, { Circle } from 'react-native-svg';

import type { TopShow, YearReview, YearReviewTitle } from '../../../store/watchStore';
import { Glass, useAu } from './auroraUi';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** 0 -> 1 once the card is active (instant under Reduce Motion). */
function useGrow(delay: number, ms: number) {
  const { active, reduce } = useAu();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!active) return;
    if (reduce) { v.value = 1; return; }
    v.value = 0;
    v.value = withDelay(delay, withTiming(1, { duration: ms, easing: Easing.out(Easing.cubic) }));
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, delay, ms, v]);
  return v;
}

/** Index of the first maximum, or -1 if empty or nothing is above zero. */
export const peakIndex = (values: number[]) => {
  const max = Math.max(0, ...values);
  return max > 0 ? values.indexOf(max) : -1;
};

/** Below this window height the ranked lists and the poster fan compact. */
export const SHORT_H = 740;

const HIDE = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;
const dim = (look: number) => (look === 2 ? 0.25 : 0.35);

function RibbonBar({ i, h, peak }: { i: number; h: number; peak: boolean }) {
  const { pal, look } = useAu();
  const g = useGrow(i * 40, 1100);
  const st = useAnimatedStyle(() => ({ transform: [{ scaleY: g.value }] }));
  return (
    <Animated.View testID={peak ? 'au-bar-peak' : undefined} style={[{ height: h, transformOrigin: 'bottom' }, st]}>
      {peak ? <View style={{ position: 'absolute', left: -3, right: -3, top: -3, bottom: 0, borderRadius: 6, backgroundColor: pal.accent, opacity: 0.3 }} /> : null}
      <View style={{ flex: 1, borderRadius: 3, backgroundColor: peak ? pal.accent : pal.ink, opacity: peak ? 1 : dim(look) }} />
    </Animated.View>
  );
}

/** One bar per value; the peak is lit. `labels` sit under the bars ('' for none). */
const RIBBON_H = 84;
export function Ribbon({ values, labels, label }: { values: number[]; labels: string[]; label: string }) {
  const { pal } = useAu();
  const height = RIBBON_H;
  const max = Math.max(...values, 0), peak = peakIndex(values);
  return (
    <View accessible accessibilityLabel={label}>
      <View {...HIDE} style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: values.length > 12 ? 2 : 4 }}>
        {values.map((v, i) => (
          <View key={i} testID="au-bar" style={{ flex: 1, height, justifyContent: 'flex-end' }}>
            <RibbonBar i={i} h={max > 0 ? Math.max(3, (v / max) * height) : 3} peak={i === peak} />
          </View>
        ))}
      </View>
      <View {...HIDE} style={{ flexDirection: 'row', gap: values.length > 12 ? 2 : 4, marginTop: 6 }}>
        {/* Each label may be wider than its bar (24 hours): it starts at its bar and overflows to the right instead of truncating. */}
        {values.map((_, i) => <View key={i} style={{ flex: 1, overflow: 'visible' }}><Text style={{ width: 32, fontSize: 10, textAlign: values.length > 12 ? 'left' : 'center', alignSelf: values.length > 12 ? 'flex-start' : 'center', color: pal.ink, opacity: 0.7 }}>{labels[i] ?? ''}</Text></View>)}
      </View>
    </View>
  );
}

/** A 4 pt bar for a 0-1 share, growing from the left. */
export function LightBar({ share, peak }: { share: number; peak?: boolean }) {
  const { pal, look } = useAu();
  const g = useGrow(300, 1000);
  const s = Math.min(1, Math.max(0, share));
  const st = useAnimatedStyle(() => ({ transform: [{ scaleX: g.value }] }));
  return (
    <View {...HIDE} style={{ height: 4, width: '100%' }}>
      <Animated.View testID="au-lightbar" style={[{ width: `${s * 100}%`, height: 4, transformOrigin: 'left' }, st]}>
        {peak ? <View style={{ position: 'absolute', left: 0, right: 0, top: -3, bottom: -3, borderRadius: 5, backgroundColor: pal.accent, opacity: 0.3 }} /> : null}
        <View style={{ flex: 1, borderRadius: 2, backgroundColor: peak ? pal.accent : pal.ink, opacity: peak ? 1 : dim(look) }} />
      </Animated.View>
    </View>
  );
}

/** The number counts 0 -> value (1.2 s) when the card opens; only this Text re-renders. Screen readers get the final value. */
export function CountUp({ value, size, style }: { value: number; size: number; style?: object }) {
  const { active, reduce, pal } = useAu();
  const [n, setN] = useState(reduce ? value : 0);
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) { v.value = 1; setN(value); return; }
    if (!active) return;
    v.value = 0;
    v.value = withTiming(1, { duration: 1200, easing: Easing.out(Easing.cubic) });
    return () => { cancelAnimation(v); v.value = 1; };
  }, [active, reduce, value, v]);
  useAnimatedReaction(() => Math.round(v.value * value), (c, p) => { if (c !== p) runOnJS(setN)(c); }, [value]);
  const final = value.toLocaleString('en-US');
  return (
    <Text testID="au-count" accessibilityLabel={final} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[{ fontSize: size, fontWeight: '200', color: pal.ink }, style]}>
      {(reduce ? value : n).toLocaleString('en-US')}
    </Text>
  );
}

/** 12 monthly hours by `month` (1-12), or null when `months` is missing or all zero. */
export function monthHours(r: YearReview): number[] | null {
  if (!r.months?.length) return null;
  const out = Array<number>(12).fill(0);
  for (const m of r.months) if (m.month >= 1 && m.month <= 12) out[m.month - 1] = ((m.series_minutes || 0) + (m.movie_minutes || 0)) / 60;
  return out.some((x) => x > 0) ? out : null;
}

/** Minutes (matched by tmdb_id in `pool`) as "{h} h"; no match falls back to episodes as "{n} ep". */
export function rankRows(titles: (TopShow | YearReviewTitle)[], pool: YearReviewTitle[], max: number) {
  return titles.slice(0, max).map((t) => {
    const hit = pool.find((p) => p.tmdb_id === t.tmdb_id);
    return hit
      ? { id: t.tmdb_id, title: t.title, poster: t.poster_path, value: hit.minutes_watched, text: `${Math.round(hit.minutes_watched / 60)} h` }
      : { id: t.tmdb_id, title: t.title, poster: t.poster_path, value: t.episodes_watched, text: `${t.episodes_watched} ep` };
  });
}

/** First 5 genres, each as a rounded share of those 5. */
export function genreShares(g: { genre: string; count: number }[]) {
  const top = g.slice(0, 5), sum = top.reduce((a, x) => a + x.count, 0);
  return sum > 0 ? top.map((x) => ({ genre: x.genre, pct: Math.round((x.count / sum) * 100) })) : [];
}

/** Glass list rows: rank, optional poster thumb, title (2 lines), a light bar and the figure. #1 is lit. */
export function Ranked({ rows, thumbs, head }: { rows: ReturnType<typeof rankRows>; thumbs?: boolean; head?: React.ReactNode }) {
  const { pal } = useAu();
  const lines = useWindowDimensions().height < SHORT_H ? 1 : 2; // five 2-line rows overflow a short phone
  const top = rows[0]?.value || 1;
  return (
    <Glass style={{ paddingVertical: 18, gap: 12 }}>
      {head}
      {rows.map((x, i) => (
        <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ width: 18, fontSize: 14, fontWeight: '600', color: pal.ink, opacity: 0.7 }}>{i + 1}</Text>
          {thumbs ? <View style={{ width: 28, height: 42, borderRadius: 5, overflow: 'hidden', backgroundColor: pal.lights[0] }}>{x.poster ? <Image source={{ uri: `https://image.tmdb.org/t/p/w92${x.poster}` }} style={{ flex: 1 }} contentFit="cover" cachePolicy="memory-disk" /> : null}</View> : null}
          <View style={{ flex: 1, gap: 6 }}>
            <Text numberOfLines={lines} style={{ fontSize: 15, fontWeight: '600', color: pal.ink }}>{x.title}</Text>
            <LightBar share={x.value / top} peak={i === 0} />
          </View>
          <Text numberOfLines={1} style={{ minWidth: 44, textAlign: 'right', fontSize: 14, fontWeight: '600', color: pal.ink, opacity: 0.85 }}>{x.text}</Text>
        </View>
      ))}
    </Glass>
  );
}

function RingArc({ r, pct, color, i }: { r: number; pct: number; color: string; i: number }) {
  const g = useGrow(i * 150, 1500);
  const c = 2 * Math.PI * r;
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - (g.value * pct) / 100) }));
  return <AnimatedCircle cx={60} cy={60} r={r} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${c}`} animatedProps={props} transform="rotate(-90 60 60)" />;
}

/** Concentric genre rings (arc = share) with a dot / genre / % legend. */
export function Rings({ shares, label }: { shares: { genre: string; pct: number }[]; label: string }) {
  const { pal } = useAu();
  const cols = [pal.accent, pal.accent2, ...pal.lights];
  const track = pal.ink === '#ffffff' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
      <View {...HIDE} style={{ width: 120, height: 120 }}>
        <Svg width={120} height={120} viewBox="0 0 120 120">
          {shares.map((s, i) => <Circle key={`t${s.genre}`} cx={60} cy={60} r={52 - i * 10} fill="none" stroke={track} strokeWidth={8} />)}
          {shares.map((s, i) => <RingArc key={s.genre} i={i} r={52 - i * 10} pct={s.pct} color={cols[i]} />)}
        </Svg>
      </View>
      <View {...HIDE} style={{ flex: 1, gap: 8 }}>
        {shares.map((s, i) => (
          <View key={s.genre} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cols[i] }} />
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: pal.ink }}>{s.genre}</Text>
            <Text style={{ fontSize: 14, fontWeight: '600', color: pal.ink, opacity: 0.85 }}>{`${s.pct}%`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
