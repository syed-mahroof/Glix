import * as Haptics from 'expo-haptics';
import { useRef } from 'react';
import type { GestureResponderEvent, View } from 'react-native';

import type { LiftOrigin } from './CinematicLift';

export function usePosterHold(open: (origin: LiftOrigin) => void, row?: { width: number; inset: number }) {
  const ref = useRef<View>(null);
  const onLongPress = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const node = ref.current;
    if (!node?.measureInWindow) return open({ x: pageX, y: pageY, width: row?.width });
    node.measureInWindow((left, top, width, height) => {
      if (ref.current !== node) return;
      open(row
        ? { x: left + row.inset + row.width / 2, y: top + height / 2, width: row.width }
        : { x: left + width / 2, y: top + width * 0.75, width });
    });
  };
  return { ref, onLongPress, delayLongPress: 380, accessibilityHint: 'Long press for Quick Peek' };
}
