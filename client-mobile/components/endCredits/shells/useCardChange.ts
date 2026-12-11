// Shared shell state: index, reduce-motion / screen-reader flags, screen
// activity, and the haptic + announcement fired on each card change.
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { usePrefersReducedMotion } from '../../../lib/motion';
import { useScreenActive } from '../../../lib/useScreenActive';

export function useEndCreditsEnv(): { reduceMotion: boolean; screenReader: boolean } {
  const reduceMotion = usePrefersReducedMotion();
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);
  return { reduceMotion, screenReader };
}

/** Haptic tick (unless `haptic` is false, e.g. continuous scroll) and a
 *  screen-reader announcement whenever `index` changes after mount. */
export function useCardChange(index: number, label: string, haptic = true) {
  const first = useRef(true);
  const labelRef = useRef(label);
  labelRef.current = label;
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (haptic && Platform.OS !== 'web') Haptics.selectionAsync()?.catch?.(() => {});
    AccessibilityInfo.announceForAccessibility(labelRef.current);
  }, [index, haptic]);
}

export function useShellState(count: number, onIndexChange?: (i: number) => void) {
  const env = useEndCreditsEnv();
  const screenActive = useScreenActive();
  const [index, set] = useState(0);
  const setIndex = useCallback((i: number) => set(Math.max(0, Math.min(count - 1, i))), [count]);
  const go = useCallback((d: number) => set((i) => Math.max(0, Math.min(count - 1, i + d))), [count]);
  const changed = useRef(onIndexChange);
  changed.current = onIndexChange;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    changed.current?.(index);
  }, [index]);
  return { ...env, active: screenActive, index, setIndex, go };
}

/** Indexes whose cards stay mounted: the active one and its two neighbours. */
export const windowOf = (index: number, count: number) =>
  [index - 1, index, index + 1].filter((i) => i >= 0 && i < count);
