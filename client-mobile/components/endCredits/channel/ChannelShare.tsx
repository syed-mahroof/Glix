// Finale share: a 9:16 still in the look with the vol label and tint. The frame mounts only while capturing.
// Pattern copied from Marquee/Terrain.
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LOOK_NAMES } from '../../../lib/endCredits';
import { extractErrorMessage } from '../../../lib/errors';
import type { YearReview } from '../../../store/watchStore';
import { SHARE_H, SHARE_W } from '../../EndCreditsShareImage';
import { PALS } from './channelLook';
import { vt } from './channelUi';

export function ShareFrame({ r, look, vol, tint, font, frameRef }: { r: YearReview; look: 0 | 1 | 2; vol: number; tint: string; font?: string; frameRef: React.RefObject<View | null> }) {
  const pal = PALS[look];
  const lead = r.top_shows[0] ?? r.most_watched_show;
  return (
    <View ref={frameRef} collapsable={false} style={[styles.frame, { backgroundColor: pal.bg, borderTopColor: tint }]}>
      <Text style={vt(font, 20, { color: pal.bar, position: 'absolute', left: 24, top: 40, letterSpacing: 2 })}>{`GLIX END CREDITS · VOL. ${vol} · ${LOOK_NAMES.channel[look].toUpperCase()}`}</Text>
      <View style={styles.text}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={vt(font, 170, { lineHeight: 150, color: pal.hero })}>{String(Math.round(r.hours_watched || 0))}</Text>
        <Text numberOfLines={1} style={vt(font, 40, { letterSpacing: 4, color: pal.label })}>{`HOURS ON AIR · ${r.year}`}</Text>
        {lead ? <Text numberOfLines={1} style={vt(font, 28, { color: pal.meta, marginTop: 10 })}>{`#1 ${lead.title}`}</Text> : null}
        <View style={[styles.chip, { backgroundColor: tint }]} />
      </View>
    </View>
  );
}

export function useChannelShare(year: number) {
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
  text: { position: 'absolute', left: 24, right: 24, bottom: 56 },
  chip: { width: 48, height: 6, marginTop: 14 },
});
