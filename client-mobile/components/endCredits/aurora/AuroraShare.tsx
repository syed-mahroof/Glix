// Finale share: a 9:16 still in the edition's look with the vol label and tint (the tinted light).
// The frame mounts only while capturing. Pattern copied from Roll Credits' share.
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LOOK_NAMES, watcherType } from '../../../lib/endCredits';
import { extractErrorMessage } from '../../../lib/errors';
import type { YearReview } from '../../../store/watchStore';
import { SHARE_H, SHARE_W } from '../../EndCreditsShareImage';
import { Light, PALS, type Look } from './auroraUi';

export function ShareFrame({ r, look, vol, tint, frameRef }: { r: YearReview; look: Look; vol: number; tint: string; frameRef: React.RefObject<View | null> }) {
  const pal = PALS[look];
  const h = Math.round(r.hours_watched || 0);
  return (
    <View ref={frameRef} collapsable={false} style={[styles.frame, { backgroundColor: pal.bg }]}>
      <Light color={tint} size={420} style={{ left: -120, top: -80 }} />
      <Light color={pal.lights[0]} size={380} style={{ right: -140, top: 220 }} />
      <Light color={pal.lights[1]} size={380} style={{ left: -100, bottom: -80 }} />
      <Text style={[styles.vol, { color: pal.ink }]}>{`GLIX END CREDITS · VOL. ${vol} · ${LOOK_NAMES.aurora[look].toUpperCase()}`}</Text>
      <View style={[styles.card, { backgroundColor: pal.glass, borderColor: pal.edge }]}>
        <Text numberOfLines={1} style={[styles.year, { color: pal.ink }]}>{String(r.year)}</Text>
        <Text numberOfLines={1} style={[styles.line, { color: pal.ink }]}>{`${h.toLocaleString('en-US')} hours of stories`}</Text>
        <Text numberOfLines={1} style={[styles.ty, { color: pal.accentText }]}>{watcherType(r).title}</Text>
      </View>
    </View>
  );
}

export function useAuroraShare(year: number) {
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
  vol: { position: 'absolute', left: 24, top: 40, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  card: { position: 'absolute', left: 22, right: 22, bottom: 120, borderRadius: 28, borderWidth: 1, padding: 22 },
  year: { fontSize: 64, fontWeight: '200', letterSpacing: -3 },
  line: { fontSize: 16, fontWeight: '600', marginTop: 10 },
  ty: { fontSize: 18, fontWeight: '600', marginTop: 14 },
});
