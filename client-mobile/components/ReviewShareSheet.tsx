// client-mobile/components/ReviewShareSheet.tsx
// "Share review": a live, scaled preview of ReviewShareImage, a style switch
// (Poster / Card / Ticket), an "include my review text" toggle, then the
// phone's share sheet with the image captured at 1080×1920 — the exact view
// on screen is what gets shared (same approach as End Credits).

import * as Sharing from 'expo-sharing';
import React, { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PressableScale from './PressableScale';
import ReviewShareImage, { SHARE_H, SHARE_W, type ReviewShareData, type ReviewShareStyle } from './ReviewShareImage';
import { SegmentedControl } from './SegmentedControl';
import { postersReady } from './SharePoster';
import { extractErrorMessage } from '../lib/errors';
import { usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';

const STYLES: { value: ReviewShareStyle; label: string }[] = [
  { value: 'poster', label: 'Poster' },
  { value: 'card', label: 'Card' },
  { value: 'ticket', label: 'Ticket' },
];
const PANEL_H = 236;

export default function ReviewShareSheet({ visible, data, onClose }: { visible: boolean; data: ReviewShareData; onClose: () => void }) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const reduceMotion = usePrefersReducedMotion();
  const { width, height } = useWindowDimensions();
  const ref = useRef<View>(null);
  const [variant, setVariant] = useState<ReviewShareStyle>('poster');
  const [withNote, setWithNote] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasNote = !!data.note.trim();
  const scale = Math.min((width - 64) / SHARE_W, (height - insets.top - insets.bottom - PANEL_H - 40) / SHARE_H);

  const share = async () => {
    if (busy || !ref.current) return;
    setBusy(true);
    setError(null);
    let uri: string | undefined;
    try {
      if (!await Sharing.isAvailableAsync()) { setError('Sharing is not available on this device.'); return; }
      await postersReady();
      if (!ref.current) return; // closed while waiting
      uri = await captureRef(ref, { format: 'png', quality: 1, width: SHARE_W * 3, height: SHARE_H * 3 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `My review of ${data.title} on GLIX` });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      if (uri) releaseCapture(uri);
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { paddingTop: insets.top + 16 }]} onPress={onClose} accessibilityLabel="Close">
        {/* Its own Pressable so a tap on the image doesn't reach the backdrop. */}
        <Pressable onPress={() => {}} style={{ width: SHARE_W * scale, height: SHARE_H * scale, borderRadius: 16 * scale, overflow: 'hidden' }}
          accessibilityLabel={`Preview of your ${variant} share image`}>
          <View style={{ width: SHARE_W, height: SHARE_H, transform: [{ scale }], transformOrigin: 'top left' }}>
            <ReviewShareImage ref={ref} data={data} variant={variant} withNote={withNote && hasNote} />
          </View>
        </Pressable>
      </Pressable>
      <View style={[styles.sheet, { backgroundColor: c.bgElevated, borderColor: c.hairline, paddingBottom: 16 + insets.bottom }]}>
        <View style={[styles.handle, { backgroundColor: c.hairline }]} />
        <SegmentedControl segments={STYLES} selectedValue={variant} onValueChange={setVariant} />
        {hasNote && (
          <View style={styles.row}>
            <Text style={[styles.rowText, { color: c.textPrimary }]}>Include my review text</Text>
            <Switch value={withNote} onValueChange={setWithNote} accessibilityLabel="Include my review text"
              trackColor={{ true: c.accentFill, false: c.hairline }} thumbColor={withNote ? c.onAccent : undefined} />
          </View>
        )}
        <Text style={[styles.hint, { color: c.textTertiary }]}>Opens your phone's share sheet: Instagram, WhatsApp, Snapchat and more.</Text>
        {error && <Text style={[styles.hint, { color: c.negative }]}>{error}</Text>}
        <PressableScale onPress={share} disabled={busy} accessibilityRole="button" accessibilityLabel="Share to story"
          style={[styles.go, { backgroundColor: c.accentFill, opacity: busy ? 0.6 : 1 }]}>
          <Text style={[styles.goText, { color: c.onAccent }]}>{busy ? 'Preparing…' : 'Share to story'}</Text>
        </PressableScale>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, gap: 12 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 10, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  rowText: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 12, lineHeight: 16 },
  go: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  goText: { fontSize: 15, fontWeight: '900' },
});
