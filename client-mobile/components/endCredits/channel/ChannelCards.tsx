// Late Night cards. Mockup: intro = colour bars + stand-by, topShow = programme guide, time = big number, finale = sign-off.
// Unmocked cards, one channel each: topShows/movies = ratings ticker, taste = weather-map genre map, rhythm = prime-time clock,
// bigScreen = big number, type = sign-off style box.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { daysAndHours, plural, watcherType, type CreditCard } from '../../../lib/endCredits';
import { filmFact, genreFacts, hm, showFact, showText } from '../../../lib/endCreditsFacts';
import type { TheaterYear } from '../../../store/listsStore';
import type { YearReview } from '../../../store/watchStore';
import { ChannelFinale } from './ChannelFinale';
import { Guide, guideRows } from './ChannelGuide';
import { usePosters } from '../shells/hold';
import { Body, Fade, InfoBanner, Jitter, Scene, useCh, useInfo, vt, type Info } from './channelUi';

export interface CardProps { r: YearReview; tint: string; theater?: TheaterYear; ch: number; onBreakdown(): void; onShare(): void; sharing: boolean }
const up = (s: string) => s.toUpperCase();
const SMPTE = [['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'], ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0']];

function Intro({ r, ch }: CardProps) {
  const { look, font } = useCh();
  return (
    <Scene ch={ch}>
      {look === 2 ? null : (
        <View pointerEvents="none" style={styles.smpte}>
          {SMPTE.map((row, i) => <View key={i} style={{ flex: i ? 0.12 : 0.64, flexDirection: 'row' }}>{row.map((c, j) => <View key={j} style={{ flex: 1, backgroundColor: c }} />)}</View>)}
          <View style={{ flex: 0.24 }} />
        </View>
      )}
      <Body>
        <View style={styles.center}>
          <Text numberOfLines={1} style={[vt(font, 30, { color: look === 2 ? '#ffff00' : '#fff', backgroundColor: look === 2 ? '#0000ff' : '#000', paddingHorizontal: 16, paddingVertical: 8 })]}>PLEASE STAND BY</Text>
          <Text numberOfLines={1} style={[vt(font, 22, { color: '#fff', backgroundColor: look === 2 ? '#ff00ff' : 'rgba(0,0,0,0.8)', paddingHorizontal: 10, paddingVertical: 6, marginTop: 14 })]}>{`YEAR-END BROADCAST ${r.year}`}</Text>
        </View>
      </Body>
    </Scene>
  );
}

function Hero({ ch, n, label, meta }: { ch: number; n: string; label: string; meta: string[] }) {
  const { pal, font } = useCh();
  return (
    <Scene ch={ch}>
      <Body>
        <Jitter text={n} size={150} color={pal.hero} />
        <Text numberOfLines={1} style={[vt(font, 34, { letterSpacing: 4, color: pal.label, textAlign: 'center', marginTop: 8 })]}>{label}</Text>
        <View style={styles.meta}>{meta.map((m) => <Text key={m} numberOfLines={1} style={vt(font, 24, { color: pal.meta })}>{`> ${m}`}</Text>)}</View>
      </Body>
    </Scene>
  );
}

/** Titled list page: ratings ticker (rows) or any "head + lines". `infos[i]` is what holding row i says (none: not holdable). */
function Lines({ ch, head, lines, tickers, infos }: { ch: number; head: string; lines: string[]; tickers?: string[]; infos?: (Info | null)[] }) {
  const { pal, font, active } = useCh();
  const { refs, picked, info, up } = useInfo(infos ?? []);
  usePosters(active, (infos ?? []).map((x) => x?.poster));
  return (
    <>
      <Scene ch={ch}>
        <Body>
          <Text numberOfLines={1} style={vt(font, 22, { color: pal.k, letterSpacing: 3, marginBottom: 10 })}>{head}</Text>
          <View style={[styles.box, { borderColor: pal.boxLine }]}>
            {lines.map((t, i) => (
              <View key={i} ref={refs[i]} collapsable={false} testID={`ch-row-${i}`} style={styles.line}>
                <Fade on={picked === i} style={[StyleSheet.absoluteFill, { backgroundColor: pal.osd }]} />
                <Text testID="ch-line" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={vt(font, 26, { color: picked === i ? '#000' : pal.boxInk })}>{t}</Text>
                {tickers?.[i] ? <Text numberOfLines={1} style={vt(font, 22, { color: picked === i ? '#000' : pal.meta })}>{tickers[i]}</Text> : null}
              </View>
            ))}
          </View>
        </Body>
      </Scene>
      <InfoBanner info={info} up={up} />
    </>
  );
}

/** Weather-map style genre map: each genre is a front whose bar length is its share of the top genre. */
function GenreMap({ ch, genres, infos }: { ch: number; genres: { genre: string; count: number }[]; infos: (Info | null)[] }) {
  const { pal, font } = useCh();
  const { refs, picked, info, up: high } = useInfo(infos);
  const max = Math.max(1, ...genres.map((g) => g.count));
  return (
    <>
      <Scene ch={ch}>
        <Body>
          <Text numberOfLines={1} style={vt(font, 22, { color: pal.k, letterSpacing: 3, marginBottom: 10 })}>GENRE FORECAST</Text>
          <View style={[styles.box, { borderColor: pal.boxLine }]}>
            {genres.map((g, i) => (
              <View key={g.genre} ref={refs[i]} collapsable={false} testID={`ch-row-${i}`} style={styles.gm}>
                <Fade on={picked === i} style={[StyleSheet.absoluteFill, { backgroundColor: pal.osd }]} />
                <Text testID="ch-line" numberOfLines={1} style={vt(font, 24, { color: picked === i ? '#000' : pal.boxInk })}>{`${i + 1} ${up(g.genre)}`}</Text>
                <View style={[styles.bar, { backgroundColor: pal.gdBg }]}><View style={{ width: `${Math.max(6, Math.round((g.count / max) * 100))}%`, height: '100%', backgroundColor: picked === i ? '#000' : pal.hero }} /></View>
              </View>
            ))}
          </View>
        </Body>
      </Scene>
      <InfoBanner info={info} up={high} />
    </>
  );
}

const peak = (r: YearReview) => (r.hour_counts?.some((n) => n > 0) ? r.hour_counts.indexOf(Math.max(...r.hour_counts)) : null);

function Clock({ ch, r }: { ch: number; r: YearReview }) {
  const h = peak(r);
  const time = h == null ? '--:--' : `${String(h % 12 || 12)}:00`;
  return (
    <Hero ch={ch} n={time} label={h == null ? 'PRIME TIME' : `PRIME TIME ${h < 12 ? 'AM' : 'PM'}`}
      meta={[`BUSIEST MONTH ${up(r.biggest_month ?? '—')}`, `${r.longest_streak ?? 0}-DAY STREAK`, `${r.active_days ?? '—'} ACTIVE DAY${r.active_days === 1 ? '' : 'S'}`]} />
  );
}

const topMovies = (r: YearReview) => (r.top_movies ?? r.watched_movies ?? []).slice(0, 5);

/** What holding each row of a card says; empty for a card with nothing to hold. */
export function infosFor(kind: CreditCard, r: YearReview): (Info | null)[] {
  switch (kind) {
    case 'topShow': return guideRows(r).map((x) => x.info ?? null);
    case 'topShows': return r.top_shows.slice(0, 5).map((s) => {
      const f = showFact(r, s), lines = [showText(f), f.dates].filter(Boolean) as string[];
      return lines.length ? { title: f.title, lines, poster: f.poster } : null;
    });
    case 'movies': return topMovies(r).map((m) => {
      const f = filmFact(m), lines = [f.minutes && `${hm(f.minutes)} long`, f.dates && `Watched ${f.dates}`].filter(Boolean) as string[];
      return lines.length ? { title: f.title, lines, poster: f.poster } : null;
    });
    case 'taste': { const g = genreFacts(r); return r.top_genres.slice(0, 5).map((_, i) => (g[i] ? { title: g[i].genre, lines: [`${g[i].pct}% of your top genres`, plural(g[i].plays, 'play')] } : null)); }
    default: return [];
  }
}

export function ChannelCard({ kind, ...p }: CardProps & { kind: CreditCard }) {
  const { r, theater, ch } = p;
  const h = Math.round(r.hours_watched || 0);
  const infos = infosFor(kind, r);
  const mins = new Map((r.watched_shows ?? []).map((s) => [s.tmdb_id, s.minutes_watched]));
  switch (kind) {
    case 'intro': return <Intro {...p} />;
    case 'time': return <Hero ch={ch} n={String(h)} label="HOURS ON AIR" meta={[up(daysAndHours(h)), `${r.active_days ?? 0} ACTIVE DAY${r.active_days === 1 ? '' : 'S'}`, `${r.longest_streak ?? 0}-DAY STREAK`]} />;
    case 'topShow': return <Guide r={r} tint={p.tint} ch={ch} />;
    case 'topShows': {
      const xs = r.top_shows.slice(0, 5);
      return <Lines ch={ch} head="RATINGS TICKER" lines={xs.map((s, i) => `${i + 1} ${up(s.title)}`)} tickers={xs.map((s) => `▲ ${s.episodes_watched} EPS${mins.get(s.tmdb_id) != null ? ` · ${Math.round(mins.get(s.tmdb_id)! / 60)} H` : ''}`)} infos={infos} />;
    }
    case 'movies': return <Lines ch={ch} head="FILM RATINGS TICKER" lines={topMovies(r).map((m, i) => `${i + 1} ${up(m.title)}`)} infos={infos} />;
    case 'bigScreen': return <Hero ch={ch} n={String(theater?.stats?.visits ?? 0)} label="THEATER TRIPS" meta={['THE BIG SCREEN']} />;
    case 'taste': return <GenreMap ch={ch} genres={r.top_genres.slice(0, 5)} infos={infos} />;
    case 'rhythm': return <Clock ch={ch} r={r} />;
    case 'type': {
      const w = watcherType(r);
      return <Lines ch={ch} head="YOU ARE" lines={[up(w.title), ...w.facts.map(up)]} />;
    }
    default: return <ChannelFinale r={r} tint={p.tint} onBreakdown={p.onBreakdown} onShare={p.onShare} sharing={p.sharing} />;
  }
}

const styles = StyleSheet.create({
  smpte: { ...StyleSheet.absoluteFillObject },
  center: { alignItems: 'center' },
  meta: { marginTop: 18, alignSelf: 'center', gap: 2 },
  box: { borderWidth: 2, padding: 12 },
  line: { paddingVertical: 3 },
  gm: { paddingVertical: 4 },
  bar: { height: 10, marginTop: 2 },
});
