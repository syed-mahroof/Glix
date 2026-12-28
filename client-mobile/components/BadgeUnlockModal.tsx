import { LinearGradient } from 'expo-linear-gradient';
import { Award, X, type LucideIcon } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';

import GlassBlur from './GlassBlur';
import PressableScale from './PressableScale';
import TiltBadge from './TiltBadge';
import { useAppTheme, withAlpha } from '../lib/theme';
import { usePrefersReducedMotion } from '../lib/motion';

interface BadgeUnlockModalProps {
  visible: boolean;
  badgeName: string;
  badgeDescription: string;
  icon?: LucideIcon;
  preview?: boolean;
  onClose: () => void;
}

export function BadgeUnlockModal({
  visible,
  badgeName,
  badgeDescription,
  icon: Icon = Award,
  preview,
  onClose,
}: BadgeUnlockModalProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const { width, fontScale } = useWindowDimensions();
  const reducedMotion = usePrefersReducedMotion();
  const cardWidth = Math.min(width - 64, Math.round(190 * Math.min(fontScale, 1.4)));

  // This overlay sits beside the navigation stack, so it handles Back itself.
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!visible) return null;

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeIn.duration(260)}
      exiting={reducedMotion ? undefined : FadeOut.duration(180)}
      style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: withAlpha(c.bg, theme.name === 'dark' ? 0.82 : 0.76) }]}
      accessibilityViewIsModal
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <GlassBlur intensity={60} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View
          entering={reducedMotion ? undefined : SlideInDown.springify().damping(18)}
          exiting={reducedMotion ? undefined : SlideOutDown.duration(180)}
          style={styles.panel}
        >
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.title, { color: c.accentInk }]}>{preview ? 'Badge earned' : 'Badge unlocked'}</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close achievement" onPress={onClose} style={styles.closeButton}>
              <X color={c.textPrimary} size={22} />
            </PressableScale>
          </View>
          <TiltBadge width={cardWidth} radius={24} light={c.accentFill} style={[
            styles.badge, { backgroundColor: c.bgElevated, borderColor: withAlpha(c.accentInk, 0.42) },
          ]}>
            <View style={styles.face}>
              <LinearGradient pointerEvents="none" colors={[c.accentDim, c.glassFill, c.bgElevated]} style={StyleSheet.absoluteFill} />
              <View style={[styles.medallion, { backgroundColor: c.accentDim, borderColor: withAlpha(c.accentInk, 0.4) }]}>
                <Icon color={c.accentInk} size={48} strokeWidth={1.6} />
              </View>
              <Text style={[styles.badgeName, { color: c.textPrimary }]}>{badgeName}</Text>
              <Text style={[styles.description, { color: c.textSecondary }]}>{badgeDescription}</Text>
            </View>
          </TiltBadge>
          <PressableScale accessibilityRole="button" style={[styles.button, { backgroundColor: c.accentFill }]} onPress={onClose}>
            <Text style={[styles.buttonText, { color: c.onAccent }]}>{preview ? 'Done' : 'Awesome'}</Text>
          </PressableScale>
        </Animated.View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { zIndex: 20 },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 28 },
  panel: { alignItems: 'center', width: '100%', maxWidth: 360, gap: 24 },
  heading: { width: '100%', minHeight: 44, justifyContent: 'center', paddingHorizontal: 44 },
  title: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1.2, textAlign: 'center' },
  closeButton: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { borderWidth: 1, minHeight: 250 },
  face: { flexGrow: 1, borderRadius: 23, overflow: 'hidden', padding: 16, minHeight: 248, justifyContent: 'center', alignItems: 'center', gap: 10 },
  medallion: { width: 84, height: 84, borderRadius: 42, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  badgeName: { fontSize: 21, fontWeight: '800', textAlign: 'center' },
  description: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  button: { minHeight: 48, width: '100%', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 15, fontWeight: '800' },
});
