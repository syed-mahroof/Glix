// Finale share: a 9:16 still in the look with the vol label and tint. The frame mounts only while capturing.
// Pattern copied from Terrain's share.
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LOOK_NAMES } from '../../../lib/endCredits';
import { extractErrorMessage } from '../../../lib/errors';
import type { YearReview } from '../../../store/watchStore';
import { SHARE_H, SHARE_W } from '../../EndCreditsShareImage';
import { PALS } from './marqueeLook';
import { bebas } from './marqueeUi';

export function ShareFrame({ r, look, vol, tint, font, frameRef }: { r: YearReview; look: 0 | 1 | 2; vol: number; tint: string; font?: string; frameRef: React.RefObject<View | null> }) {
  const pal = PALS[look];
  const lead = r.top_shows[0] ?? r.most_watched_show;
  return (
    <View ref={frameRef} collapsable={false} style={[styles.frame, { backgroundColor: pal.bg[0], borderTopColor: tint }]}>
      <Text style={[styles.vol, { color: pal.bar }]}>{`GLIX END CREDITS · VOL. ${vol} · ${LOOK_NAMES.marquee[look].toUpperCase()}`}</Text>
      <View style={styles.text}>
        <Text style={[bebas(font, 28, { letterSpacing: 8, color: pal.now })]}>NOW SHOWING</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[bebas(font, 150, { lineHeight: 150, color: pal.year })]}>{String(Math.round(r.hours_watched || 0))}</Text>
        <Text style={[bebas(font, 36, { color: pal.now })]}>{`hours in ${r.year}`}</Text>
        {lead ? <Text numberOfLines={1} style={[styles.sub, { color: pal.sub }]}>{`#1 · ${lead.title}`}</Text> : null}
        <View style={[styles.chip, { backgroundColor: tint }]} />
      </View>
    </View>
  );
}

export function useMarqueeShare(year: number) {
  const ref = useRef<View>(null);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []); // unmounted mid-share: drop the pending capture
  const share = async () => {
    if (capturing) return;
    setCapturing(true);
    let uri: string | undefined;
    try {
      if (!(await Sharing.isAvailableAsync())) { setError('Sharing is not available on this device.'); return; }
      await new Promise((res) => { wait.current = setTimeout(res, 150); }); // let the frame mount and lay out
      uri = await captureRef(ref, { format: 'png', quality: 1, width: SHARE_W * 3, height: SHARE_H * 3 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `My ${year} End Credits on GLIX` });
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      if (uri) releaseCapture(uri);
      setCapturing(false);
    }
  };
  return { ref, capturing, share, error, clearError: () => setError(null) };
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', left: -10000, top: 0, width: SHARE_W, height: SHARE_H, overflow: 'hidden', borderTopWidth: 10 },
  vol: { position: 'absolute', left: 24, top: 40, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  text: { position: 'absolute', left: 24, right: 24, bottom: 56 },
  sub: { fontSize: 16, fontWeight: '600', marginTop: 10 },
  chip: { width: 48, height: 6, borderRadius: 3, marginTop: 14 },
});
