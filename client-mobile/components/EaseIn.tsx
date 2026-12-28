// client-mobile/components/EaseIn.tsx
// First-load wave for list rows: the first 8 rows fade in and rise a little,
// staggered, only while the list's intro window is open (useIntroWindow).
//
// Style-only on purpose. It used to be a Reanimated layout animation
// (`entering={FadeInUp…}`), but these rows live in FlashList cells, which
// FlashList positions and recycles itself; Reanimated's layout-animation
// system also drives those views' frames, and on a cold start the two
// fought — rows opened scrambled, with big gaps and some shifted sideways
// (2026-12-01). Opacity + translateY never touch layout, so FlashList's
// measurements stay true.

import React, { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { prefersStill } from '../lib/motion';

const MAX_ROWS = 8;
const STEP_MS = 45;
const DURATION_MS = 280;
const RISE = 18;

interface Props {
  index: number;
  /** The list's intro window is open (see useIntroWindow). */
  active: boolean;
  children: React.ReactNode;
}

function EaseIn({ index, active, children }: Props) {
  // Decided once, at mount: a recycled cell or a later re-render never
  // replays the intro.
  const [animate] = React.useState(() => active && index < MAX_ROWS && !prefersStill());
  const progress = useSharedValue(animate ? 0 : 1);

  useEffect(() => {
    if (!animate) return;
    progress.value = withDelay(
      index * STEP_MS,
      withTiming(1, { duration: DURATION_MS, easing: Easing.out(Easing.cubic) })
    );
    // Mount-only by design (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The end state is written out, never `{}`: Reanimated leaves a missing key
  // at its last drawn value, so a phone that froze through the fade kept the
  // row invisible.
  const style = useAnimatedStyle(() =>
    !animate
      ? {}
      : { opacity: progress.value, transform: [{ translateY: (1 - progress.value) * RISE }] }
  );

  return <Animated.View style={style}>{children}</Animated.View>;
}

export default EaseIn;
