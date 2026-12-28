import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { X } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PressableScale from './PressableScale';
import { isLowEndDevice, usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme, withAlpha } from '../lib/theme';

const ART_LEAD = 140;
const ease = Easing.out(Easing.cubic);

export interface LiftOrigin {
  x: number;
  y: number;
  width?: number;
}

interface Props {
  origin: LiftOrigin;
  title: string;
  posterPath: string | null;
  backdropPath?: string | null;
  onClose: () => void;
  children: (open: (action: () => void) => void) => React.ReactNode;
}

export default function CinematicLift({ origin, title, posterPath, backdropPath, onClose, children }: Props) {
  const { x, y, width: posterWidth = 130 } = origin;
  const { theme: { colors: c } } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = Math.min(380, width * 0.835);
  const maxHeight = height - insets.top - insets.bottom - 24;
  const artHeight = Math.min(cardWidth * 0.61, maxHeight * 0.45);
  const still = usePrefersReducedMotion();
  const closing = useRef(false);
  const lift = useSharedValue(still ? 1 : 0);
  const shade = useSharedValue(still ? 1 : 0);
  const reveal = useSharedValue(still ? 1 : 0);
  const bodyHeight = useSharedValue(0);

  useEffect(() => {
    if (closing.current) return;
    lift.value = still ? 1 : withSpring(1, { mass: 1, stiffness: 394, damping: 26 });
    shade.value = still ? 1 : withTiming(1, { duration: 245, easing: ease });
    reveal.value = still ? 1 : withDelay(ART_LEAD, withTiming(1, { duration: 265, easing: ease }));
  }, [still, lift, shade, reveal]);

  const dismiss = () => {
    if (closing.current) return;
    closing.current = true;
    if (still) return onClose();
    reveal.value = withTiming(0, { duration: 180 });
    shade.value = withTiming(0, { duration: 245 });
    lift.value = withTiming(0, { duration: 245, easing: Easing.in(Easing.quad) }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  };

  const backdrop = useAnimatedStyle(() => ({ opacity: shade.value }));
  const motion = useAnimatedStyle(() => {
    const remaining = 1 - lift.value;
    const scale = 1 - remaining * (1 - posterWidth * 0.955 / cardWidth);
    return {
      opacity: Math.min(1, shade.value * 2.5),
      transform: [
        { translateX: (x - width / 2) * remaining },
        { translateY: (y - height / 2 + bodyHeight.value * scale / 2) * remaining },
        { scale },
      ],
    };
  });
  // Slide the clipping edge, keeping the artwork fixed without resizing the scroll view.
  const mask = useAnimatedStyle(() => ({ transform: [{ translateY: -bodyHeight.value * (1 - reveal.value) }] }));
  const content = useAnimatedStyle(() => ({ transform: [{ translateY: bodyHeight.value * (1 - reveal.value) }] }));
  const body = useAnimatedStyle(() => ({ opacity: reveal.value }));
  const path = backdropPath || posterPath;
  const open = (action: () => void) => {
    if (closing.current) return;
    closing.current = true;
    onClose();
    action();
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={dismiss}>
      <View style={styles.center} accessibilityViewIsModal>
        <Animated.View style={[StyleSheet.absoluteFill, backdrop]}>
          <BlurView intensity={36} tint="dark" experimentalBlurMethod={isLowEndDevice() ? undefined : 'dimezisBlurView'} style={StyleSheet.absoluteFill} />
          <Pressable accessibilityLabel="Dismiss quick peek" onPress={dismiss} style={styles.scrim} />
        </Animated.View>
        <Animated.View style={[{ width: cardWidth, maxHeight }, motion]}>
          <Animated.View style={[styles.card, { maxHeight, backgroundColor: c.bgElevated, borderColor: c.edgeLight }, mask]}
            onLayout={e => { bodyHeight.value = Math.max(0, e.nativeEvent.layout.height - artHeight); }}>
            <Animated.View style={[{ maxHeight }, content]}>
              <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
                <View style={{ height: artHeight }}>
                  {!!path && <Image source={`https://image.tmdb.org/t/p/${backdropPath ? 'w780' : 'w342'}${path}`}
                    style={StyleSheet.absoluteFill} contentFit="cover" />}
                  <LinearGradient colors={[withAlpha(c.bgElevated, 0), c.bgElevated]} style={styles.fade} />
                </View>
                <Animated.View style={[styles.body, body]}>
                  <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]}>{title}</Text>
                  {children(open)}
                </Animated.View>
              </ScrollView>
              <PressableScale accessibilityLabel="Close quick peek" onPress={dismiss} style={styles.close}>
                <X color="#FFFFFF" size={19} />
              </PressableScale>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.56)' },
  card: { borderRadius: 22, overflow: 'hidden', borderWidth: 1 },
  fade: { ...StyleSheet.absoluteFillObject, top: '55%' },
  close: { position: 'absolute', top: 8, right: 8, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingBottom: 18, gap: 10 },
  title: { fontSize: 23, lineHeight: 27, fontWeight: '800', letterSpacing: -0.5 },
});
