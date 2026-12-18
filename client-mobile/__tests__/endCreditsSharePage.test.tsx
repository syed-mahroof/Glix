import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.resolve('file://x.png')), releaseCapture: jest.fn() }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('expo-blur', () => ({ BlurView: require('react-native').View }));
jest.mock('lucide-react-native', () => ({ X: () => null, Share2: () => null, Pause: () => null, Play: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/endCredits/terrain/TerrainCanvas', () => ({ TerrainCanvas: () => null }));

import { captureRef } from 'react-native-view-shot';
import { AuroraArt } from '../components/endCredits/aurora/AuroraShare';
import { AuCtx, PALS as AU } from '../components/endCredits/aurora/auroraUi';
import { ChannelArt } from '../components/endCredits/channel/ChannelShare';
import { ChCtx, palFor as chPal } from '../components/endCredits/channel/channelUi';
import { MarqueeArt } from '../components/endCredits/marquee/MarqueeShare';
import { MqCtx, palFor as mqPal } from '../components/endCredits/marquee/marqueeUi';
import { MixtapeArt } from '../components/endCredits/mixtape/MixtapeShare';
import { blockFor, MxCtx } from '../components/endCredits/mixtape/mixtapeUi';
import { RollArt } from '../components/endCredits/rollcredits/RollShare';
import { PALS as RC, RcCtx } from '../components/endCredits/rollcredits/rollUi';
import { Art, nameFit, ShareCtx, ShareStage, useEditionShare } from '../components/endCredits/shareKit';
import { TerrainArt } from '../components/endCredits/terrain/TerrainShare';
import { palFor as tePal } from '../components/endCredits/terrain/terrainUi';
import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { topTitles } from '../lib/endCreditsFacts';
import type { YearReview } from '../store/watchStore';

type Look = 0 | 1 | 2;
const tint = '#3a6ea5', base = { active: true, reduce: true };
const ART: Record<string, (r: YearReview, look: Look) => React.ReactElement> = {
  terrain: (r, look) => <TerrainArt r={r} look={look} pal={tePal(look)} />,
  mixtape: (r, look) => <MxCtx.Provider value={{ ...base, look, block: blockFor(look, 'finale') }}><MixtapeArt r={r} /></MxCtx.Provider>,
  rollcredits: (r, look) => <RcCtx.Provider value={{ ...base, look, tint, pal: RC[look], say: () => {} }}><RollArt r={r} /></RcCtx.Provider>,
  marquee: (r, look) => <MqCtx.Provider value={{ ...base, look, pal: mqPal(look) }}><MarqueeArt r={r} /></MqCtx.Provider>,
  channel: (r, look) => <ChCtx.Provider value={{ ...base, look, pal: chPal(look), year: r.year }}><ChannelArt r={r} /></ChCtx.Provider>,
  aurora: (r, look) => <AuCtx.Provider value={{ ...base, look, tint, pal: AU[look] }}><AuroraArt r={r} /></AuCtx.Provider>,
};
const hidden = { includeHiddenElements: true };
let share: ReturnType<typeof useEditionShare>;
function Page({ r, children }: { r: YearReview; children: React.ReactNode }) {
  share = useEditionShare(r.year, 'VOL. 1 · LOOK', tint);
  return <ShareCtx.Provider value={share}><ShareStage r={r} top={60} bottom={100}>{children}</ShareStage><Text>{share.error ?? ''}</Text></ShareCtx.Provider>;
}
const FIVE: YearReview = { ...SAMPLE_REVIEW, top_shows: [1, 2, 3, 4, 5].map((i) => ({ tmdb_id: i, title: `Show ${i}`, poster_path: `/s${i}.jpg`, episodes_watched: 9, media_type: 'tv' })) };
const said = () => screen.getAllByText(/./, hidden).map((n) => [n.props.children].flat(9).join(''));
const loadAll = () => act(async () => { screen.getAllByTestId('share-poster', hidden).forEach((p) => fireEvent(p, 'load')); });

describe.each(Object.keys(ART))('%s', (edition) => {
  it.each([0, 1, 2] as Look[])('look %i names and shows the five top titles, with the label and GLIX on it', async (look) => {
    await render(<Page r={FIVE}>{ART[edition](FIVE, look)}</Page>);
    const words = said().join('|').toUpperCase();
    for (let i = 1; i <= 5; i++) expect(words).toContain(`SHOW ${i}`);
    expect(words).toContain('VOL. 1 · LOOK');
    expect(words).toContain(`GLIX  ${FIVE.year}`);
    const posters = screen.getAllByTestId('share-poster', hidden).map((p) => p.props.source.uri).join();
    for (let i = 1; i <= (edition === 'marquee' ? 3 : 5); i++) expect(posters).toContain(`/s${i}.jpg`);
  });
  it('worst case and an empty year: no undefined, null or NaN, nothing under 8 pt, text never scaled', async () => {
    for (const r of [WORST_CASE_REVIEW, { ...SAMPLE_REVIEW, top_shows: [], most_watched_show: null, top_movies: [], watched_movies: [], watched_shows: [], unique_shows: 0, unique_movies: 0, movies_watched: 0, hours_watched: 0 } as YearReview]) {
      const view = await render(<Page r={r}>{ART[edition](r, 0)}</Page>);
      expect(said().join('|')).not.toMatch(/undefined|null|NaN/);
      for (const n of screen.getAllByText(/./, hidden)) {
        expect(StyleSheet.flatten(n.props.style).fontSize).toBeGreaterThanOrEqual(8);
        expect(n.props.allowFontScaling).toBe(false);
      }
      await view.unmount();
    }
  });
});

describe('sharing', () => {
  beforeEach(() => { jest.useFakeTimers(); (captureRef as jest.Mock).mockClear(); });
  afterEach(() => jest.useRealTimers());
  const go = async (ms: number) => { for (let i = 0; i < ms / 100; i++) await act(async () => { jest.advanceTimersByTime(100); }); };
  it('waits for every poster, then captures the picture on the page at 1080 x 1920', async () => {
    await render(<Page r={FIVE}>{ART.aurora(FIVE, 0)}</Page>);
    await act(async () => { void share.share(); });
    await go(1000);
    expect(captureRef).not.toHaveBeenCalled();
    await loadAll();
    await go(300);
    expect(captureRef).toHaveBeenCalledTimes(1);
    expect((captureRef as jest.Mock).mock.calls[0][1]).toMatchObject({ width: 1080, height: 1920 });
  });
  it('a poster that never loads holds the share for about 4 s, not forever; one that fails becomes a title tile', async () => {
    await render(<Page r={FIVE}>{ART.aurora(FIVE, 0)}</Page>);
    await act(async () => { fireEvent(screen.getAllByTestId('share-poster', hidden)[0], 'error'); });
    expect(screen.getAllByTestId('share-poster', hidden)).toHaveLength(4);
    expect(screen.getAllByText('Show 1', hidden)).toHaveLength(2); // in the list and on its tile
    await act(async () => { void share.share(); });
    await go(4500);
    expect(captureRef).toHaveBeenCalledTimes(1);
  });
});

it('a screen reader hears one picture with its titles and totals', async () => {
  await render(<Page r={FIVE}>{ART.aurora(FIVE, 0)}</Page>);
  const label = screen.getByTestId('share-stage').props.accessibilityLabel as string;
  for (const t of topTitles(FIVE)) expect(label).toContain(t.title);
  expect(label).toContain('hours');
});

it('a title tile on a light personal colour uses dark text', async () => {
  const poster = { tmdb_id: 1, title: 'Show 1', poster_path: null, episodes_watched: 1, media_type: 'tv' as const };
  const t = { ...topTitles({ ...FIVE, top_shows: [poster], watched_shows: [] })[0] };
  await render(<><Art t={t} w={100} tile={{ bg: '#ffe9a8' }} /><Art t={{ ...t, title: 'Dark' }} w={100} tile={{ bg: '#1b2a4a' }} /></>);
  expect(StyleSheet.flatten(screen.getByText('Show 1').props.style).color).toBe('#111111');
  expect(StyleSheet.flatten(screen.getByText('Dark').props.style).color).toBe('#ffffff');
});

it('a long name gets smaller, then two lines; a short one keeps its size; Japanese counts as wide', () => {
  expect(nameFit('Severance', 200, 15, 12, 0.54)).toEqual({ size: 15, lines: 1 });
  expect(nameFit('The Lord of the Rings: The Rings', 200, 15, 11, 0.54)).toEqual({ size: 11.5, lines: 1 });
  expect(nameFit('The Lord of the Rings: The Rings of Power', 200, 15, 12, 0.54)).toEqual({ size: 12, lines: 2 });
  expect(nameFit('The Lord of the Rings: The Rings of Power', 200, 20, 12, 0.54, 18)).toEqual({ size: 15, lines: 2 }); // room to spare
  expect(nameFit('進撃の巨人進撃の巨人進撃の巨人', 160, 15, 12, 0.54).lines).toBe(2);
});
