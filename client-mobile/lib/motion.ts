// client-mobile/lib/motion.ts
// Entrance-rhythm helper (Phase 12 polish, part 1.02): a 60ms stagger with
// a ~300ms rise so cards arrive in sequence instead of all rendering at
// once. Gate application behind `usePrefersReducedMotion()` so a reduced-
// motion user gets an instant render instead of a forced animation.
//
// Phase 83 perf: reduce-motion used to be read per-component (this file's
// own hook, plus an identical copy inlined in PressableScale.tsx) — 218
// PressableScale call sites across 71 files meant 218 concurrent
// AccessibilityInfo.isReduceMotionEnabled() native calls and 218
// 'reduceMotionChanged' listener subscriptions, re-registered on every
// FlashList recycle-remount. Replaced with one module-level singleton: one
// native read, one listener, app-wide.

import * as Device from 'expo-device';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { FadeInUp, ReduceMotion } from 'react-native-reanimated';

/** Slow phones: under 3 GB of RAM (2.5 GB on iOS, where a 3 GB phone is still
 *  a fast one), or Android older than 9 (API 28). Unknown memory counts as
 *  capable. They get the still version of decorative motion, see prefersStill. */
// ponytail: RAM + OS version only; add a measured frame-time check if lite
// misses real devices in the field.
export function isLowEndDevice(
  os: string = Platform.OS,
  version: string | number = Platform.Version,
  totalMemory: number | null = Device.totalMemory,
): boolean {
  if (totalMemory != null && totalMemory < (os === 'ios' ? 2.5 : 3) * 1024 ** 3) return true;
  return os === 'android' && Number(version) < 28;
}

/** Selection indicators (segmented controls, tab bar pill): a spring that
 *  carries a little momentum and settles, instead of a fixed-time slide.
 *  Slightly under-damped, short enough to never feel slow. */
export const SNAP_SPRING = { duration: 420, dampingRatio: 0.78, reduceMotion: ReduceMotion.System } as const;

const LOW_END = isLowEndDevice();
let reduceMotionEnabled = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
  reduceMotionEnabled = enabled;
  notify();
}).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
  reduceMotionEnabled = enabled;
  notify();
});

/** Synchronous read of the OS setting alone — for short feedback to a touch
 *  (e.g. PressableScale's onPressIn/onPressOut, the watched tick) that stays
 *  on slow phones too. Decoration asks prefersStill() instead. */
export function isReduceMotionEnabled(): boolean {
  return reduceMotionEnabled;
}

/** True when decoration should be drawn finished instead of moving: Reduce
 *  Motion is on, or the phone is too slow to move it smoothly. For loops,
 *  entrances, big blurs and anything that animates layout. */
export function prefersStill(): boolean {
  return reduceMotionEnabled || LOW_END;
}

function subscribe(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => listeners.delete(onStoreChange);
}

/** prefersStill() as a hook: re-renders the caller when the OS setting
 *  changes, for components that branch their render output on it. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersStill, prefersStill);
}

/** `entering` prop for the Nth item in a staggered list. */
export function staggerEntering(index: number, stepMs = 60, durationMs = 300) {
  return FadeInUp.delay(index * stepMs).duration(durationMs);
}

/** True until a list's first batch of data has had time to ease in, then
 *  false for good — so rows animate on first load only, never on scroll,
 *  recycle or refresh. `ready` = the list has rows to show. */
export function useIntroWindow(ready: boolean, ms = 900): boolean {
  const [phase, setPhase] = useState<'wait' | 'on' | 'done'>('wait');
  useEffect(() => {
    if (phase === 'wait' && ready) setPhase('on');
    if (phase !== 'on') return;
    const t = setTimeout(() => setPhase('done'), ms);
    return () => clearTimeout(t);
  }, [phase, ready, ms]);
  return phase !== 'done';
}
