// Mixtape chart pieces: tracklist, segment meter, waveform and cassette. Each chart is one labelled
// element for screen readers; its parts are hidden from them. Hold to inspect: `hold` (from the shell)
// picks the nearest item and shows a bubble above it.
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { hourLabel } from '../../../lib/endCredits';
import { peakIndex, SHORT_H } from '../aurora/auroraCharts';
import { display, Fade, SlideIn, useMx } from './mixtapeUi';

const TMDB = 'https://image.tmdb.org/t/p/w342';
const HIDE = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;
type Rect = { x: number; y: number; w: number; h: number };

export function Poster({ path, style }: { path: string | null | undefined; style: object }) {
  return path ? <Image source={{ uri: `${TMDB}${path}` }} style={style} contentFit="cover" cachePolicy="memory-disk" /> : <View style={[style, { backgroundColor: 'rgba(255,255,255,0.18)' }]} />;
}

/** Index of the rect whose centre is closest to `p` on `axis`; -1 for none. */
export function nearest(rects: Rect[], p: { x: number; y: number }, axis: 'x' | 'y'): number {
  let best = -1, d = Infinity;
  rects.forEach((r, i) => {
    const e = Math.abs((axis === 'x' ? r.x + r.w / 2 : r.y + r.h / 2) - p[axis]);
    if (e < d) { d = e; best = i; }
  });
  return best;
}

/** Refs to put on `count` items; `picked` is the item under the held finger (-1 when not holding). */
export function useHoldPick(count: number, axis: 'x' | 'y') {
  const { hold } = useMx();
  const refs = useMemo(() => Array.from({ length: count }, () => React.createRef<View>()), [count]);
  const [picked, setPicked] = useState(-1);
  useEffect(() => {
    setPicked(-1);
    if (!hold) return;
    let rects: Rect[] = [], pending = false, gen = 0;
    const sync = () => {
      const p = hold.get();
      if (!p) { gen++; pending = false; rects = []; setPicked(-1); return; }
      if (rects.length) { setPicked(nearest(rects, p, axis)); return; }
      if (pending) return;
      pending = true;
      const g = gen;
      Promise.all(refs.map((r) => new Promise<Rect>((res) => {
        if (r.current) r.current.measureInWindow((x, y, w, h) => res({ x, y, w, h })); else res({ x: -1e6, y: -1e6, w: 0, h: 0 });
      }))).then((rs) => {
        if (g !== gen) return;
        pending = false; rects = rs;
        const q = hold.get();
        if (q) setPicked(nearest(rs, q, axis));
      });
    };
    const off = hold.subscribe(sync);
    return () => { off(); gen++; };
  }, [hold, refs, axis]);
  return { refs, picked };
}

/** Dark bubble above its parent item; the parent must be positioned (every View is). */
export function Bubble({ text, edge = 'center' }: { text: string; edge?: 'start' | 'center' | 'end' }) {
  const { block } = useMx();
  const pin = edge === 'start' ? { left: 0, alignItems: 'flex-start' as const } : edge === 'end' ? { right: 0, alignItems: 'flex-end' as const } : styles.bubbleMid;
  return (
    <View {...HIDE} pointerEvents="none" style={[styles.bubbleBox, pin]}>
      <Text style={[styles.bubble, { borderColor: block.hot }]}>{text}</Text>
    </View>
  );
}

const edgeOf = (i: number, n: number) => (i < n / 3 ? 'start' : i >= (2 * n) / 3 ? 'end' : 'center');

const hmm = (min: number) => (min > 0 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}` : '');

export interface TrackRow { title: string; poster: string | null; minutes: number; date: string | null }
/** Numbered tracks B1..: poster, title, length (h:mm). */
export function Tracks({ rows, label }: { rows: TrackRow[]; label: string }) {
  const { block, font } = useMx();
  const lines = useWindowDimensions().height < SHORT_H ? 1 : 2; // five 2-line rows overflow a short phone
  const { refs, picked } = useHoldPick(rows.length, 'y');
  return (
    <View accessible accessibilityLabel={label} style={{ gap: 4 }}>
      {rows.map((t, i) => (
        <SlideIn key={i} delay={i * 100}>
          <View ref={refs[i]} testID="mx-track" {...HIDE} style={[styles.track, { borderBottomColor: block.ink }]}>
            <Text style={[styles.code, { color: block.hot === block.ink ? block.ink : block.hot }]}>{`B${i + 1}`}</Text>
            <Poster path={t.poster} style={styles.thumb} />
            <Text numberOfLines={lines} style={[display(font, 17), { flex: 1, color: block.ink }]}>{t.title}</Text>
            <Text style={[styles.len, { color: block.ink }]}>{hmm(t.minutes)}</Text>
            {picked === i ? <Bubble text={[t.title, t.minutes > 0 ? `${hmm(t.minutes)} h` : null, t.date ? `watched ${t.date}` : null].filter(Boolean).join(' · ')} /> : null}
          </View>
        </SlideIn>
      ))}
    </View>
  );
}

const SEGS = 16;
/** A column of 16 segments per value; lit ones appear bottom-up in a stagger. The loudest column is at full ink. */
export function Meter({ cols, label, unit }: { cols: { label: string; value: number; note: string }[]; label: string; unit: string }) {
  const { block, font } = useMx();
  const short = useWindowDimensions().height < SHORT_H;
  const max = Math.max(1, ...cols.map((c) => c.value));
  const { refs, picked } = useHoldPick(cols.length, 'x');
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', gap: 8 }}>
      {cols.map((c, i) => {
        const lit = Math.round((c.value / max) * SEGS);
        return (
          <View key={i} ref={refs[i]} {...HIDE} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: '100%', gap: 2, opacity: c.value === max ? 1 : 0.7 }}>
              {Array.from({ length: SEGS }, (_, k) => SEGS - 1 - k).map((j) => {
                const seg = { height: short ? 6 : 9, borderRadius: 2 };
                return j < lit
                  ? <View key={j} testID="mx-seg-on"><Fade delay={j * 25} style={[seg, { backgroundColor: block.ink }]}>{null}</Fade></View>
                  : <View key={j} style={[seg, { backgroundColor: block.ink, opacity: 0.12 }]} />;
              })}
            </View>
            <Text style={[display(font, 15), { color: block.ink, marginTop: 6 }]}>{c.value}{unit}</Text>
            <Text numberOfLines={1} style={[styles.tick, { color: block.ink }]}>{c.label}</Text>
            {picked === i ? <Bubble edge={edgeOf(i, cols.length)} text={c.note} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** 24 mirrored bars (one per hour); the peak is lit. */
export function Wave({ values, label }: { values: number[]; label: string }) {
  const { block } = useMx();
  const WAVE_H = useWindowDimensions().height < SHORT_H ? 64 : 90;
  const max = Math.max(1, ...values), peak = peakIndex(values);
  const { refs, picked } = useHoldPick(values.length, 'x');
  return (
    <View accessible accessibilityLabel={label}>
      <Fade>
        <View {...HIDE} style={{ flexDirection: 'row', height: WAVE_H, gap: 2 }}>
          {values.map((v, i) => (
            <View key={i} ref={refs[i]} testID="mx-wave-bar" style={{ flex: 1, justifyContent: 'center' }}>
              <View testID={i === peak ? 'mx-wave-peak' : undefined}
                style={{ height: Math.max(3, (v / max) * WAVE_H), borderRadius: 2, backgroundColor: i === peak ? block.hot : block.ink, opacity: i === peak ? 1 : 0.55 }} />
              {picked === i ? <Bubble edge={edgeOf(i, values.length)} text={`${hourLabel(i)} · ${v} ${v === 1 ? 'play' : 'plays'}`} /> : null}
            </View>
          ))}
        </View>
        <View {...HIDE} style={styles.ticks}>
          {['12a', '6a', '12p', '6p', '12a'].map((t, i) => <Text key={i} style={[styles.tick, { color: block.ink }]}>{t}</Text>)}
        </View>
      </Fade>
    </View>
  );
}

function Reel({ side }: { side: 'left' | 'right' }) {
  const { reduce, playing, block } = useMx();
  const v = useSharedValue(0);
  const on = !!playing && !reduce;
  useEffect(() => {
    if (!on) return;
    v.value = v.value % 1; // resume from the current angle, not from zero
    v.value = withRepeat(withTiming(v.value + 1, { duration: 2400, easing: Easing.linear }), -1);
    return () => cancelAnimation(v);
  }, [on, v]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value * 360}deg` }] }));
  return <Animated.View style={[styles.reel, { [side]: 30, borderColor: block.ink }, st]} />;
}

/** The type card's tape: outline, white label with the title, two dotted reels, and the facts below. */
export function Cassette({ title, blurb, year, facts }: { title: string; blurb: string; year: number; facts: string[] }) {
  const { block, font } = useMx();
  const codes = ['A1', 'A2', 'B1'];
  return (
    <View>
      <View style={[styles.tape, { borderColor: block.ink }]}>
        <View style={styles.label}>
          <Text style={styles.labelTop}>{`GLIX · ${year} · SIDE A+B`}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={display(font, 26, { color: '#111' })}>{title}</Text>
          <Text numberOfLines={2} style={styles.blurb}>{blurb}</Text>
        </View>
        <View style={[styles.window, { borderColor: block.ink }]} />
        <Reel side="left" /><Reel side="right" />
      </View>
      <View style={{ marginTop: 10, gap: 4 }}>
        {facts.slice(0, 3).map((f, i) => <Text key={i} style={[styles.fact, { color: block.ink }]}>{`${codes[i]} · ${f}`}</Text>)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubbleBox: { position: 'absolute', bottom: '100%', width: 220, marginBottom: 4 },
  bubbleMid: { left: '50%', marginLeft: -110, alignItems: 'center' },
  bubble: { backgroundColor: '#111', borderWidth: 2, borderRadius: 10, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5, color: '#fff', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  track: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 2 },
  code: { width: 26, fontSize: 12, fontWeight: '800' },
  thumb: { width: 30, height: 44, borderRadius: 3 },
  len: { fontSize: 13, fontWeight: '700', minWidth: 40, textAlign: 'right' },
  ticks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  tick: { fontSize: 10, fontWeight: '600', opacity: 0.7 },
  tape: { height: 150, borderWidth: 3, borderRadius: 14 },
  label: { position: 'absolute', left: 14, right: 14, top: 12, height: 62, borderRadius: 6, backgroundColor: '#fff', paddingHorizontal: 10, paddingTop: 6 },
  labelTop: { fontSize: 9, fontWeight: '800', letterSpacing: 1, color: '#111' },
  blurb: { fontSize: 10, fontWeight: '600', color: '#111', marginTop: 2 },
  reel: { position: 'absolute', bottom: 12, width: 44, height: 44, borderRadius: 22, borderWidth: 5, borderStyle: 'dotted' },
  window: { position: 'absolute', bottom: 23, alignSelf: 'center', width: 70, height: 22, borderWidth: 3, borderRadius: 6 },
  fact: { fontSize: 13, fontWeight: '600' },
});
