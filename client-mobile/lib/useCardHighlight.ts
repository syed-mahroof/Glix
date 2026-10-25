import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { type AccessibilityActionEvent, type PressableProps, StyleSheet } from 'react-native';
import { highlightKey, type HighlightMedia, useHighlightStore } from '../store/highlightStore';
import { useWatchStore } from '../store/watchStore';

interface CardHighlight {
  highlighted: boolean;
  highlightProps: Pick<PressableProps,
    'onLongPress' | 'delayLongPress' | 'accessibilityState' | 'accessibilityActions' | 'onAccessibilityAction'>;
}

// Each cell subscribes to one boolean. Highlighting never rebuilds list data.
export function useCardHighlight(media: HighlightMedia, mediaId: number, enabled = false): CardHighlight {
  const accountId = useWatchStore((state) => state.profile?.id);
  const selected = useHighlightStore((state) =>
    enabled && accountId != null && !!state.highlights[highlightKey(accountId, media, mediaId)]
  );
  const toggle = useCallback(() => {
    if (!enabled || accountId == null || !useHighlightStore.persist.hasHydrated()) return;
    useHighlightStore.getState().toggle(accountId, media, mediaId);
    void Haptics.selectionAsync().catch(() => {});
  }, [accountId, enabled, media, mediaId]);
  return {
    highlighted: selected,
    highlightProps: enabled ? {
      onLongPress: toggle,
      delayLongPress: 500,
      accessibilityState: { selected },
      accessibilityActions: [{ name: 'toggleHighlight', label: selected ? 'Remove highlight' : 'Highlight' }],
      onAccessibilityAction: (event: AccessibilityActionEvent) => {
        if (event.nativeEvent.actionName === 'toggleHighlight') toggle();
      },
    } : {},
  };
}

export const highlightStyles = StyleSheet.create({
  gridSurface: { flex: 1, borderRadius: 18, paddingBottom: 6 },
  posterOutline: { ...StyleSheet.absoluteFillObject, borderWidth: 3, borderRadius: 16 },
});
