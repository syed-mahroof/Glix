// client-mobile/components/tour/Practice.tsx
// The four hubs as a practice screen: the app's own rows, tabs and tab bar
// with sample data, so the tour teaches the real controls and saves nothing.
// Pure: what it shows comes from `view`, and every touch goes to `act` (tour)
// or `ask` (button guide).

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BarChart2, Bookmark, ChevronRight, Compass, Download, Eye, Film, History, Hourglass, LayoutGrid, ListChecks,
  NotebookPen, Play, Search, Settings, SlidersHorizontal, Star, Trophy, Tv, Tv2, Upload, User, Users, type LucideIcon,
} from 'lucide-react-native';
import React, { createContext, useContext } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { REEL_BEFORE } from '../../lib/episodeReel';
import { useAppTheme, withAlpha } from '../../lib/theme';
import GlassSurface from '../GlassSurface';
import HubHeadingSwitch from '../HubHeadingSwitch';
import IconTabs, { type IconTab } from '../IconTabs';
import { PocketFace } from '../LibraryPockets';
import LiquidTabBar from '../LiquidTabBar';
import MovieRow from '../MovieRow';
import { SegmentedControl } from '../SegmentedControl';
import ShowRow from '../ShowRow';
import SparkBurst from '../SparkBurst';
import ToriiIcon from '../ToriiIcon';
import { usePosterHold } from '../usePosterHold';
import type { LiftOrigin } from '../CinematicLift';
import { AWAY, COMING, GUIDE, HUBS, MOVIES, POSTER, RAIL, type HubKey, type SampleShow } from './content';

const IMAGE = 'https://image.tmdb.org/t/p/';
const nothing = () => {};

export interface PracticeView { hub: HubKey; upcoming: boolean; filter: string; ticked: boolean }
export const FRESH: PracticeView = { hub: 'index', upcoming: false, filter: 's-next', ticked: false };

interface PracticeApi {
  guide: boolean;
  /** Real parts are silent to a screen reader: the guide names each button
   *  itself, and the tour offers "Do it for me". */
  mute: boolean;
  seen: ReadonlySet<string>;
  register: (id: string, node: View | null) => void;
  /** A touch on a real part. False when it is not what this step asks for. */
  act: (id: string) => boolean;
  ask: (id: string) => void;
  hold: (origin: LiftOrigin) => void;
}
const Api = createContext<PracticeApi>(null as never);

const NAMES = new Map(Object.values(GUIDE).flat().map((entry) => [entry.id, entry.name]));

/** Marks a button: the tour's light finds it here, and in the guide it gets a
 *  lime dot and explains itself instead of working. Without children it is a
 *  bare area laid over a part of something bigger, such as a row's poster. */
function Spot({ id, style, children }: { id: string; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const { guide, seen, register, ask } = useContext(Api);
  const { theme: { colors: c } } = useAppTheme();
  return (
    <View ref={(node) => register(id, node)} collapsable={false} pointerEvents="box-none" style={[!children && styles.over, style]}>
      {!!children && <Real>{children}</Real>}
      {guide && (
        <Pressable
          onPress={() => ask(id)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={`${NAMES.get(id)}. What does it do?`}
          style={StyleSheet.absoluteFill}
        >
          <View style={[styles.dot, { backgroundColor: seen.has(id) ? c.textTertiary : c.accentFill, borderColor: c.onAccent }]} />
        </Pressable>
      )}
    </View>
  );
}

function Real({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { guide, mute } = useContext(Api);
  return (
    <View
      style={style}
      pointerEvents={guide ? 'none' : 'auto'}
      accessibilityElementsHidden={mute}
      importantForAccessibility={mute ? 'no-hide-descendants' : 'auto'}
    >
      {children}
    </View>
  );
}

function RoundIcon({ id, Icon }: { id: string; Icon: LucideIcon }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <Spot id={id}>
      <View style={[styles.round, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
        <Icon color={c.accentInk} size={22} strokeWidth={2} />
      </View>
    </Spot>
  );
}

// ─── Shows ────────────────────────────────────────────────────────────────────

const PILES: IconTab<string>[] = [
  { value: 's-next', label: 'Watch next', Icon: Play },
  { value: 's-away', label: 'Been a while', Icon: Hourglass },
  { value: 's-new', label: 'Not started', Icon: Bookmark },
  { value: 's-history', label: 'History', Icon: History },
];

/** A made-up season with everything before `episode` seen. */
function reelOf(episode: number): string {
  const first = Math.max(1, episode - REEL_BEFORE);
  return Array.from({ length: 12 }, (_, i) => `${first + i}${first + i < episode ? 'w' : 'a'}`).join(',');
}

function PracticeShow({ show, ticked, first }: { show: SampleShow; ticked: boolean; first: boolean }) {
  const { act, register } = useContext(Api);
  const episode = show.episode + (ticked ? 1 : 0);
  return (
    <View ref={first ? (node) => register('s-row', node) : undefined} collapsable={false}>
      <Real style={styles.showReal}>
        <ShowRow
          showId={show.id} showTitle={show.title} posterPath={show.poster} seasonNumber={show.season}
          episodeNumber={episode} episodeTitle={show.names[ticked ? 1 : 0]} episodeId={show.id * 100 - episode}
          airDate={null} isWatched={false} reel={reelOf(episode)} reelIndex={episode - 1}
          onCheckPress={() => { act('s-tick'); }}
        />
      </Real>
      {first && (
        <>
          <Spot id="s-poster" style={styles.showPoster} />
          <Spot id="s-strip" style={styles.showStrip} />
          <Spot id="s-tick" style={styles.showTick} />
        </>
      )}
    </View>
  );
}

function Shows({ view, picks }: { view: PracticeView; picks: SampleShow[] }) {
  const { act, register } = useContext(Api);
  const { theme: { colors: c } } = useAppTheme();
  const rows = view.filter === 's-away' ? AWAY : picks;
  return (
    <>
      <View style={styles.header}>
        <Spot id="s-kind"><HubHeadingSwitch value="shows" onChange={nothing} /></Spot>
        <RoundIcon id="s-lists" Icon={ListChecks} />
      </View>
      <View style={styles.tabs}>
        <Real>
          <SegmentedControl
            large
            segments={[{ value: 's-watchlist', label: 'Watch list' }, { value: 's-upcoming', label: 'Upcoming' }]}
            selectedValue={view.upcoming ? 's-upcoming' : 's-watchlist'}
            onValueChange={act}
          />
        </Real>
        <Spot id="s-watchlist" style={styles.left} />
        <Spot id="s-upcoming" style={styles.right} />
      </View>
      {view.upcoming ? (
        <View ref={(node) => register('s-list', node)} collapsable={false} style={styles.rows}>
          {COMING.map((item) => (
            <View key={item.title} style={[styles.coming, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
              <Image source={`${IMAGE}w185${item.poster}`} style={[styles.comingPoster, { backgroundColor: c.bgElevated }]} contentFit="cover" />
              <View style={styles.comingText}>
                <Text style={[styles.comingTitle, { color: c.textPrimary }]} numberOfLines={1}>{item.title}</Text>
                <Text style={[styles.comingEpisode, { color: c.textSecondary }]}>{item.episode}</Text>
                <Text style={[styles.comingWhen, { color: item.soon ? c.accentInk : c.textSecondary }]}>{item.when}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <>
          <IconTabs
            items={PILES} value={view.filter} onChange={act}
            wrap={(id, node) => <Spot id={id} style={{ flexShrink: id === view.filter ? 1 : 20, minWidth: 36 }}>{node}</Spot>}
            end={(
              <Spot id="s-layout">
                <View style={[styles.layout, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
                  <LayoutGrid color={c.textPrimary} size={17} strokeWidth={2} />
                </View>
              </Spot>
            )}
          />
          <View ref={(node) => register('s-list', node)} collapsable={false} style={styles.rows}>
            {rows.map((show, i) => (
              <PracticeShow key={show.id} show={show} first={i === 0} ticked={i === 0 && view.ticked && rows === picks} />
            ))}
          </View>
        </>
      )}
    </>
  );
}

// ─── Movies ───────────────────────────────────────────────────────────────────

function Movies() {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: c.textPrimary }]}>Movies</Text>
        <RoundIcon id="m-lists" Icon={ListChecks} />
      </View>
      <View style={styles.movieTabs}>
        <View style={styles.fill}>
          <Real>
            <SegmentedControl
              large
              segments={[{ value: 'm-next', label: 'Watch next' }, { value: 'm-watched', label: 'Watched' }]}
              selectedValue="m-next" onValueChange={nothing}
            />
          </Real>
          <Spot id="m-next" style={styles.left} />
          <Spot id="m-watched" style={styles.right} />
        </View>
        <Spot id="m-layout">
          <View style={[styles.movieLayout, { backgroundColor: c.glassFill, borderColor: c.hairline }]}>
            <LayoutGrid color={c.textPrimary} size={19} strokeWidth={2} />
          </View>
        </Spot>
      </View>
      <View style={styles.list}>
        {MOVIES.map((movie, i) => (
          <View key={movie.id}>
            <Real>
              <MovieRow movieId={movie.id} title={movie.title} posterPath={movie.poster} runtimeMinutes={movie.minutes}
                genresString={movie.genres} releaseYear={movie.year} isWatched={false} onCheckPress={nothing} />
            </Real>
            {i === 0 && (
              <>
                <Spot id="m-poster" style={styles.moviePoster} />
                <Spot id="m-tick" style={styles.movieStub} />
              </>
            )}
          </View>
        ))}
      </View>
    </>
  );
}

// ─── Discover ─────────────────────────────────────────────────────────────────

function HoldPoster({ poster, title }: { poster: string; title: string }) {
  const { act, hold } = useContext(Api);
  const { theme: { colors: c } } = useAppTheme();
  const { ref, ...press } = usePosterHold(hold);
  return (
    <Pressable
      ref={ref}
      {...press}
      testID="tour-poster"
      // A short tap is the wrong move here: nudge instead of nothing.
      onPress={() => { act('tap'); }}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.railPoster, { borderColor: c.hairline, backgroundColor: c.bgElevated }, pressed && styles.pressed]}
    >
      <Image source={`${IMAGE}w342${poster}`} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Pressable>
  );
}

function Discover() {
  const { theme: { colors: c } } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { guide } = useContext(Api);
  const glass = { backgroundColor: c.heroGlassFill, borderColor: c.hairline };
  return (
    <>
      <View style={styles.hero}>
        <Image source={`${IMAGE}w780${POSTER.dragon}`} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
        <LinearGradient colors={[withAlpha(c.bg, 0), 'rgba(0,0,0,0.6)', c.bg]} locations={[0.4, 0.75, 1]} style={StyleSheet.absoluteFill} />
        <View style={{ paddingTop: guide ? 0 : top }}>
          <View style={styles.searchRow}>
            <Spot id="d-search" style={styles.fill}>
              <View style={[styles.search, glass]}>
                <Search size={18} color={c.textSecondary} />
                <Text numberOfLines={1} style={[styles.searchText, { color: c.textSecondary }]}>Search shows and movies…</Text>
              </View>
            </Spot>
            <Spot id="d-filter"><View style={[styles.filter, glass]}><SlidersHorizontal color={c.textSecondary} size={18} /></View></Spot>
          </View>
          <View style={[styles.kinds, glass]}>
            {([['d-shows', 'Shows', Tv], ['d-movies', 'Movies', Film]] as const).map(([id, label, Icon], i) => (
              <Spot key={id} id={id} style={styles.fill}>
                <View style={[styles.kind, i === 0 && { backgroundColor: c.accentFill }]}>
                  <Icon size={15} color={i === 0 ? c.onAccent : c.textSecondary} strokeWidth={2.5} />
                  <Text style={[styles.kindText, { color: i === 0 ? c.onAccent : c.textSecondary }]}>{label}</Text>
                </View>
              </Spot>
            ))}
          </View>
        </View>
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>House of the Dragon</Text>
          <View style={styles.heroButtons}>
            <Spot id="d-view"><View style={styles.heroButton}><Text style={styles.heroButtonText}>View Details</Text></View></Spot>
            <Spot id="d-peek"><View style={[styles.heroButton, styles.eye]}><Eye size={21} color="#FFFFFF" /></View></Spot>
          </View>
        </View>
      </View>
      <Text style={[styles.railTitle, { color: c.textPrimary }]}>Popular this week</Text>
      <View style={styles.rail}>
        {RAIL.map((item, i) => (i === 0
          ? <Spot key={item.title} id="d-poster"><HoldPoster {...item} /></Spot>
          : <Image key={item.title} source={`${IMAGE}w342${item.poster}`} contentFit="cover" style={[styles.railPoster, { borderColor: c.hairline, backgroundColor: c.bgElevated }]} />))}
      </View>
    </>
  );
}

// ─── Profile ──────────────────────────────────────────────────────────────────

function Stats({ items, tint }: { items: [string, string, string?][]; tint?: string }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <GlassSurface radius={16} style={styles.stats}>
      {items.map(([value, label, id]) => {
        const stat = (
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: tint ?? c.textPrimary }]}>{value}</Text>
            <Text style={[styles.statLabel, { color: c.textSecondary }]}>{label}</Text>
          </View>
        );
        return id ? <Spot key={label} id={id} style={styles.statRoom}>{stat}</Spot> : <View key={label} style={styles.statRoom}>{stat}</View>;
      })}
    </GlassSurface>
  );
}

const POCKETS: [string, React.ComponentProps<typeof PocketFace>][] = [
  ['p-myshows', { title: 'Shows', sub: '9 to watch', Icon: Tv2, posters: [POSTER.severance, POSTER.bear, POSTER.shogun] }],
  ['p-mymovies', { title: 'Movies', sub: '4 to watch', Icon: Film, posters: MOVIES.flatMap((m) => m.poster ?? []) }],
  ['p-anime', { title: 'Anime', sub: '1 to watch', Icon: ToriiIcon, posters: [POSTER.arcane] }],
  ['p-lists', { title: 'Lists', sub: '1 list', Icon: ListChecks, posters: [POSTER.dark, POSTER.andor, POSTER.chernobyl] }],
];

const LINKS: [string, string, LucideIcon][] = [
  ['p-analytics', 'Analytics', BarChart2],
  ['p-achievements', 'Achievements', Trophy],
  ['p-reviews', 'My Reviews', NotebookPen],
  ['p-community', 'Community', Users],
  ['p-year', 'Year in Review', Star],
];

function Profile({ username }: { username: string }) {
  const { theme: { colors: c } } = useAppTheme();
  return (
    <View style={styles.profile}>
      <View style={styles.profileTop}>
        <Text style={[styles.profileHeading, { color: c.textPrimary }]}>Profile</Text>
        <View style={styles.profileIcons}>
          <Spot id="p-settings"><View style={styles.bareIcon}><Settings color={c.textPrimary} size={22} /></View></Spot>
        </View>
      </View>
      <View style={styles.person}>
        <Spot id="p-photo">
          <View style={[styles.avatar, { backgroundColor: c.accentFill }]}>
            <Text style={[styles.initial, { color: c.onAccent }]}>{username.slice(0, 1).toUpperCase()}</Text>
          </View>
        </Spot>
        <Text style={[styles.username, { color: c.textPrimary }]}>{username}</Text>
        <Spot id="p-edit">
          <View style={[styles.edit, { borderColor: c.hairline }]}><Text style={[styles.editText, { color: c.textSecondary }]}>EDIT</Text></View>
        </Spot>
      </View>
      <Stats items={[['24', 'Shows', 'p-shows'], ['61', 'Movies', 'p-movies'], ['8', 'Followers', 'p-followers'], ['12', 'Following', 'p-following']]} />
      <Spot id="p-time"><Stats tint={c.accentInk} items={[['1', 'Months'], ['9', 'Days'], ['14', 'Hours'], ['30', 'Mins']]} /></Spot>
      <View style={styles.pockets}>
        {POCKETS.map(([id, face]) => <Spot key={id} id={id} style={styles.pocket}><PocketFace {...face} /></Spot>)}
      </View>
      {LINKS.map(([id, label, Icon]) => (
        <Spot key={id} id={id}>
          <GlassSurface radius={14} style={styles.link}>
            <Icon color={c.accentInk} size={18} strokeWidth={1.75} />
            <Text style={[styles.linkText, { color: c.textPrimary }]}>{label}</Text>
            <ChevronRight color={c.textTertiary} size={18} />
          </GlassSurface>
        </Spot>
      ))}
      <Spot id="p-import">
        <View style={[styles.data, { backgroundColor: c.accentFill, borderColor: c.accentFill }]}>
          <Upload color={c.onAccent} size={16} strokeWidth={2.5} />
          <Text style={[styles.dataText, { color: c.onAccent }]}>Import from TV Time</Text>
        </View>
      </Spot>
      <Spot id="p-backup">
        <View style={[styles.data, { borderColor: c.accentInk }]}>
          <Download color={c.accentInk} size={16} strokeWidth={2} />
          <Text style={[styles.dataText, { color: c.accentInk }]}>Back Up My Data</Text>
        </View>
      </Spot>
    </View>
  );
}

// ─── Tab bar ──────────────────────────────────────────────────────────────────

const TAB_ICONS: Record<HubKey, LucideIcon> = { index: Tv, movies: Film, discover: Compass, profile: User };
const ROUTES = HUBS.map(({ key }) => ({ key, name: key }));
const DESCRIPTORS = Object.fromEntries(HUBS.map(({ key, title }) => {
  const Icon = TAB_ICONS[key];
  return [key, { options: {
    title,
    tabBarIcon: ({ color, size, focused }: { color: string; size: number; focused: boolean }) => (
      <Icon color={color} size={focused ? size + 1 : size} strokeWidth={focused ? 2.5 : 2} />
    ),
  } }];
}));

/** The app's own bar, fed by hand instead of by the navigator. */
function TabBar({ hub, landed }: { hub: HubKey; landed: number }) {
  const { act, register, guide, mute } = useContext(Api);
  const { theme: { colors: c } } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const hidden = mute && !guide;
  const props = {
    state: { index: ROUTES.findIndex((route) => route.key === hub), routes: ROUTES },
    descriptors: DESCRIPTORS,
    navigation: {
      // Refusing the press here makes the bar slide its circle back.
      emit: ({ type, target }: { type: string; target: string }) => ({
        defaultPrevented: type === 'tabPress' && target !== hub && !act(`tab-${target}`),
      }),
      navigate: nothing,
    },
  } as unknown as React.ComponentProps<typeof LiquidTabBar>;
  return (
    <View
      pointerEvents="box-none" style={StyleSheet.absoluteFill}
      accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
    >
      <LiquidTabBar {...props} />
      <View pointerEvents="none" style={[styles.tabSpots, { bottom: Math.max(12, bottom) + 8 }]}>
        {HUBS.map(({ key }) => (
          <View key={key} style={styles.tabSpot}>
            <View ref={(node) => register(`tab-${key}`, node)} collapsable={false} style={styles.tabCircle}>
              {key === 'index' && <SparkBurst trigger={landed} color={c.accentInk} size={52} />}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function Practice({ api, view, picks, username, landed, scrollRef, onScroll }: {
  api: PracticeApi;
  view: PracticeView;
  /** Rows of "Watch next": the user's own first shows, or samples. */
  picks: SampleShow[];
  username: string;
  /** Goes up when the saved poster reaches the Shows tab. */
  landed: number;
  scrollRef: React.RefObject<ScrollView | null>;
  onScroll: (y: number) => void;
}) {
  const { top } = useSafeAreaInsets();
  const { hub } = view;
  return (
    <Api.Provider value={api}>
      <ScrollView
        key={hub}
        ref={scrollRef}
        onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        scrollEnabled={api.guide}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: api.guide || hub === 'discover' ? 0 : top, paddingBottom: 140 }}
      >
        {hub === 'index' && <Shows view={view} picks={picks} />}
        {hub === 'movies' && <Movies />}
        {hub === 'discover' && <Discover />}
        {hub === 'profile' && <Profile username={username} />}
      </ScrollView>
      <TabBar hub={hub} landed={landed} />
    </Api.Provider>
  );
}

// Sizes are copied from the real hubs (app/(tabs)/*.tsx).
const styles = StyleSheet.create({
  over: { position: 'absolute' },
  dot: { position: 'absolute', top: -3, right: -3, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  fill: { flex: 1 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  heading: { fontSize: 32, fontWeight: '700', letterSpacing: -0.8 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  tabs: { marginHorizontal: 20, marginBottom: 12 },
  left: { left: 0, top: 0, bottom: 0, width: '50%' },
  right: { right: 0, top: 0, bottom: 0, width: '50%' },
  layout: { width: 36, height: 36, borderRadius: 11, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 14 },
  rows: { marginHorizontal: 14, gap: 8 },
  // A row brings its own 8 of space below; the gap takes over, so the light fits the card.
  showReal: { marginBottom: -8 },
  showPoster: { left: 8, top: 8, width: 56, height: 84 },
  showStrip: { left: 76, right: 68, bottom: 6, height: 34 },
  showTick: { right: 12, top: 28, width: 44, height: 44 },
  coming: { flexDirection: 'row', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 10, alignItems: 'center' },
  comingPoster: { width: 54, height: 80, borderRadius: 10 },
  comingText: { flex: 1, gap: 4 },
  comingTitle: { fontSize: 15, fontWeight: '700' },
  comingEpisode: { fontSize: 12 },
  comingWhen: { fontSize: 15, fontWeight: '700', marginTop: 2 },

  movieTabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginBottom: 12 },
  movieLayout: { width: 50, height: 50, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  moviePoster: { left: 8, top: 8, width: 51, height: 76 },
  movieStub: { right: 0, top: 0, width: 68, height: 92 },

  hero: { height: 400 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 42, borderRadius: 14, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth },
  searchText: { flex: 1, fontSize: 15, fontWeight: '500' },
  filter: { width: 42, height: 42, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  kinds: { flexDirection: 'row', marginHorizontal: 20, height: 50, padding: 2, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  kind: { height: 45, borderRadius: 11, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' },
  kindText: { fontSize: 16.5, fontWeight: '700', letterSpacing: -0.3 },
  heroText: { position: 'absolute', left: 20, right: 20, bottom: 12, gap: 12 },
  heroTitle: { color: '#FFFFFF', fontSize: 30, lineHeight: 34, fontWeight: '900', letterSpacing: -1 },
  heroButtons: { flexDirection: 'row', gap: 8 },
  heroButton: { minHeight: 48, paddingHorizontal: 24, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  heroButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  eye: { width: 48, paddingHorizontal: 0 },
  railTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5, paddingHorizontal: 20, marginTop: 12, marginBottom: 12 },
  rail: { flexDirection: 'row', gap: 12, paddingLeft: 16, overflow: 'hidden' },
  railPoster: { width: 130, height: 195, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  pressed: { transform: [{ scale: 0.95 }] },

  profile: { paddingHorizontal: 20, gap: 8 },
  profileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 },
  profileHeading: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  profileIcons: { flexDirection: 'row', gap: 6 },
  bareIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  person: { alignItems: 'center', gap: 8, marginBottom: 4 },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 32, fontWeight: '800' },
  username: { fontSize: 18, fontWeight: '700' },
  edit: { paddingHorizontal: 20, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  editText: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  stats: { flexDirection: 'row' },
  // Room for the dot, which the glass would cut off at its edge.
  statRoom: { flex: 1, margin: 5 },
  stat: { alignItems: 'center', gap: 2, paddingVertical: 9 },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, fontWeight: '600' },
  pockets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pocket: { flexBasis: '45%', flexGrow: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  linkText: { flex: 1, fontSize: 14, fontWeight: '600' },
  data: { flexDirection: 'row', gap: 8, height: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dataText: { fontSize: 14, fontWeight: '700' },

  tabSpots: { position: 'absolute', left: 20, right: 20, height: 64, flexDirection: 'row' },
  tabSpot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabCircle: { width: 52, height: 52 },
});
