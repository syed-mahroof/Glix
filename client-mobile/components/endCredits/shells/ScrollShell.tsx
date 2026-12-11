// Scrolling shell: 'roll' credits auto-scroll; 'parallax' offsets each card
// and fades a header as you scroll.
import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation, interpolate, runOnJS, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue,
} from 'react-native-reanimated';

import { CardA11y } from '../EditionChrome';
import { isFinale, type ShellProps } from './types';
import { useCardChange, useShellState, windowOf } from './useCardChange';

const ROLL_PT_PER_SEC = 45;
const ROLL_IDLE_MS = 1500;

export interface Roll { pos: number; idle: number }
/** One display frame of the credit roll. While a finger or its momentum moves the list (`busy`) the roll
 *  follows it; it starts again ROLL_IDLE_MS after everything stops, from wherever the list is. */
export function rollStep(s: Roll, dt: number, y: number, max: number, busy: boolean): Roll {
  'worklet';
  const moved = s.idle >= ROLL_IDLE_MS && Math.abs(y - s.pos) > 24; // not by the roll: it is never more than a few points ahead of `y`
  const idle = busy || moved ? 0 : s.idle + dt;
  if (idle < ROLL_IDLE_MS || s.pos >= max) return { pos: y, idle };
  return { pos: Math.min(max, s.pos + (ROLL_PT_PER_SEC * dt) / 1000), idle };
}

function Slot({ i, h, y, parallax, children }: { i: number; h: number; y: SharedValue<number>; parallax: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: parallax ? (y.value - i * h) * 0.2 : 0 }] }));
  return <View style={{ height: h, overflow: 'hidden' }}><Animated.View style={[styles.fill, style]}>{children}</Animated.View></View>;
}

export default function ScrollShell({ cards, renderCard, labelFor, interactive = isFinale, onIndexChange, mode, header }: ShellProps & { mode: 'roll' | 'parallax'; header?: React.ReactNode }) {
  const s = useShellState(cards.length, onIndexChange);
  const { height: h } = useWindowDimensions();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0);
  const lastIndex = useSharedValue(0);
  const busy = useSharedValue(false); // finger down on the list, or it is still coasting
  const roll = useSharedValue<Roll>({ pos: 0, idle: 0 });
  const { setIndex } = s;
  useCardChange(s.index, labelFor(cards[s.index]), false); // no haptics while scrolling

  const scroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      y.value = e.contentOffset.y;
      const i = Math.round(e.contentOffset.y / h);
      if (i !== lastIndex.value) { lastIndex.value = i; runOnJS(setIndex)(i); }
    },
    onBeginDrag: () => { busy.value = true; },
    onEndDrag: () => { busy.value = false; },
    onMomentumBegin: () => { busy.value = true; },
    onMomentumEnd: () => { busy.value = false; },
  });
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [0, h * 0.4], [1, 0], Extrapolation.CLAMP) }));

  const rolling = mode === 'roll' && s.active && !s.screenReader && !s.reduceMotion;
  // Rolls on the UI thread, once per display frame, so busy JS cannot make it stutter.
  const frame = useFrameCallback((f) => {
    const max = (cards.length - 1) * h, was = roll.value;
    const now = rollStep(was, Math.min(f.timeSincePreviousFrame ?? 16, 50), y.value, max, busy.value);
    roll.value = now;
    if (now.idle >= ROLL_IDLE_MS && was.pos < max) scrollTo(ref, 0, now.pos, false);
  }, false);
  useEffect(() => { frame.setActive(rolling); }, [rolling, frame]);

  const jump = (d: number) => {
    const n = Math.max(0, Math.min(cards.length - 1, s.index + d));
    roll.value = { pos: n * h, idle: 0 };
    ref.current?.scrollTo({ y: n * h, animated: !s.reduceMotion });
    setIndex(n);
  };
  return (
    <View style={styles.fill}>
      <Animated.ScrollView ref={ref} onScroll={scroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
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
