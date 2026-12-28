import { useEffect, useState } from 'react';

/** The current time, renewed every `intervalMs` while `active`. Starts over at
 *  once when it becomes active again, so a frozen value is never shown. */
export function useNow(intervalMs: number, active: boolean = true): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
  return now;
}
