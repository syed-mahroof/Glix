// Scrolling shell: 'roll' credits auto-scroll; 'parallax' offsets each card
// and fades a header as you scroll.
import React, { useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, {
  Extrapolation, interpolate, runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue,
} from 'react-native-reanimated';

import { CardA11y } from '../EditionChrome';
import { isFinale, type ShellProps } from './types';
import { useCardChange, useShellState, windowOf } from './useCardChange';

const ROLL_PT_PER_SEC = 45;
const ROLL_IDLE_MS = 1500;
const TICK_MS = 50;

function Slot({ i, h, y, parallax, children }: { i: number; h: number; y: SharedValue<number>; parallax: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: parallax ? (y.value - i * h) * 0.2 : 0 }] }));
  return <View style={{ height: h, overflow: 'hidden' }}><Animated.View style={[styles.fill, style]}>{children}</Animated.View></View>;
}

export default function ScrollShell({ cards, renderCard, labelFor, interactive = isFinale, onIndexChange, mode, header }: ShellProps & { mode: 'roll' | 'parallax'; header?: React.ReactNode }) {
  const s = useShellState(cards.length, onIndexChange);
  const { height: h } = useWindowDimensions();
  const ref = useRef<Animated.ScrollView>(null);
  const y = useSharedValue(0);
  const lastIndex = useSharedValue(0);
  const pos = useRef(0);
  const idleSince = useRef(Date.now());
  const dragging = useRef(false);
  const { setIndex } = s;
  useCardChange(s.index, labelFor(cards[s.index]), false); // no haptics while scrolling

  const scroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
    const i = Math.round(e.contentOffset.y / h);
    if (i !== lastIndex.value) { lastIndex.value = i; runOnJS(setIndex)(i); }
  });
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => { pos.current = e.nativeEvent.contentOffset.y; idleSince.current = Date.now(); };
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, h * 0.4], [1, 0], Extrapolation.CLAMP) }));

  const rolling = mode === 'roll' && s.active && !s.screenReader && !s.reduceMotion;
  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => {
      const max = (cards.length - 1) * h;
      if (dragging.current || Date.now() - idleSince.current < ROLL_IDLE_MS || pos.current >= max) return;
      pos.current = Math.min(max, pos.current + (ROLL_PT_PER_SEC * TICK_MS) / 1000);
      ref.current?.scrollTo({ y: pos.current, animated: false });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [rolling, cards.length, h]);

  const jump = (d: number) => {
    const n = Math.max(0, Math.min(cards.length - 1, s.index + d));
    pos.current = n * h;
    ref.current?.scrollTo({ y: n * h, animated: !s.reduceMotion });
    setIndex(n);
  };
  return (
    <View style={styles.fill}>
      <Animated.ScrollView ref={ref} onScroll={scroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => { dragging.current = true; }}
        onScrollEndDrag={(e) => { dragging.current = false; settle(e); }}
        onMomentumScrollBegin={() => { idleSince.current = Date.now(); }}
        onMomentumScrollEnd={settle}>
        {cards.map((kind, i) => {
          const near = windowOf(s.index, cards.length).includes(i);
          const here = i === s.index;
          return (
            <Slot key={kind} i={i} h={h} y={y} parallax={mode === 'parallax' && !s.reduceMotion}>
              {near && (
                <CardA11y focused={here} interactive={interactive(kind)} label={labelFor(kind)} onStep={jump} style={styles.fill}>
                  {renderCard(kind, i, here && s.active)}
                </CardA11y>
              )}
            </Slot>
          );
        })}
      </Animated.ScrollView>
      {header && <Animated.View style={[styles.header, fade]} pointerEvents="box-none">{header}</Animated.View>}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, header: { position: 'absolute', top: 0, left: 0, right: 0 } });
