// Paging shell (HeroCarousel-style native paging) with pill dots.
import React, { useRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { CardA11y, PageDots, X_DOTS_BOTTOM, Y_DOTS_RIGHT } from '../EditionChrome';
import { isFinale, type ShellProps } from './types';
import { useCardChange, useShellState, windowOf } from './useCardChange';

const X_GUTTER = X_DOTS_BOTTOM + 16; // dots sit below the card
const Y_GUTTER = Y_DOTS_RIGHT + 16 + 8; // dots sit right of the card

export default function PagerShell({ cards, renderCard, labelFor, interactive = isFinale, onIndexChange, axis, peek }: ShellProps & { axis: 'x' | 'y'; peek?: boolean }) {
  const s = useShellState(cards.length, onIndexChange);
  const { width, height } = useWindowDimensions();
  const x = axis === 'x';
  const w = x ? width : width - Y_GUTTER;
  const h = x ? height - X_GUTTER : height;
  const step = (x ? w : h) * (peek ? 0.88 : 1);
  const ref = useRef<ScrollView>(null);
  useCardChange(s.index, labelFor(cards[s.index]));

  const jump = (i: number) => {
    const n = Math.max(0, Math.min(cards.length - 1, i));
    ref.current?.scrollTo({ [x ? 'x' : 'y']: n * step, animated: !s.reduceMotion });
    s.setIndex(n);
  };
  return (
    <View style={styles.root}>
      {/* Native paging keeps a horizontal swipe from fighting vertical scrolls inside cards. */}
      <ScrollView ref={ref} horizontal={x} pagingEnabled={!peek} snapToInterval={peek ? step : undefined} decelerationRate="fast"
        showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} scrollEventThrottle={16}
        style={{ width: w, height: h }}
        onMomentumScrollEnd={(e) => {
          const o = e.nativeEvent.contentOffset;
          s.setIndex(Math.round((x ? o.x : o.y) / step));
        }}>
        {cards.map((kind, i) => {
          const near = windowOf(s.index, cards.length).includes(i);
          const here = i === s.index;
          return (
            <View key={kind} style={{ width: x ? step : w, height: x ? h : step }}>
              {near && (
                <CardA11y focused={here} interactive={interactive(kind)} label={labelFor(kind)} onStep={(d) => jump(s.index + d)} style={styles.root}>
                  {renderCard(kind, i, here && s.active)}
                </CardA11y>
              )}
            </View>
          );
        })}
      </ScrollView>
      <PageDots count={cards.length} index={s.index} axis={axis} onSelect={jump} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
