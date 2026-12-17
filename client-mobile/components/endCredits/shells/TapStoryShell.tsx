// Story shell: tap left third = back, right = next, hold = pause, auto-advance.
// The active segment bar fills on the UI thread; hold pauses it and the timer
// at the current progress and release resumes from there.
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { cancelAnimation, Easing, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bars, CardA11y } from '../EditionChrome';
import { isFinale, type ShellProps } from './types';
import { useCardChange, useShellState, windowOf } from './useCardChange';

const TRANSITION_MS = 300; // the outgoing card stays visible under the incoming one this long

export default function TapStoryShell({ cards, renderCard, labelFor, interactive = isFinale, cardMs = 6500, onIndexChange, onHold, deck }: ShellProps) {
  const s = useShellState(cards.length, onIndexChange);
  const insets = useSafeAreaInsets();
  const [paused, setPaused] = useState(false);
  const [playing, setPlaying] = useState(true);
  const held = useRef(false);
  const progress = useSharedValue(0);
  const remaining = useRef(cardMs);
  const startedAt = useRef(0);
  const { go, index } = s;
  const last = index >= cards.length - 1;
  useCardChange(index, labelFor(cards[index]));

  // Outgoing card: visible until the transition ends, derived during render so there is no blank frame.
  const [prevIndex, setPrevIndex] = useState(index);
  const [outgoing, setOutgoing] = useState<number | null>(null);
  if (prevIndex !== index) { setPrevIndex(index); setOutgoing(prevIndex); }
  useEffect(() => {
    if (outgoing === null) return;
    const t = setTimeout(() => setOutgoing(null), TRANSITION_MS);
    return () => clearTimeout(t);
  }, [outgoing, index]);

  useEffect(() => { // new card: full time, empty bar (the last card has nothing to wait for)
    remaining.current = cardMs;
    progress.value = last && !s.screenReader ? 1 : 0;
  }, [index, cardMs, last, s.screenReader, progress]);

  const running = s.active && !s.screenReader && !paused && playing && !last;
  useEffect(() => {
    if (!running) return;
    const rem = remaining.current;
    startedAt.current = Date.now();
    progress.value = withTiming(1, { duration: rem, easing: Easing.linear });
    const t = setTimeout(() => go(1), rem);
    return () => {
      clearTimeout(t);
      remaining.current = Math.max(0, rem - (Date.now() - startedAt.current));
      cancelAnimation(progress);
      progress.value = 1 - remaining.current / cardMs;
    };
  }, [running, index, cardMs, go, progress]);

  const zone = (delta: number, label: string, flex: number) => (
    <Pressable style={{ flex }} accessibilityRole="button" accessibilityLabel={label} delayLongPress={220}
      onLongPress={(e) => { held.current = true; setPaused(true); onHold?.({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }); }}
      onPressOut={onHold ? (Platform.OS === 'web' ? endHold : undefined) : () => { if (held.current) { held.current = false; setPaused(false); } }}
      onPress={() => go(delta)} />
  );
  const endHold = () => { if (held.current) { held.current = false; setPaused(false); onHold?.(null); } };
  useEffect(() => { endHold(); }, [index]); // eslint-disable-line react-hooks/exhaustive-deps -- a card change always ends a hold
  const holdProps = onHold ? {
    onTouchMove: (e: GestureResponderEvent) => { if (held.current) onHold({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }); },
    onTouchEnd: endHold,
    onTouchCancel: endHold,
  } : null;
  const deckBtn = (label: string, glyph: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.deckBtn, pressed && { transform: [{ scale: 0.96 }] }]}>
      <Text style={styles.deckGlyph}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={styles.root}>
      <View testID="story-zones" {...holdProps} style={styles.zones} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {zone(-1, 'Previous card', 1)}{zone(1, 'Next card', 2)}
      </View>
      {windowOf(index, cards.length).map((i) => {
        const here = i === index;
        const live = here && interactive(cards[i]);
        return (
          <CardA11y key={i} focused={here} interactive={interactive(cards[i])} label={labelFor(cards[i])} onStep={go}
            style={[StyleSheet.absoluteFill, { zIndex: here ? 1 : 0, opacity: here || i === outgoing ? 1 : 0 }]}
            pointerEvents={live ? 'box-none' : 'none'}>
            {renderCard(cards[i], i, here && s.active, here && s.active && running)}
          </CardA11y>
        );
      })}
      <Bars count={cards.length} index={index} progress={s.screenReader ? undefined : progress} style={[styles.bars, { top: insets.top + 8 }]} />
      {deck && !last && !s.screenReader && (
        <View style={[styles.deck, { bottom: insets.bottom + 22 }]}>
          {deckBtn('Previous card', '⏮', () => go(-1))}
          {deckBtn(playing ? 'Pause' : 'Play', playing ? '❚❚' : '▶', () => { if (Platform.OS !== 'web') Haptics.selectionAsync()?.catch?.(() => {}); setPlaying((p) => !p); })}
          {deckBtn('Next card', '⏭', () => go(1))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  zones: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
  deck: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 10, zIndex: 2, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  deckBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  deckGlyph: { color: '#111', fontSize: 16, fontWeight: '900' },
  bars: { position: 'absolute', left: 0, right: 0, zIndex: 2 },
});
