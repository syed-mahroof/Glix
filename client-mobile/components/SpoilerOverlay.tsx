// client-mobile/components/SpoilerOverlay.tsx
// Hides a spoiler until it is opened. The text is not drawn at all before
// that: a faded copy could still be read, by eyes and by screen readers.
import { EyeOff } from 'lucide-react-native';
import React, { memo, ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../lib/theme';
import PressableScale from './PressableScale';

export interface SpoilerOverlayProps {
  isSpoiler: boolean;
  children: ReactNode;
  /** What it spoils, e.g. "S02 E10" or a show's name. */
  about?: string;
}

function SpoilerOverlayComponent({ isSpoiler, children, about }: SpoilerOverlayProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const [isRevealed, setIsRevealed] = useState(false);

  if (!isSpoiler || isRevealed) {
    return <View>{children}</View>;
  }

  const label = about ? `Spoiler for ${about}` : 'Spoiler';
  return (
    <PressableScale
      onPress={() => setIsRevealed(true)}
      style={[styles.bar, { backgroundColor: c.bgElevated, borderColor: c.hairline }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}. Show it`}
    >
      <EyeOff color={c.textSecondary} size={16} />
      <Text style={[styles.label, { color: c.textSecondary }]} numberOfLines={1}>{label}</Text>
      <Text style={[styles.show, { color: c.accentInk }]}>Show</Text>
    </PressableScale>
  );
}

export const SpoilerOverlay = memo(SpoilerOverlayComponent);

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    marginTop: 8,
  },
  label: {
    flex: 1,
    fontSize: 13.5,
  },
  show: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
