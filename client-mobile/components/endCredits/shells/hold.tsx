// Hold to look closer, shared by every edition: the gesture layer, the held point (kept outside React
// state, so a finger move re-renders only the chart that owns the items) and the picking hook.
import { Image } from 'expo-image';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';

export type Pt = { x: number; y: number };
export type Axis = 'x' | 'y' | 'xy';
type Rect = { x: number; y: number; w: number; h: number };

/** The held point, or null. Points are relative to `origin`, or to the window without one. */
export interface HoldSource { get(): Pt | null; subscribe(fn: () => void): () => void; origin?: React.RefObject<View | null> }
export type HoldStore = HoldSource & { set(p: Pt | null, card?: number): void; forCard(i: number): HoldSource };

export const NO_HOLD: HoldSource = { get: () => null, subscribe: () => () => {} };
/** The card's own source: it only fires while that card is the held one. Provided by the shells. */
export const HoldCtx = createContext<HoldSource>(NO_HOLD);

export function useHoldStore(): HoldStore {
  return useMemo(() => {
    let p: Pt | null = null, card = 0;
    const subs = new Set<() => void>(), perCard: HoldSource[] = [], origin = React.createRef<View>();
    const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
    return {
      origin, subscribe,
      get: () => p,
      set: (n, c = 0) => { p = n; card = c; subs.forEach((f) => f()); },
      forCard: (i) => (perCard[i] ??= { origin, subscribe, get: () => (card === i ? p : null) }),
    };
  }, []);
}

/** Index of the rect whose centre is closest to `p` along `axis` (`xy`: straight distance); -1 for none. */
export function nearest(rects: Rect[], p: Pt, axis: Axis): number {
  let best = -1, d = Infinity;
  rects.forEach((r, i) => {
    const dx = axis === 'y' ? 0 : r.x + r.w / 2 - p.x, dy = axis === 'x' ? 0 : r.y + r.h / 2 - p.y;
    const e = dx * dx + dy * dy;
    if (e < d) { d = e; best = i; }
  });
  return best;
}

const measure = (v: View | null | undefined) => new Promise<Rect | null>((res) => {
  if (v) v.measureInWindow((x, y, w, h) => res({ x, y, w, h })); else res(null);
});

/** Refs to put on `count` items; `picked` is the item under the held finger (-1 when not holding). */
export function useHoldPick(count: number, axis: Axis, source?: HoldSource) {
  const ctx = useContext(HoldCtx);
  const hold = source ?? ctx;
  const refs = useMemo(() => Array.from({ length: count }, () => React.createRef<View>()), [count]);
  const [picked, setPicked] = useState(-1);
  useEffect(() => {
    setPicked(-1);
    let rects: Rect[] = [], pending = false, gen = 0;
    const sync = () => {
      const p = hold.get();
      if (!p) { gen++; pending = false; rects = []; setPicked(-1); return; }
      if (rects.length) { setPicked(nearest(rects, p, axis)); return; }
      if (pending) return;
      pending = true;
      const g = gen;
      Promise.all([measure(hold.origin?.current), ...refs.map((r) => measure(r.current))]).then(([o, ...rs]) => {
        if (g !== gen) return;
        pending = false;
        rects = rs.map((r) => (r ? { ...r, x: r.x - (o?.x ?? 0), y: r.y - (o?.y ?? 0) } : { x: -1e6, y: -1e6, w: 0, h: 0 }));
        const q = hold.get();
        if (q) setPicked(nearest(rects, q, axis));
      });
    };
    const off = hold.subscribe(sync);
    return () => { off(); gen++; };
  }, [hold, refs, axis]);
  return { refs, picked };
}

/** Wraps a scroller. Holding still for 220 ms takes the touch away from it; moving sooner leaves it a swipe.
 *  `cardAt` is a worklet: the card under the point, or -1 to leave the touch alone (so buttons keep their long press).
 *  `onHeld` gets that card when a hold starts and -1 when it ends. */
export function HoldLayer({ store, cardAt, enabled, scrollAxis, onHeld, children }: {
  store: HoldStore; cardAt(x: number, y: number): number; enabled: boolean; scrollAxis: 'x' | 'y'; onHeld(card: number): void; children: React.ReactNode;
}) {
  const held = useRef(onHeld);
  held.current = onHeld;
  // Memoised: a new gesture object in the middle of a hold would reconfigure the native recogniser.
  const gesture = useMemo(() => {
    let card = -1;
    const start = (x: number, y: number, i: number) => { if (i < 0) return; card = i; store.set({ x, y }, i); held.current(i); };
    const move = (x: number, y: number) => { if (card >= 0) store.set({ x, y }, card); };
    const end = () => { if (card < 0) return; card = -1; store.set(null); held.current(-1); };
    return Gesture.Pan().withTestId('hold').enabled(enabled).maxPointers(1).activateAfterLongPress(220)
      .onTouchesDown((e, manager) => { const t = e.allTouches[0]; if (e.numberOfTouches === 1 && cardAt(t.x, t.y) < 0) manager.fail(); })
      .onStart((e) => { runOnJS(start)(e.x, e.y, cardAt(e.x, e.y)); })
      .onUpdate((e) => { runOnJS(move)(e.x, e.y); })
      .onFinalize(() => { runOnJS(end)(); });
  }, [store, cardAt, enabled]);
  return (
    <GestureDetector gesture={gesture} touchAction={scrollAxis === 'x' ? 'pan-x' : 'pan-y'}>
      <View ref={store.origin} collapsable={false} style={{ flex: 1 }}>{children}</View>
    </GestureDetector>
  );
}

const uriOf = (path: string) => `https://image.tmdb.org/t/p/w185${path}`;

/** Loads a card's held posters once it is on screen, so a hold does not wait for them. */
export function usePosters(active: boolean, paths: (string | null | undefined)[]) {
  const key = paths.filter(Boolean).join('|');
  useEffect(() => { if (active && key) Image.prefetch(key.split('|').map(uriOf), 'memory-disk')?.catch?.(() => {}); }, [active, key]);
}

export function HoldPoster({ path, w, style }: { path: string | null | undefined; w: number; style?: object }) {
  return path ? <Image testID="hold-poster" source={{ uri: uriOf(path) }} contentFit="cover" cachePolicy="memory-disk" style={[{ width: w, height: w * 1.5, backgroundColor: 'rgba(127,127,127,0.25)' }, style]} /> : null;
}
