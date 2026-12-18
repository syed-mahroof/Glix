// Paging shell (HeroCarousel-style native paging) with pill dots.
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { useAnimatedScrollHandler, type SharedValue } from 'react-native-reanimated';

import { CardA11y, PageDots, X_DOTS_BOTTOM, Y_DOTS_RIGHT } from '../EditionChrome';
import { HoldCtx, HoldLayer, useHoldStore } from './hold';
import { isFinale, type ShellProps } from './types';
import { useCardChange, useShellState, windowOf } from './useCardChange';

/** Card step as a fraction of the width when `peek` is on (the next card shows at the edge). */
export const PEEK_STEP = 0.88;

const X_GUTTER = X_DOTS_BOTTOM + 16; // dots sit below the card
const Y_GUTTER = Y_DOTS_RIGHT + 16 + 8; // dots sit right of the card

export default function PagerShell({ cards, renderCard, labelFor, interactive = isFinale, onIndexChange, holdable, axis, peek, scrollOffset }: ShellProps & { axis: 'x' | 'y'; peek?: boolean; scrollOffset?: SharedValue<number> }) {
  const s = useShellState(cards.length, onIndexChange);
  const { width, height } = useWindowDimensions();
  const x = axis === 'x';
  const w = x ? width : width - Y_GUTTER;
  const h = x ? height - X_GUTTER : height;
  const step = (x ? w : h) * (peek ? PEEK_STEP : 1);
  const ref = useRef<ScrollView>(null);
  // Optional: feeds the scroll offset (x or y, per axis) to the edition on the UI thread, for neighbour tilt/scale. Absent = plain ScrollView as before.
  const onScroll = useAnimatedScrollHandler((e) => { if (scrollOffset) scrollOffset.value = x ? e.contentOffset.x : e.contentOffset.y; });
  const Scroller: typeof ScrollView = scrollOffset ? (Animated.ScrollView as unknown as typeof ScrollView) : ScrollView;
  useCardChange(s.index, labelFor(cards[s.index]));

  const jump = (i: number) => {
    const n = Math.max(0, Math.min(cards.length - 1, i));
    ref.current?.scrollTo({ [x ? 'x' : 'y']: n * step, animated: !s.reduceMotion });
    s.setIndex(n);
  };
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const o = e.nativeEvent.contentOffset;
    s.setIndex(Math.round((x ? o.x : o.y) / step));
  };
  const hold = useHoldStore();
  const [held, setHeld] = useState(false);
  const { index } = s, canHold = !!holdable?.(cards[index]);
  const cardAt = useCallback(() => { 'worklet'; return canHold ? index : -1; }, [canHold, index]);
  const onHeld = (card: number) => {
    setHeld(card >= 0);
    if (card < 0) ref.current?.scrollTo({ [x ? 'x' : 'y']: index * step, animated: !s.reduceMotion }); // a hold can catch a page between two cards
  };
  const pages = (
      /* Native paging keeps a horizontal swipe from fighting vertical scrolls inside cards. */
      <Scroller ref={ref} testID="pager" horizontal={x} pagingEnabled={!peek} snapToInterval={peek ? step : undefined} decelerationRate="fast"
        showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} scrollEventThrottle={16} onScroll={scrollOffset ? (onScroll as any) : undefined}
        style={{ width: w, height: h }} scrollEnabled={!held}
        disableIntervalMomentum onScrollBeginDrag={settle} /* a second swipe can interrupt the first before it settles: mount its neighbours now, or the next card is blank */
        onMomentumScrollEnd={settle}>
        {cards.map((kind, i) => {
          const near = windowOf(s.index, cards.length).includes(i);
          const here = i === s.index;
          const size = i < cards.length - 1 ? step : x ? w : h; // with `peek` nothing follows the last page: a full one, or the scroll ends before it is in place
          return (
            <View key={kind} style={{ width: x ? size : w, height: x ? h : size }}>
              {near && (
                <CardA11y focused={here} interactive={interactive(kind)} label={labelFor(kind)} onStep={(d) => jump(s.index + d)} style={styles.root}>
                  <HoldCtx.Provider value={hold.forCard(i)}>{renderCard(kind, i, here && s.active)}</HoldCtx.Provider>
                </CardA11y>
              )}
            </View>
          );
        })}
      </Scroller>
  );
  return (
    <View style={styles.root}>
      {holdable ? <HoldLayer store={hold} cardAt={cardAt} enabled={s.active && !s.screenReader} scrollAxis={axis} onHeld={onHeld}>{pages}</HoldLayer> : pages}
      <PageDots count={cards.length} index={s.index} axis={axis} onSelect={jump} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
