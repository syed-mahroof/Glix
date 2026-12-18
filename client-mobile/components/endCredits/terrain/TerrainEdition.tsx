// Terrain: a walk past one live mountain range at night, one landscape per credit card.
// Drag tracks the finger (a full width is one card; near ranges move faster than far ones) and springs to the nearest card.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { creditCards, LOOK_NAMES, type CreditCard } from '../../../lib/endCredits';
import type { YearReview } from '../../../store/watchStore';
import { spokenLabel } from '../../../lib/endCreditsA11y';
import { genreFacts, monthFacts } from '../../../lib/endCreditsFacts';
import { LANDS, monthHeight, yScale } from '../../../lib/terrain/fields';
import { packLand } from '../../../lib/terrain/shader';
import Snackbar from '../../Snackbar';
import { CardA11y, CloseButton, PageDots, PlayPause } from '../EditionChrome';
import { HoldCtx, useHoldStore } from '../shells/hold';
import { useCardChange, useShellState, windowOf } from '../shells/useCardChange';
import { ShareCtx, useEditionShare } from '../shareKit';
import type { EditionProps } from '../types';
import { TerrainCanvas } from './TerrainCanvas';
import { TerrainCard } from './TerrainCards';
import { TIME_HEAD } from './TerrainDataCards';
import { RANGE_COLORS } from './terrainLook';
import { palFor } from './terrainUi';

const CARD_MS = 5600;
const SPRING = { mass: 1, stiffness: 60, damping: 14.7 }; // k = 60, ~0.95 of critical damping (mockup)
const clamp = (v: number, lo: number, hi: number) => { 'worklet'; return Math.max(lo, Math.min(hi, v)); };

/** A card shows a marker on hold only when it has something to point at. */
const holdable = (k: CreditCard | undefined, r: YearReview) => {
  switch (k) {
    case 'time': return !!monthFacts(r);
    case 'topShows': return !!r.watched_shows?.length;
    case 'movies': return !!r.watched_movies?.length;
    case 'taste': return genreFacts(r).length > 0;
    case 'rhythm': return (r.hour_counts ?? []).some((c) => c > 0);
    default: return false;
  }
};

export default function TerrainEdition({ review: r, theater, year, vol, look, tint, onClose, onBreakdown }: EditionProps) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cards = useMemo(() => creditCards(r, theater?.stats?.visits ?? 0), [r, theater]);
  const n = cards.length;
  const { index, go, setIndex, reduceMotion, screenReader, active } = useShellState(n);
  const pal = palFor(look);
  const label = (k: (typeof cards)[number] | undefined) => (k ? spokenLabel(k, r, theater) : '');
  useCardChange(index, label(cards[index]));
  const volLabel = `VOL. ${vol} · ${LOOK_NAMES.terrain[look].toUpperCase()}`;
  const share = useEditionShare(year, volLabel, tint);

  const cam = useSharedValue(0), startCam = useSharedValue(0), idx = useSharedValue(0), finger = useSharedValue(0), glow = useSharedValue(0);
  const [held, setHeld] = useState(false), [dragging, setDragging] = useState(false), [playing, setPlaying] = useState(true);
  const store = useHoldStore(), canHold = useRef(false);
  canHold.current = holdable(cards[index], r);

  useEffect(() => { idx.value = index; cam.value = reduceMotion ? index : withSpring(index, SPRING); }, [index, reduceMotion, cam, idx]);

  // Auto-advance: paused on hold or drag, off for a screen reader and on the last card; resumes with the time left.
  const remaining = useRef(CARD_MS), startedAt = useRef(0);
  useEffect(() => { remaining.current = CARD_MS; }, [index]);
  const running = active && playing && !screenReader && !held && !dragging && index < n - 1;
  useEffect(() => {
    if (!running) return;
    const rem = remaining.current;
    startedAt.current = Date.now();
    const t = setTimeout(() => go(1), rem);
    return () => { clearTimeout(t); remaining.current = Math.max(0, rem - (Date.now() - startedAt.current)); };
  }, [running, index, go]);

  const lands = useMemo(() => cards.map((k) => packLand(LANDS[k](r, monthHeight(insets.top + TIME_HEAD, W, yScale(W, H))))), [cards, r, W, H, insets.top]);

  const gesture = useMemo(() => Gesture.Race(
    Gesture.Pan().activeOffsetX([-8, 8]).failOffsetY([-24, 24])
      .onBegin(() => { startCam.value = cam.value; })
      .onStart(() => { runOnJS(setDragging)(true); })
      .onUpdate((e) => { if (!reduceMotion) cam.value = clamp(startCam.value - e.translationX / W, -0.3, n - 0.7); })
      .onEnd((e) => {
        const near = Math.round(clamp(cam.value, 0, n - 1));
        const to = near === idx.value ? clamp(idx.value + (e.translationX < -40 ? 1 : e.translationX > 40 ? -1 : 0), 0, n - 1) : near;
        if (to === idx.value) cam.value = reduceMotion ? to : withSpring(to, SPRING); // back to the same card: no index change to trigger the effect
        runOnJS(setIndex)(to); // a new card: the index effect springs the camera
      })
      .onFinalize(() => { runOnJS(setDragging)(false); }),
    // Hold 220 ms: pauses the timer and drift and lights the crests under the finger; on a card with something to look at it also feeds the marker.
    Gesture.Pan().withTestId('hold').maxPointers(1).activateAfterLongPress(220).runOnJS(true)
      .onStart((e) => { setHeld(true); finger.value = e.x / W; glow.value = withTiming(1, { duration: 180 }); if (canHold.current) store.set({ x: e.x, y: e.y }); })
      .onUpdate((e) => { finger.value = e.x / W; if (store.get()) store.set({ x: e.x, y: e.y }); })
      .onFinalize(() => { setHeld(false); glow.value = withTiming(0, { duration: 250 }); store.set(null); }),
    Gesture.Tap().maxDistance(10).runOnJS(true).onEnd((e, ok) => { if (ok) go(e.x < W / 3 ? -1 : 1); }),
  ), [W, n, reduceMotion, go, setIndex, cam, startCam, idx, finger, glow, store]);

  if (!n) return null;
  return (
    <ShareCtx.Provider value={share}>
    <View style={[styles.root, { backgroundColor: RANGE_COLORS[look][0] }]}>
      <TerrainCanvas lands={lands} look={look} camera={cam} finger={finger} glow={glow} paused={!active || held} still={reduceMotion} />
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill} accessible={false} importantForAccessibility="no-hide-descendants" />
      </GestureDetector>
      {windowOf(index, n).map((i) => {
        const here = i === index, fin = cards[i] === 'finale';
        return (
          <CardA11y key={cards[i]} focused={here} interactive={fin} label={label(cards[i])} onStep={go}
            style={[StyleSheet.absoluteFill, { zIndex: here ? 1 : 0 }]} pointerEvents={here && fin ? 'box-none' : 'none'}>
            {here ? <HoldCtx.Provider value={store}><TerrainCard kind={cards[i]} look={look} r={r} pal={pal} reduce={reduceMotion} live={active} theater={theater}
              onBreakdown={onBreakdown} onShare={share.share} sharing={share.capturing} /></HoldCtx.Provider> : null}
          </CardA11y>
        );
      })}
      <View pointerEvents="box-none" style={[styles.chrome, { top: insets.top + 4 }]}>
        <Text style={[styles.vol, { color: pal.ink }]}>{volLabel}</Text>
        <View style={styles.btns}>
          {screenReader || index >= n - 1 ? null : <PlayPause playing={playing} onToggle={() => setPlaying((p) => !p)} color={pal.ink} />}
          <CloseButton onClose={onClose} color={pal.ink} />
        </View>
      </View>
      <PageDots count={n} index={index} axis="x" onSelect={setIndex} color={pal.ink} />
      <Snackbar visible={!!share.error} message={share.error ?? ''} onDismiss={share.clearError} />
    </View>
    </ShareCtx.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  chrome: { position: 'absolute', left: 22, right: 8, zIndex: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  btns: { flexDirection: 'row', alignItems: 'center' },
  vol: { fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
});
