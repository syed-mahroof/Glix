import type { GestureResponderEvent, View } from 'react-native';
import { prefersStill } from './motion';

export type Flight = {
  x: number; y: number; width: number; height: number; target: number;
  uri: string; backdrop?: string | null;
};

let present: ((flight: Flight) => void) | undefined;
export function listenForPoster(listener: (flight: Flight) => void) {
  present = listener;
  return () => { if (present === listener) present = undefined; };
}

export function flyPoster(event: GestureResponderEvent, path: string | null | undefined, movie: boolean,
  row?: { width: number; inset: number }, backdrop?: string | null, node?: View | null) {
  if (!present || !path || prefersStill()) return;
  const source = node ?? event?.currentTarget;
  const start = Date.now();
  source?.measureInWindow?.((left, top, w, h) => {
    if (!w || !h || Date.now() - start > 180) return;
    const width = row?.width ?? w;
    const height = Math.min(h, width * 1.5);
    present?.({ x: left + (row?.inset ?? 0), y: top + (row ? (h - height) / 2 : 0),
      width, height, target: movie ? 300 : 220,
      uri: `https://image.tmdb.org/t/p/${row ? 'w185' : 'w342'}${path}`, backdrop });
  });
}
