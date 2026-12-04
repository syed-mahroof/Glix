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

/** Phones that get the "lite" tier of heavy one-off motion (the cold-start
 *  hand-off): under 3 GB of RAM, or Android older than 9 (API 28). Unknown
 *  memory counts as capable. */
// ponytail: RAM + OS version only; add a measured frame-time check if lite
// misses real devices in the field.
export function isLowEndDevice(
  os: string = Platform.OS,
  version: string | number = Platform.Version,
  totalMemory: number | null = Device.totalMemory,
): boolean {
  if (totalMemory != null && totalMemory < 3 * 1024 ** 3) return true;
  return os === 'android' && Number(version) < 28;
}

/** Selection indicators (segmented controls, tab bar pill): a spring that
 *  carries a little momentum and settles, instead of a fixed-time slide.
 *  Slightly under-damped, short enough to never feel slow. */
export const SNAP_SPRING = { duration: 420, dampingRatio: 0.78, reduceMotion: ReduceMotion.System } as const;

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

/** Synchronous read of the current value — for plain JS-thread callbacks
 *  (e.g. PressableScale's onPressIn/onPressOut) that don't need a
 *  subscription, just today's answer. */
export function isReduceMotionEnabled(): boolean {
  return reduceMotionEnabled;
}

function subscribe(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => listeners.delete(onStoreChange);
}

function getSnapshot(): boolean {
  return reduceMotionEnabled;
}

/** Re-renders the caller when the OS setting changes — for the handful of
 *  real consumers (achievements.tsx, analytics.tsx, year-review.tsx) that
 *  actually branch their render output on this, unlike PressableScale which
 *  only needs isReduceMotionEnabled() inside an event handler. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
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
