// Finale share: a 9:16 still of the map (finale landmark, paused) with the vol label and tint.
// The frame mounts only while capturing, so no second Skia canvas lives on the finale.
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LOOK_NAMES } from '../../../lib/endCredits';
import { extractErrorMessage } from '../../../lib/errors';
import { LANDS } from '../../../lib/terrain/fields';
import { packLand } from '../../../lib/terrain/shader';
import type { YearReview } from '../../../store/watchStore';
import { SHARE_H, SHARE_W } from '../../EndCreditsShareImage';
import { TerrainCanvas } from './TerrainCanvas';
import { canvasLook } from './terrainLook';

export function ShareFrame({ r, look, vol, tint, frameRef }: { r: YearReview; look: 0 | 1 | 2; vol: number; tint: string; frameRef: React.RefObject<View | null> }) {
  const { width: W } = useWindowDimensions();
  const cam = useSharedValue(0);
  const lands = React.useMemo(() => [packLand(LANDS.finale(r, 1))], [r]);
  const ink = look === 2 ? '#2a1d12' : '#fff';
  return (
    <View ref={frameRef} collapsable={false} style={styles.frame}>
      <View style={{ width: W, transform: [{ scale: SHARE_W / W }], transformOrigin: 'top left' }}>
        <TerrainCanvas lands={lands} look={canvasLook(look)} tint={tint} camera={cam} paused />
      </View>
      <View style={styles.text}>
        <Text style={[styles.vol, { color: ink }]}>{`GLIX END CREDITS · VOL. ${vol} · ${LOOK_NAMES.terrain[look].toUpperCase()}`}</Text>
        <Text style={[styles.hours, { color: ink }]}>{Math.round(r.hours_watched || 0)}</Text>
        <Text style={[styles.sub, { color: ink }]}>{`hours, climbed in ${r.year}`}</Text>
        <View style={[styles.chip, { backgroundColor: tint }]} />
      </View>
    </View>
  );
}

export function useTerrainShare(year: number) {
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
      await new Promise((res) => { wait.current = setTimeout(res, 400); }); // let the paused canvas draw its frame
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
  frame: { position: 'absolute', left: -10000, top: 0, width: SHARE_W, height: SHARE_H, overflow: 'hidden', backgroundColor: '#060408' },
  text: { position: 'absolute', left: 24, right: 24, bottom: 56 },
  vol: { fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  hours: { fontSize: 96, fontWeight: '800', letterSpacing: -6 },
  sub: { fontSize: 16, fontWeight: '600' },
  chip: { width: 48, height: 6, borderRadius: 3, marginTop: 14 },
});
