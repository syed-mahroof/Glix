// Finale share: a 9:16 still in the edition's look with the vol label and tint (the end-frame glow).
// The frame mounts only while capturing. Pattern copied from Mixtape's share.
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LOOK_NAMES } from '../../../lib/endCredits';
import { extractErrorMessage } from '../../../lib/errors';
import type { YearReview } from '../../../store/watchStore';
import { SHARE_H, SHARE_W } from '../../EndCreditsShareImage';
import { PALS, serif, type Look } from './rollUi';

export function ShareFrame({ r, look, vol, tint, font, italic, frameRef }: { r: YearReview; look: Look; vol: number; tint: string; font?: string; italic?: string; frameRef: React.RefObject<View | null> }) {
  const pal = PALS[look];
  const lead = r.top_shows[0] ?? r.most_watched_show;
  const h = Math.round(r.hours_watched || 0);
  return (
    <View ref={frameRef} collapsable={false} style={[styles.frame, { backgroundColor: pal.bg }]}>
      <View style={[styles.glow, { backgroundColor: tint }]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
      <Text style={[styles.vol, { color: pal.ink }]}>{`GLIX END CREDITS · VOL. ${vol} · ${LOOK_NAMES.rollcredits[look].toUpperCase()}`}</Text>
      <View style={styles.text}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={serif({ font, italic }, 72, true, { color: pal.lead, textAlign: 'center' })}>The End</Text>
        <Text style={[styles.of, { color: pal.ink }]}>{`OF ${r.year}`}</Text>
        <Text numberOfLines={1} style={[styles.sub, { color: pal.ink }]}>{`${h} HOURS${lead ? ` · ${lead.title.toUpperCase()}` : ''}`}</Text>
      </View>
    </View>
  );
}

export function useRollShare(year: number) {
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
  frame: { position: 'absolute', left: -10000, top: 0, width: SHARE_W, height: SHARE_H, overflow: 'hidden' },
  glow: { position: 'absolute', alignSelf: 'center', top: SHARE_H * 0.2, width: SHARE_W * 1.3, height: SHARE_H * 0.45, borderRadius: SHARE_W, opacity: 0.5 },
  vol: { position: 'absolute', left: 24, top: 40, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  text: { position: 'absolute', left: 24, right: 24, bottom: 120 },
  of: { textAlign: 'center', fontSize: 12, fontWeight: '600', letterSpacing: 5, marginTop: 6 },
  sub: { textAlign: 'center', fontSize: 12, fontWeight: '600', letterSpacing: 2, marginTop: 18 },
});
