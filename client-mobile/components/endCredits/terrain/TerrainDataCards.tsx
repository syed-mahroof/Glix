// Terrain's data cards: time (month range + elevation profile), topShow, topShows.
import { Image } from 'expo-image';
import React, { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { monthX, PEAK_XY, SUMMIT } from '../../../lib/terrain/fields';
import type { YearReview } from '../../../store/watchStore';
import { hoursPerRing, monthHours, scaleMax } from './terrainScale';
import { Eyebrow, Legend, MONTH_NAMES, Pin, Rise, s, Tile, Tiles, type Pal } from './terrainUi';

/** `live` is false while the screen is unfocused or backgrounded (pulses stop). */
export type DataCardProps = { r: YearReview; pal: Pal; reduce: boolean; live: boolean; top: number };

const LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const PROFILE_BASE = 1.276, PROFILE_H = 0.295; // phone widths: baseline and the tallest month's height
const TMDB = 'https://image.tmdb.org/t/p/w342';

/** Area chart of the 12 months that draws in left to right (instantly under Reduce Motion). */
function Profile({ hours, pal, reduce }: { hours: number[]; pal: Pal; reduce: boolean }) {
  const { width: W } = useWindowDimensions();
  const reveal = useSharedValue(reduce ? W : 0);
  useEffect(() => { reveal.value = reduce ? W : withDelay(600, withTiming(W, { duration: 1600, easing: Easing.bezier(0.4, 0, 0.2, 1) })); }, [reduce, W, reveal]);
  const clip = useAnimatedStyle(() => ({ width: reveal.value }));
  const max = Math.max(1, ...hours), base = PROFILE_BASE * W;
  const pts = hours.map((h, i): [number, number] => [monthX(i) * W, base - (h / max) * PROFILE_H * W]);
  let line = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1], [x, y] = pts[i];
    line += ` Q${px},${py} ${(px + x) / 2},${(py + y) / 2}`;
  }
  line += ` L${pts[11][0]},${pts[11][1]}`;
  const area = `M${0.02 * W},${base} L${0.02 * W},${pts[0][1]} ${line.slice(1)} L${0.98 * W},${pts[11][1]} L${0.98 * W},${base} Z`;
  return (
    <Animated.View pointerEvents="none" style={[styles.profile, { height: base }, clip]}>
      <Svg width={W} height={base}>
        <Defs><LinearGradient id="pf" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={pal.accent} stopOpacity={0.55} /><Stop offset="1" stopColor={pal.accent} stopOpacity={0} /></LinearGradient></Defs>
        <Path d={area} fill="url(#pf)" />
        <Path d={line} fill="none" stroke={pal.accent} strokeWidth={2} strokeLinejoin="round" />
        {pts.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={2.6} fill={pal.accent} />)}
      </Svg>
    </Animated.View>
  );
}

export function TimeCard({ r, pal, reduce, top }: DataCardProps) {
  const { width: W } = useWindowDimensions();
  const mh = monthHours(r), hours = Math.round(r.hours_watched || 0);
  const max = mh ? Math.max(...mh) : 0, min = mh ? Math.min(...mh) : 0;
  const hi = mh ? [...mh.keys()].sort((a, b) => mh[b] - mh[a]).slice(0, 3) : [];
  const peak = mh ? mh.indexOf(max) : 0;
  return (
    <>
      <Rise reduce={reduce} style={[styles.top, { top }]}>
        <Eyebrow pal={pal} text="THE LANDSCAPE OF YOUR YEAR" />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.num, { color: pal.ink }]}>{hours}</Text>
        <Text numberOfLines={1} style={[s.title, { color: pal.ink }]}>hours, climbed.</Text>
      </Rise>
      {mh ? (
        <>
          <Profile hours={mh} pal={pal} reduce={reduce} />
          <Pin pal={pal} rev x={monthX(peak)} y={PROFILE_BASE - PROFILE_H - 0.07} rank="↑" text={MONTH_NAMES[peak]} value={`${max} h`} />
          <Rise reduce={reduce} delay={900} style={[styles.months, { top: 1.295 * W, left: 0.02 * W }]}>
            {mh.map((h, i) => (
              <View key={i} style={{ width: 0.08 * W, alignItems: 'center' }}>
                <Text style={[styles.mHours, { color: hi.includes(i) ? pal.accent : pal.ink }]}>{h}</Text>
                <Text style={[styles.mLetter, { color: hi.includes(i) ? pal.accent : pal.sub }]}>{LETTERS[i]}</Text>
              </View>
            ))}
          </Rise>
          <Rise reduce={reduce} delay={1300} style={[styles.abs, { top: 1.45 * W, left: 22 }]}><Legend pal={pal} text="Taller = more hours that month" /></Rise>
          <Rise reduce={reduce} delay={1600} style={styles.bottom}>
            <Tiles>
              <Tile pal={pal} big={MONTH_NAMES[peak]} small={`busiest · ${max} h`} />
              <Tile pal={pal} big={MONTH_NAMES[mh.indexOf(min)]} small={`quietest · ${min} h`} />
              <Tile pal={pal} big={`${Math.round(mh.reduce((a, b) => a + b, 0) / 12)} h`} small="a typical month" />
            </Tiles>
          </Rise>
        </>
      ) : null}
    </>
  );
}

function Pulse({ delay, color }: { delay: number; color: string }) {
  const { width: W } = useWindowDimensions();
  const k = useSharedValue(0);
  useEffect(() => { k.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1)); return () => cancelAnimation(k); }, [delay, k]);
  const st = useAnimatedStyle(() => ({ width: 10 + k.value * 0.9 * W, height: 10 + k.value * 0.9 * W, borderRadius: W, opacity: 0.9 * (1 - k.value), transform: [{ translateX: -(10 + k.value * 0.9 * W) / 2 }, { translateY: -(10 + k.value * 0.9 * W) / 2 }] }));
  return <Animated.View pointerEvents="none" style={[styles.pulse, { left: SUMMIT.x * W, top: SUMMIT.y * W, borderColor: color }, st]} />;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso?: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? ''); return m ? `${MONTH_SHORT[+m[2] - 1]} ${+m[3]}` : null; };

export function TopShowCard({ r, pal, reduce, live }: DataCardProps) {
  const { width: W } = useWindowDimensions();
  const show = r.watched_shows?.[0];
  const top = r.top_shows[0] ?? r.most_watched_show;
  const title = show?.title ?? top?.title ?? '';
  const hours = Math.round((show?.minutes_watched ?? 0) / 60);
  const seriesMin = (r.series_hours ?? r.hours_watched ?? 0) * 60;
  const pct = show && seriesMin > 0 ? Math.min(100, Math.round((show.minutes_watched / seriesMin) * 100)) : null;
  const a = day(show?.first_watched), b = day(show?.last_watched);
  return (
    <>
      {!reduce && live ? <><Pulse delay={600} color={pal.accent} /><Pulse delay={1700} color={pal.accent} /></> : null}
      {show?.poster_path ? (
        <Rise reduce={reduce} delay={300} style={[styles.abs, { left: 0.324 * W, top: 0.57 * W }]}>
          <Image source={{ uri: `${TMDB}${show.poster_path}` }} cachePolicy="memory-disk" contentFit="cover" style={{ width: 0.35 * W, height: 0.53 * W, borderRadius: 12 }} />
        </Rise>
      ) : null}
      <Rise reduce={reduce} delay={400} style={styles.bottom}>
        <Eyebrow pal={pal} text="YOUR SUMMIT" />
        <Text numberOfLines={1} style={[styles.big, { color: pal.ink }]}>{title}</Text>
        <Tiles>
          <Tile pal={pal} big={`${hours} h`} small="watched" />
          <Tile pal={pal} big={String(show?.episodes_watched ?? top?.episodes_watched ?? 0)} small="episodes" />
          {pct != null ? <Tile pal={pal} big={`${pct}%`} small="of your show time" /> : null}
        </Tiles>
        {a && b ? <Legend pal={pal} style={{ marginTop: 10 }} text={`Watched ${a} → ${b}`} /> : null}
      </Rise>
    </>
  );
}

export function TopShowsCard({ r, pal, reduce, top }: DataCardProps) {
  const { width: W } = useWindowDimensions();
  const shows = (r.watched_shows ?? []).slice(0, PEAK_XY.length);
  return (
    <>
      <Rise reduce={reduce} style={[styles.top, { top }]}>
        <Eyebrow pal={pal} text="YOUR FIVE PEAKS" />
        <Text numberOfLines={2} style={[s.title, { color: pal.ink, fontSize: 30 }]}>The ones you kept climbing.</Text>
      </Rise>
      {shows.map((t, i) => (
        <Rise key={t.tmdb_id} reduce={reduce} delay={500 + i * 150} pointerEvents="none" style={styles.fill}>
          <Pin pal={pal} x={PEAK_XY[i][0]} y={PEAK_XY[i][1]} rank={String(i + 1)} text={`${t.title} · ${Math.round(t.minutes_watched / 60)} h`} />
        </Rise>
      ))}
      <Rise reduce={reduce} delay={1400} style={[styles.abs, { top: 1.84 * W, left: 22 }]}>
        <Legend pal={pal} text={`Bigger mountain = more hours · each ring ≈ ${Math.max(1, Math.round(hoursPerRing(scaleMax(r))))} h`} />
      </Rise>
    </>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 22, right: 22 },
  bottom: { position: 'absolute', left: 22, right: 22, bottom: 66 },
  abs: { position: 'absolute' },
  fill: { ...StyleSheet.absoluteFillObject },
  num: { fontSize: 96, fontWeight: '800', letterSpacing: -6, lineHeight: 104 },
  big: { fontSize: 40, fontWeight: '800', letterSpacing: -2, marginBottom: 12, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 12 },
  profile: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  months: { position: 'absolute', flexDirection: 'row' },
  mHours: { fontSize: 11, fontWeight: '800', letterSpacing: -0.3 },
  mLetter: { fontSize: 10, fontWeight: '700' },
  pulse: { position: 'absolute', borderWidth: 2 },
});
