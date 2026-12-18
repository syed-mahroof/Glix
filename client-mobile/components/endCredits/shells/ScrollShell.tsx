// Scrolling shell: 'roll' credits auto-scroll; 'parallax' offsets each card
// and fades a header as you scroll.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation, interpolate, runOnJS, runOnUI, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue,
} from 'react-native-reanimated';

import { CardA11y } from '../EditionChrome';
import { HoldCtx, HoldLayer, useHoldStore } from './hold';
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

export default function ScrollShell({ cards, renderCard, labelFor, interactive = isFinale, onIndexChange, holdable, mode, header, playing = true }: ShellProps & { mode: 'roll' | 'parallax'; header?: React.ReactNode; /** false stops the roll */ playing?: boolean }) {
  const s = useShellState(cards.length, onIndexChange);
  const { height: h } = useWindowDimensions();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const y = useSharedValue(0);
  const lastIndex = useSharedValue(0);
  const busy = useSharedValue(false); // finger down on the list, or it is still coasting
  const holding = useSharedValue(false);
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
    const now = rollStep(was, Math.min(f.timeSincePreviousFrame ?? 16, 50), y.value, max, busy.value || holding.value);
    roll.value = now;
    if (now.idle >= ROLL_IDLE_MS && was.pos < max) scrollTo(ref, 0, now.pos, false);
  }, false);
  useEffect(() => { frame.setActive(rolling && playing); }, [rolling, playing, frame]);
  const wasPlaying = useRef(playing);
  useEffect(() => { // Play rolls on at once, from wherever the list is now
    if (playing && !wasPlaying.current) runOnUI(() => { 'worklet'; roll.value = { pos: y.value, idle: ROLL_IDLE_MS }; })();
    wasPlaying.current = playing;
  }, [playing, roll, y]);

  const hold = useHoldStore();
  const [held, setHeld] = useState(false);
  const mask = cards.map((k) => (holdable?.(k) ? '1' : '0')).join('');
  // Two cards can be half visible: the held one is the one under the finger.
  const cardAt = useCallback((_x: number, ty: number) => { 'worklet'; const i = Math.floor((y.value + ty) / h); return mask[i] === '1' ? i : -1; }, [mask, h, y]);
  const onHeld = (card: number) => { holding.value = card >= 0; setHeld(card >= 0); };

  const jump = (d: number) => {
    const n = Math.max(0, Math.min(cards.length - 1, s.index + d));
    roll.value = { pos: n * h, idle: 0 };
    ref.current?.scrollTo({ y: n * h, animated: !s.reduceMotion });
    setIndex(n);
  };
  const list = (
      <Animated.ScrollView ref={ref} scrollEnabled={!held} onScroll={scroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        {cards.map((kind, i) => {
          const near = windowOf(s.index, cards.length).includes(i);
          const here = i === s.index;
          return (
            <Slot key={kind} i={i} h={h} y={y} parallax={mode === 'parallax' && !s.reduceMotion}>
              {near && (
                <CardA11y focused={here} interactive={interactive(kind)} label={labelFor(kind)} onStep={jump} style={styles.fill}>
                  <HoldCtx.Provider value={hold.forCard(i)}>{renderCard(kind, i, here && s.active)}</HoldCtx.Provider>
                </CardA11y>
              )}
            </Slot>
          );
        })}
      </Animated.ScrollView>
  );
  return (
    <View style={styles.fill}>
      {holdable ? <HoldLayer store={hold} cardAt={cardAt} enabled={s.active && !s.screenReader} scrollAxis="y" onHeld={onHeld}>{list}</HoldLayer> : list}
      {header && <Animated.View style={[styles.header, fade]} pointerEvents="box-none">{header}</Animated.View>}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, header: { position: 'absolute', top: 0, left: 0, right: 0 } });
