// client-mobile/app/tour.tsx
// The new-user tour and the button guide, on practice screens with sample data.
//   /tour              first run, after "Add a few shows": welcome, four moves, ticket
//   /tour?mode=steps   Settings → Help → Take the tour
//   /tour?mode=guide   Settings → Help → What every button does
// Nothing here reads or writes the user's library, except that the first run
// shows the titles they just picked.

import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, type ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CinematicLift, { type LiftOrigin } from '../components/CinematicLift';
import PressableScale from '../components/PressableScale';
import { ALL, HOLD_STEP, HUBS, MOVES, RAIL, STEPS, WATCH_NEXT, type HubKey, type SampleShow } from '../components/tour/content';
import Practice, { FRESH, type PracticeView } from '../components/tour/Practice';
import { FLIGHT_MS, FlyingPoster, Ticket, Welcome } from '../components/tour/Scenes';
import Spotlight, { type Box } from '../components/tour/Spotlight';
import { prefersStill, usePrefersReducedMotion } from '../lib/motion';
import { useAppTheme } from '../lib/theme';
import { useWatchStore } from '../store/watchStore';

type Scene = 'welcome' | 'steps' | 'fly' | 'ticket' | 'guide';

/** Long enough to read the "well done" and look at what changed. */
const READ_MS = 3400;
const [LIFTED] = RAIL;

/** The shows a new user has just added, as practice rows. */
function firstPicks(): SampleShow[] {
  const mine = useWatchStore.getState().watchlist.to_watch.results.slice(0, 3);
  return mine.map(({ show }) => ({
    id: show.tmdb_id, title: show.title, poster: show.poster_path, season: 1, episode: 1, names: ['Episode 1', 'Episode 2'],
  }));
}

function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled().then((enabled) => { if (mounted) setOn(!!enabled); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => { mounted = false; sub?.remove(); };
  }, []);
  return on;
}

export default function TourScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const replay = mode === 'steps' || mode === 'guide';
  const { theme: { colors: c } } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = usePrefersReducedMotion();
  const reader = useScreenReader();

  const [scene, setScene] = useState<Scene>(mode === 'guide' ? 'guide' : mode === 'steps' ? 'steps' : 'welcome');
  const [view, setView] = useState<PracticeView>(FRESH);
  const [step, setStep] = useState(0);
  const [won, setWon] = useState(false);
  const [nudge, setNudge] = useState(0);
  const [peek, setPeek] = useState<LiftOrigin | null>(null);
  const [landed, setLanded] = useState(0);
  const [asked, setAsked] = useState<string | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [box, setBox] = useState<Box | null>(null);
  const [flyTo, setFlyTo] = useState<{ x: number; y: number } | null>(null);

  const username = useWatchStore((state) => state.profile?.username) || 'You';
  const picks = useMemo(() => {
    const mine = replay ? [] : firstPicks();
    return mine.length > 0 ? mine : WATCH_NEXT;
  }, [replay]);

  const root = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const nodes = useRef(new Map<string, View>());
  const register = useCallback((id: string, node: View | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  }, []);

  const guide = scene === 'guide';
  const current = STEPS[step];

  // ── Leaving ──────────────────────────────────────────────────────────────
  const left = useRef(false);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    if (replay && router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, [replay, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (asked) setAsked(null);
      else leave();
      return true;
    });
    return () => sub.remove();
  }, [asked, leave]);

  // ── Where the light falls ────────────────────────────────────────────────
  const place = useCallback((id: string, cb: (found: Box) => void) => {
    nodes.current.get(id)?.measureInWindow((x, y, w, h) => {
      root.current?.measureInWindow((rootX, rootY) => { if (w > 0) cb({ x: x - rootX, y: y - rootY, w, h }); });
    });
  }, []);

  const target = guide ? asked : scene === 'steps' ? (won && current.result) || current.target : null;
  useEffect(() => {
    if (!target || target === 'save') return;
    const look = (mayScroll: boolean) => place(target, (found) => {
      const from = insets.top + (guide ? 80 : 12);
      const to = height - Math.max(12, insets.bottom) - 92;
      if (mayScroll && !target.startsWith('tab-') && (found.y < from || found.y + found.h > to)) {
        // Leave room above it for the caption.
        scroll.current?.scrollTo({ y: Math.max(0, scrollY.current + found.y - height * 0.45), animated: false });
        return;
      }
      setBox(found);
    });
    // Twice: once as soon as the screen is drawn, and once after a list has
    // scrolled or a tab has finished opening.
    const first = setTimeout(() => look(true), 40);
    const second = setTimeout(() => look(false), 380);
    return () => { clearTimeout(first); clearTimeout(second); };
  }, [target, guide, place, width, height, insets.top, insets.bottom]);
  useEffect(() => { if (!target) setBox(null); }, [target]);

  // ── The four moves ───────────────────────────────────────────────────────
  const next = useCallback(() => {
    setWon(false);
    setStep((now) => Math.min(now + 1, HOLD_STEP));
  }, []);
  useEffect(() => {
    // A screen reader needs its own time; there the user taps Continue.
    if (!won || reader) return;
    const timer = setTimeout(next, READ_MS);
    return () => clearTimeout(timer);
  }, [won, reader, next]);

  const title = guide ? undefined : won ? current.done : current.title;
  const text = won ? current.doneText : current.text;
  useEffect(() => {
    if (reader && scene === 'steps') AccessibilityInfo.announceForAccessibility(`${title}. ${text}`);
  }, [reader, scene, title, text]);

  const act = (id: string): boolean => {
    if (guide) {
      const hub = id.startsWith('tab-') && HUBS.find(({ key }) => id === `tab-${key}`);
      if (!hub) return false;
      setView({ ...FRESH, hub: hub.key });
      return true;
    }
    if (scene !== 'steps' || won) return false;
    if (id !== current.target) {
      setNudge((n) => n + 1);
      return false;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (id === 's-tick') setView((v) => ({ ...v, ticked: true }));
    if (id === 's-away') setView((v) => ({ ...v, filter: 's-away' }));
    if (id === 's-upcoming') setView((v) => ({ ...v, upcoming: true }));
    if (id === 'tab-discover') setView((v) => ({ ...v, hub: 'discover' }));
    if (current.done) setWon(true);
    else next();
    return true;
  };

  const lift = (origin: LiftOrigin) => {
    if (scene !== 'steps' || step !== HOLD_STEP) return;
    setPeek(origin);
    setStep(HOLD_STEP + 1);
  };
  const doItForMe = () => {
    if (step === HOLD_STEP) lift({ x: width / 2, y: height / 2 });
    else act(current.target);
  };

  const save = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (prefersStill()) return setScene('ticket');
    setScene('fly');
    place('tab-index', (found) => setFlyTo({ x: found.x + found.w / 2, y: found.y + found.h / 2 }));
  };
  useEffect(() => {
    if (scene !== 'fly') return;
    const land = setTimeout(() => {
      setLanded((n) => n + 1);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }, FLIGHT_MS);
    const end = setTimeout(() => setScene('ticket'), FLIGHT_MS + 620);
    return () => { clearTimeout(land); clearTimeout(end); };
  }, [scene]);

  // ── The button guide ─────────────────────────────────────────────────────
  const ask = (id: string) => {
    setAsked(id);
    setSeen((now) => new Set(now).add(id));
  };
  const index = ALL.findIndex((entry) => entry.id === asked);
  const entry = index < 0 ? null : ALL[index];
  const following = ALL[index + 1];
  const showNext = () => {
    if (!following) return setAsked(null);
    if (following.hub !== view.hub) setView({ ...FRESH, hub: following.hub });
    ask(following.id);
  };
  const newHub = (hub: HubKey) => HUBS.find(({ key }) => key === hub)!;

  if (scene === 'welcome' || scene === 'ticket') {
    return (
      <View style={[styles.root, { backgroundColor: c.bg }]}>
        {scene === 'welcome'
          ? <Welcome onStart={() => setScene('steps')} onLeave={leave} />
          : <Ticket onFinish={leave} onGuide={() => { setView(FRESH); setScene('guide'); }} />}
      </View>
    );
  }

  return (
    <View ref={root} collapsable={false} style={[styles.root, { backgroundColor: c.bg }]}>
      {guide && (
        <View style={[styles.bar, { paddingTop: insets.top + 8, borderBottomColor: c.hairline }]}>
          <View style={styles.barText}>
            <Text style={[styles.barTitle, { color: c.textPrimary }]}>Tap any button to see what it does</Text>
            <Text style={[styles.barHub, { color: c.textSecondary }]} numberOfLines={2}>{`${newHub(view.hub).title}: ${newHub(view.hub).text}`}</Text>
          </View>
          <PressableScale accessibilityLabel="Close the guide" onPress={leave} style={[styles.small, { backgroundColor: c.accentFill }]}>
            <Text style={[styles.smallText, { color: c.onAccent }]}>Done</Text>
          </PressableScale>
        </View>
      )}
      <Practice
        api={{ guide, mute: guide || reader, seen, register, act, ask, hold: lift }}
        view={view} picks={picks} username={username} landed={landed}
        scrollRef={scroll} onScroll={(y) => { scrollY.current = y; }}
      />

      {scene === 'steps' && !peek && (
        <Spotlight box={box} open={!won} nudge={nudge} onOutside={() => { if (won) next(); else setNudge((n) => n + 1); }}>
          <View style={styles.progress}>
            <View
              accessible accessibilityRole="progressbar" accessibilityLabel={`Move ${current.move + 1} of ${MOVES.length}`}
              style={styles.bars}
            >
              {MOVES.map((move, i) => (
                <View key={move} style={[styles.track, { backgroundColor: c.trackRing }]}>
                  {(i < current.move || (won && i === current.move)) && (
                    <Animated.View entering={still ? undefined : FadeIn.duration(300)} style={[StyleSheet.absoluteFill, { backgroundColor: c.accentFill }]} />
                  )}
                </View>
              ))}
            </View>
            <PressableScale accessibilityLabel="Skip the tour" hitSlop={{ top: 8, bottom: 8, right: 8 }} onPress={leave} style={styles.skip}>
              <Text style={[styles.skipText, { color: c.textSecondary }]}>Skip</Text>
            </PressableScale>
          </View>
          <Animated.View key={`${step}${won}`} entering={still ? undefined : FadeIn.duration(200)} accessibilityLiveRegion="polite">
            <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]}>{title}</Text>
            <Text style={[styles.text, { color: c.textSecondary }]}>{text}</Text>
          </Animated.View>
          {won ? (
            <PressableScale accessibilityLabel="Continue" onPress={next} style={[styles.small, styles.under, { backgroundColor: c.accentFill }]}>
              <Text style={[styles.smallText, { color: c.onAccent }]}>Continue</Text>
            </PressableScale>
          ) : (reader || step === HOLD_STEP) && (
            <PressableScale
              accessibilityLabel={step === HOLD_STEP ? 'Open it for me' : 'Do it for me'}
              onPress={doItForMe} style={[styles.small, styles.under, { backgroundColor: c.trackRing }]}
            >
              <Text style={[styles.smallText, { color: c.textPrimary }]}>{step === HOLD_STEP ? 'Open it for me' : 'Do it for me'}</Text>
            </PressableScale>
          )}
        </Spotlight>
      )}

      {guide && entry && (
        <Spotlight box={box} open={false} nudge={0} onOutside={() => setAsked(null)}>
          <Animated.View key={entry.id} entering={still ? undefined : FadeIn.duration(200)} accessibilityLiveRegion="polite">
            <Text style={[styles.how, { color: c.accentInk }]}>{entry.how}</Text>
            <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]}>{entry.name}</Text>
            <Text style={[styles.text, { color: c.textSecondary }]}>{entry.text}</Text>
          </Animated.View>
          <View style={styles.choices}>
            <PressableScale accessibilityLabel="All buttons" onPress={() => setAsked(null)} style={[styles.small, { backgroundColor: c.trackRing }]}>
              <Text style={[styles.smallText, { color: c.textPrimary }]}>All buttons</Text>
            </PressableScale>
            <PressableScale onPress={showNext} style={[styles.small, styles.grow, { backgroundColor: c.accentFill }]}>
              <Text style={[styles.smallText, { color: c.onAccent }]}>
                {!following ? 'Finish' : following.hub === entry.hub ? 'Next button' : `Next page: ${newHub(following.hub).title}`}
              </Text>
            </PressableScale>
          </View>
        </Spotlight>
      )}

      {peek && (
        <CinematicLift origin={peek} title={LIFTED.title} posterPath={LIFTED.poster} onClose={() => { setPeek(null); setStep(HOLD_STEP); }}>
          {(open) => (
            <>
              <Text style={[styles.title, { color: c.textPrimary }]}>{STEPS[HOLD_STEP + 1].title}</Text>
              <Text style={[styles.text, { color: c.textSecondary }]}>{STEPS[HOLD_STEP + 1].text}</Text>
              <PressableScale accessibilityLabel="Watchlist" onPress={() => open(save)} style={[styles.save, { backgroundColor: c.accentFill }]}>
                <Plus size={16} color={c.onAccent} />
                <Text style={[styles.smallText, { color: c.onAccent }]}>Watchlist</Text>
              </PressableScale>
            </>
          )}
        </CinematicLift>
      )}
      {scene === 'fly' && flyTo && <FlyingPoster poster={LIFTED.poster} to={flyTo} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  barText: { flex: 1, gap: 2 },
  barTitle: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  barHub: { fontSize: 12.5, lineHeight: 16 },

  progress: { flexDirection: 'row', alignItems: 'center', marginTop: -10, marginBottom: 2 },
  bars: { flex: 1, flexDirection: 'row', gap: 5 },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  skip: { minHeight: 44, minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { fontSize: 14, fontWeight: '600' },
  title: { fontSize: 21, lineHeight: 26, fontWeight: '800', letterSpacing: -0.5 },
  text: { fontSize: 15, lineHeight: 21, marginTop: 4 },
  how: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  under: { alignSelf: 'flex-start', marginTop: 14 },
  choices: { flexDirection: 'row', gap: 8, marginTop: 14 },
  small: { minHeight: 44, borderRadius: 13, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: 14, fontWeight: '700' },
  grow: { flex: 1 },
  save: { minHeight: 48, marginTop: 6, borderRadius: 13, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
});
