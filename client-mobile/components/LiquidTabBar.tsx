import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Easing, ReduceMotion, runOnJS, type SharedValue, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isReduceMotionEnabled, SNAP_SPRING } from '../lib/motion';
import { elevation, useAppTheme, withAlpha } from '../lib/theme';
import GlassBlur from './GlassBlur';
import { LinearGradient } from 'expo-linear-gradient';

// One short movement per icon on selection, each fitting its glyph: the TV
// hops, the film reel turns a frame, the compass swings, the person pops.
// Transform only, no loop, timer or new assets; ReduceMotion.System skips it.
const RM = { reduceMotion: ReduceMotion.System };
function TabIconMotion({ route, focused, children }: { route: string; focused: boolean; children: React.ReactNode }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!focused) { p.value = 0; return; }
    p.value = route === 'discover'
      ? withSequence(withTiming(-18, { duration: 100, ...RM }), withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic), ...RM }))
      : withSequence(withTiming(1, { duration: 0, ...RM }), withTiming(0, { duration: 420, easing: Easing.out(Easing.cubic), ...RM }));
    return () => cancelAnimation(p);
  }, [focused, route, p]);
  const motion = useAnimatedStyle(() => {
    const v = p.value;
    switch (route) {
      case 'discover': return { transform: [{ rotate: `${v}deg` }] };
      case 'index': return { transform: [{ translateY: -5 * Math.sin(v * Math.PI) }] };
      case 'movies': return { transform: [{ rotate: `${-90 * v}deg` }] };
      case 'profile': return { transform: [{ scale: 1 + 0.18 * Math.sin(v * Math.PI) }] };
      default: return {};
    }
  });
  return <Animated.View style={motion}>{children}</Animated.View>;
}

// The pill slides from press-in, and the screen swap waits until it is ~95%
// there. On Android, React committing the new screen pauses Reanimated's own
// commits (and attaching the screen blocks the UI thread), so a slide that
// overlapped the swap froze mid-way for ~130ms and then jumped to the end.
const PILL_TIMING = { duration: 240, easing: Easing.bezier(0.23, 1, 0.32, 1), reduceMotion: ReduceMotion.System };
export const NAV_AFTER_PRESS_IN_MS = 140;

/** How long to hold the navigation after release so it lands once the pill
 *  has (nearly) arrived. Zero for reduced motion and for presses that didn't
 *  start on the pill path (accessibility tap, web). */
export function navDelay(pressInAt: number, now: number, reduced: boolean): number {
  const elapsed = now - pressInAt;
  if (reduced || elapsed < 0 || elapsed >= NAV_AFTER_PRESS_IN_MS) return 0;
  return NAV_AFTER_PRESS_IN_MS - elapsed;
}

function TabButton({ index, target, position, tabWidth, focused, label, onPressIn, onPress, onLongPress, children }: {
  index: number;
  target: SharedValue<number>;
  position: SharedValue<number>;
  tabWidth: number;
  focused: boolean;
  label: string;
  onPressIn: () => void;
  onPress: () => void;
  onLongPress: () => void;
  children: React.ReactNode;
}) {
  const tap = Gesture.Tap()
    .onBegin(() => {
      // Feedback on press-in, on the UI thread, before any screen work.
      if (target.value !== index) position.value = withTiming(index * tabWidth, PILL_TIMING);
      runOnJS(onPressIn)();
    })
    .onEnd((_event, success) => {
      if (!success) return;
      target.value = index;
      runOnJS(onPress)();
    })
    .onFinalize((_event, success) => {
      // Cancelled, dragged off, or the long press won: slide back.
      if (!success && target.value !== index) position.value = withTiming(target.value * tabWidth, PILL_TIMING);
    });
  const longPress = Gesture.LongPress().onStart(() => { runOnJS(onLongPress)(); });
  const accessibility = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: label,
    accessibilityState: { selected: focused },
  };
  if (Platform.OS === 'web') {
    return <Pressable {...accessibility} onPress={onPress} onLongPress={onLongPress} style={styles.tab}>{children}</Pressable>;
  }
  return (
    <GestureDetector gesture={Gesture.Exclusive(longPress, tap)}>
      <Animated.View
        {...accessibility}
        accessible
        onAccessibilityTap={onPress}
        accessibilityActions={Platform.OS === 'android' ? [{ name: 'activate' }] : undefined}
        onAccessibilityAction={(event) => {
          if (Platform.OS === 'android' && event.nativeEvent.actionName === 'activate') onPress();
        }}
        style={styles.tab}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

function LiquidTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { theme } = useAppTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(width - 40);
  const routes = state.routes.filter((route) => {
    const options = descriptors[route.key].options as (typeof descriptors)[string]['options'] & { href?: string | null };
    return options.href !== null && StyleSheet.flatten(options.tabBarItemStyle)?.display !== 'none';
  });
  const activeIndex = Math.max(0, routes.findIndex((route) => route.key === state.routes[state.index].key));
  const tabWidth = measuredWidth / Math.max(1, routes.length);
  const target = useSharedValue(activeIndex);
  const position = useSharedValue(activeIndex * tabWidth);
  useEffect(() => {
    // Do not restart an optimistic animation when navigation confirms it.
    if (target.value !== activeIndex) {
      target.value = activeIndex;
      position.value = withSpring(activeIndex * tabWidth, SNAP_SPRING);
    }
  }, [activeIndex, target, position, tabWidth]);
  useEffect(() => { position.value = target.value * tabWidth; }, [tabWidth, position, target]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: position.value }] }));
  const pressInAt = useRef(0);
  const pendingNav = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pendingNav.current), []);

  const barBottom = Math.max(12, insets.bottom) + 8;
  const isLight = theme.name === 'light';
  return (
    <>
    {/* Content melts away under the floating bar instead of being cut off
        at its edge (scroll-edge effect). */}
    <LinearGradient
      pointerEvents="none"
      colors={[withAlpha(c.bg, 0), withAlpha(c.bg, 0.68)]}
      style={[styles.fade, { height: barBottom + 64 + 16 }]}
    />
    <View onLayout={(event) => setMeasuredWidth(event.nativeEvent.layout.width)}
      style={[styles.wrapper, { bottom: barBottom, borderColor: c.hairline }, elevation(theme, 2)]}>
      <GlassBlur intensity={60} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
      <LinearGradient
        pointerEvents="none"
        colors={[
          withAlpha(c.bgElevated, isLight ? 0.66 : 0.44),
          withAlpha(c.bgElevated, 0.56),
        ]}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[styles.edge, { backgroundColor: c.edgeLight }]} />
      <View style={styles.inner}>
        <Animated.View pointerEvents="none" style={[styles.indicatorContainer, { width: tabWidth }, indicator]}>
          <View style={[styles.indicator, { backgroundColor: c.accentFill }]} />
        </Animated.View>
        {routes.map((route, index) => {
          const options = descriptors[route.key].options;
          const focused = state.routes[state.index].key === route.key;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (event.defaultPrevented) {
              target.value = activeIndex;
              position.value = withSpring(activeIndex * tabWidth, SNAP_SPRING);
              return;
            }
            if (focused) return;
            clearTimeout(pendingNav.current);
            const wait = navDelay(pressInAt.current, Date.now(), isReduceMotionEnabled());
            const go = () => navigation.navigate(route.name, route.params);
            if (wait === 0) go();
            else pendingNav.current = setTimeout(go, wait);
          };
          return (
            <TabButton key={route.key} index={index} target={target} position={position} tabWidth={tabWidth}
              focused={focused} label={options.tabBarAccessibilityLabel ?? options.title ?? route.name}
              onPressIn={() => { pressInAt.current = Date.now(); }} onPress={onPress} onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}>
              <TabIconMotion route={route.name} focused={focused}>
                {options.tabBarIcon?.({ color: focused ? c.onAccent : c.textSecondary, focused, size: 24 })}
              </TabIconMotion>
            </TabButton>
          );
        })}
      </View>
    </View>
    </>
  );
}

export default React.memo(LiquidTabBar);

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  wrapper: { position: 'absolute', left: 20, right: 20, height: 64, borderRadius: 40, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  edge: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth },
  inner: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%', zIndex: 1 },
  indicatorContainer: { position: 'absolute', top: 0, left: 0, height: '100%', alignItems: 'center', justifyContent: 'center' },
  indicator: { width: 48, height: 48, borderRadius: 24 },
});
