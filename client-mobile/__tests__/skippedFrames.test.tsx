// A slow phone can freeze through a whole animation, or stretch it so far that
// the next tap lands in the middle. Neither may leave the screen wrong: every
// case here ends visible, usable, and on what the user asked for last.
let mockName = 'dark';
const mockSetPreference = jest.fn((next: string) => { mockName = next; });
jest.mock('../lib/theme', () => {
  const actual = jest.requireActual('../lib/theme');
  return { ...actual, useAppTheme: () => ({ theme: actual.themes.dark, name: mockName, setPreference: mockSetPreference }) };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
jest.mock('../components/QuickPeek', () => ({ useQuickPeek: () => ({}) }));
jest.mock('../lib/useCardHighlight', () => ({ useCardHighlight: () => ({ highlighted: false, highlightProps: {} }), highlightStyles: {} }));
jest.mock('../store/libraryPosters', () => ({ useLibraryPoster: (_k: string, _id: number, p: string | null) => p }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => require('react-native').View }));
jest.mock('../components/ArtworkWash', () => () => null);
jest.mock('../components/EndCreditsShareImage', () => ({ __esModule: true, default: () => null, SHARE_H: 1, SHARE_W: 1 }));
jest.mock('../components/EndCreditsBanner', () => ({ PosterWall: () => null, yearPosters: () => [] }));
jest.mock('../components/LanguageFilterModal', () => ({ languageDisplayName: (l: string) => l }));

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import CascadeModal from '../components/CascadeModal';
import CinematicLift from '../components/CinematicLift';
import CompletionCelebration from '../components/CompletionCelebration';
import EndCreditsStory from '../components/EndCreditsStory';
import MoviePosterCard from '../components/MoviePosterCard';
import Snackbar from '../components/Snackbar';
import ThemeRevealHost, { revealTheme } from '../components/ThemeReveal';

type Node = { parent: Node | null; props: { style?: unknown; jestAnimatedStyle?: { value: object } } };
type Style = { opacity?: number; transform?: { translateY?: number }[] };
let now = 1000;
let clock: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  clock = jest.spyOn(performance, 'now').mockImplementation(() => now);
  mockName = 'dark';
  mockSetPreference.mockClear();
});
afterEach(() => { clock.mockRestore(); jest.useRealTimers(); });

/** Time passes with frames drawn. */
const run = (ms: number) => act(() => { for (let t = 0; t < ms; t += 16) { now += 16; jest.advanceTimersByTime(16); } });
/** The phone freezes: the clock moves on, no frame is drawn in between. */
const freeze = (ms: number) => act(() => { now += ms; jest.advanceTimersByTime(64); });

/** What is really drawn: opacity and vertical offset, through every parent. */
function drawn(el: unknown) {
  let opacity = 1;
  let offset = 0;
  for (let n = el as Node | null; n; n = n.parent) {
    const own = (StyleSheet.flatten(n.props.style as never) ?? {}) as Style;
    const style: Style = { ...own, ...n.props.jestAnimatedStyle?.value };
    opacity *= style.opacity ?? 1;
    offset += style.transform?.find((t) => 'translateY' in t)?.translateY ?? 0;
  }
  return { opacity, offset };
}

describe('content is visible after a frozen entrance', () => {
  const noop = () => {};
  it.each([
    ['snackbar', <Snackbar key="s" visible message="Saved" onDismiss={noop} />, 'Saved'],
    ['cascade question', <CascadeModal key="c" visible showTitle="Show" episodeLabel="E3" previousCount={2} onConfirm={noop} onCancel={noop} onDismiss={noop} />, 'Mark previous episodes?'],
    ['series complete', <CompletionCelebration key="d" visible title="Show" posterPath={null} onDismiss={noop} />, 'Series Complete!'],
    ['quick peek', <CinematicLift key="l" origin={{ x: 100, y: 100 } as never} title="Film" posterPath={null} onClose={noop}>{() => <Text>Actions</Text>}</CinematicLift>, 'Actions'],
  ])('%s', async (_name, element, text) => {
    await render(element);
    const start = drawn(screen.getByText(text));
    expect(start.opacity === 0 || start.offset > 300).toBe(true);
    await freeze(3000);
    // A spring moves at most 64 ms per frame, so after a freeze it still needs frames.
    await run(900);
    const end = drawn(screen.getByText(text));
    expect(end.opacity).toBeCloseTo(1);
    expect(end.offset).toBeCloseTo(0);
  });
});

it('tears the stub off a grid ticket before the poster leaves', async () => {
  await render(<MoviePosterCard movieId={1} title="Orbit" posterPath={null} runtime="2h" checkmark={{ isWatched: false, onPress: jest.fn() }} />);
  const stub = () => drawn(screen.getByRole('checkbox'));
  const poster = () => drawn(screen.getByText('Orbit', { includeHiddenElements: true }));
  await fireEvent.press(screen.getByRole('checkbox'), { stopPropagation() {} });
  await run(440);
  expect(stub().offset).toBeGreaterThan(15); // it falls, not a 5 px nudge
  expect(stub().opacity).toBeLessThan(0.8);
  expect(poster()).toEqual({ opacity: 1, offset: 0 });
});

it('brings a poster back when its tick was refused', async () => {
  const refused = jest.fn();
  await render(<MoviePosterCard movieId={1} title="Orbit" posterPath={null} runtime="2h" checkmark={{ isWatched: false, onPress: refused }} />);
  const tap = () => fireEvent.press(screen.getByRole('checkbox'), { stopPropagation() {} });
  await tap();
  await run(700);
  expect(refused).toHaveBeenCalledTimes(1);
  expect(drawn(screen.getByRole('checkbox')).opacity).toBeCloseTo(0);
  await run(1200);
  expect(drawn(screen.getByRole('checkbox')).opacity).toBeCloseTo(1);
  await tap();
  await run(700);
  expect(refused).toHaveBeenCalledTimes(2);
});

it('keeps the theme tapped last when the first reveal is still growing', async () => {
  await render(<ThemeRevealHost />);
  await act(() => revealTheme('light', { x: 50, y: 50 }, jest.fn()));
  await run(100);
  await act(() => revealTheme('dark', { x: 50, y: 90 }, jest.fn()));
  await run(2000);
  expect(mockSetPreference).toHaveBeenLastCalledWith('dark');
  expect(screen.toJSON()).toBeNull();
});

it('moves the End Credits story on after a hold that began before the first frame', async () => {
  const review = { year: 2025, hours_watched: 214, episodes_watched: 300, movies_watched: 10, shows_finished: 2, watched_shows: [], watched_movies: [], top_shows: [], top_genres: [], genres: [], months: [] };
  await render(<EndCreditsStory review={review as never} theater={undefined} onClose={jest.fn()} onBreakdown={jest.fn()} />);
  const next = () => screen.getByLabelText('Next card', { includeHiddenElements: true });
  await fireEvent(next(), 'longPress');
  await fireEvent(next(), 'pressOut');
  expect(screen.getByText('End Credits')).toBeTruthy();
  await run(7000);
  expect(screen.queryByText('End Credits')).toBeNull();
});
