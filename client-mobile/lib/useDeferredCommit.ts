import { useCallback, useEffect, useRef } from 'react';

/** Keep an accepted tap even if its cell is recycled or unmounted during
 * visual feedback. Cleanup commits once and releases the timer immediately. */
export function useDeferredCommit(identity: number | string) {
  const pending = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
    const commit = pending.current;
    pending.current = null;
    commit?.();
  }, []);
  useEffect(() => flush, [identity, flush]);
  return useCallback((commit: () => void, delay: number, animate?: () => void) => {
    flush();
    pending.current = commit;
    timer.current = setTimeout(() => {
      flush();
      animate?.();
    }, delay);
  }, [flush]);
}
