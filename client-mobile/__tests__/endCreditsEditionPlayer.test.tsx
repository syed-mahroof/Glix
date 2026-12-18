import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import type { YearReview } from '../store/watchStore';

const mockStory = jest.fn();
jest.mock('../components/EndCreditsStory', () => { const { Text: T } = require('react-native'); return (p: any) => { mockStory(p); return <T>LEGACY STORY</T>; }; });
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('lucide-react-native', () => ({ Film: () => null, X: () => null }));
jest.mock('../components/PressableScale', () => require('react-native').Pressable);
jest.mock('../components/ErrorState', () => () => null);
jest.mock('../lib/theme', () => ({ useAppTheme: () => ({ theme: { colors: { bg: '#000', textPrimary: '#fff', textSecondary: '#aaa', accentInk: '#0ff' } } }) }));
const mockHook = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => mockParams }));
const mockRelease = jest.fn();
jest.mock('../lib/useEndCredits', () => ({ useEndCreditsReview: (y: number | null) => mockHook(y), hasCredits: () => true, releaseEndCreditsYear: (y: number) => mockRelease(y) }));
const mockFetchTheater = jest.fn();
jest.mock('../store/listsStore', () => ({ useListsStore: (sel: any) => sel({ theaterByYear: {}, fetchTheater: mockFetchTheater }) }));

import EditionPlayer, { EDITION_COMPONENTS } from '../components/endCredits/EditionPlayer';
import EndCreditsScreen from '../app/end-credits';
import { SAMPLE_REVIEW } from '../fixtures/endCreditsSample';
import { editionFor, type Edition } from '../lib/endCredits';

const review = SAMPLE_REVIEW as YearReview;
const noop = () => {};
const Stub = React.lazy(async () => ({ default: (p: any) => <Text>{`STUB vol ${p.vol} look ${p.look}`}</Text> }));
const base = { review, onClose: noop, onBreakdown: noop };

it('year 2026 renders the legacy story', async () => {
  await render(<EditionPlayer {...base} year={2026} />);
  expect(screen.getByText('LEGACY STORY')).toBeTruthy();
});
it('year 2027 with an empty registry renders the legacy story', async () => {
  await render(<EditionPlayer {...base} year={2027} components={{}} />);
  expect(screen.getByText('LEGACY STORY')).toBeTruthy();
});
it('renders a registered edition with vol and look', async () => {
  await render(<EditionPlayer {...base} year={2027} components={{ [editionFor(2027)]: Stub }} />);
  expect(await screen.findByText('STUB vol 1 look 0')).toBeTruthy();
});
it('year 2039 gets look 2', async () => {
  await render(<EditionPlayer {...base} year={2039} components={{ [editionFor(2039)]: Stub }} />);
  expect(await screen.findByText(/look 2/)).toBeTruthy();
});
it('override picks edition and look', async () => {
  await render(<EditionPlayer {...base} year={2026} override={{ edition: 'terrain', look: 1 }} components={{ terrain: Stub }} />);
  expect(await screen.findByText('STUB vol 1 look 1')).toBeTruthy();
});
it('passes the review tint (accent_color, else the #1 show fallback)', async () => {
  const Tinted = React.lazy(async () => ({ default: (p: any) => <Text>{`TINT ${p.tint}`}</Text> }));
  await render(<EditionPlayer {...base} year={2027} review={{ ...base.review, accent_color: '#123456' }} components={{ [editionFor(2027)]: Tinted }} />);
  expect(await screen.findByText('TINT #123456')).toBeTruthy();
});
describe('edition modules stay lazy', () => {
  const fs = require('fs');
  const path = require('path');
  const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8') as string;
  const files = ['components/endCredits/EditionPlayer.tsx', 'app/end-credits.tsx', 'components/endCredits/EditionChrome.tsx',
    'components/endCredits/shells/TapStoryShell.tsx', 'components/endCredits/shells/PagerShell.tsx', 'components/endCredits/shells/ScrollShell.tsx'];
  const names = 'terrain|mixtape|rollcredits|marquee|channel|aurora';
  const staticImport = new RegExp(String.raw`^import[^\n]* from ['"][^'"]*(endCredits/|\./)(${names})/`, 'm');
  it.each(files)('%s has no static edition import and no Skia', (f) => {
    const src = read(f);
    expect(src).not.toMatch(staticImport);
    expect(src).not.toContain('@shopify/react-native-skia');
  });
  it('every edition import in EditionPlayer is wrapped in React.lazy', () => {
    const src = read(files[0]);
    const all = src.match(new RegExp(String.raw`import\(['"]\./(${names})/`, 'g')) ?? [];
    const lazy = src.match(new RegExp(String.raw`lazy\(\s*\(\)\s*=>\s*import\(['"]\./(${names})/`, 'g')) ?? [];
    expect(lazy.length).toBe(all.length);
  });
});

describe('route', () => {
  beforeEach(() => { mockFetchTheater.mockClear(); mockRelease.mockClear(); mockHook.mockReset(); mockHook.mockReturnValue({ review: null, error: null, retry: jest.fn() }); });
  afterEach(() => jest.useRealTimers());
  it('a locked year shows the lock line and fetches nothing', async () => {
    jest.useFakeTimers({ now: new Date(2027, 6, 1) });
    mockParams = { year: '2027' };
    await render(<EndCreditsScreen />);
    expect(screen.getByText('Your 2027 End Credits arrive Dec 1')).toBeTruthy();
    expect(mockHook).toHaveBeenCalledWith(null);
    expect(mockHook).not.toHaveBeenCalledWith(2027);
    expect(mockFetchTheater).not.toHaveBeenCalled();
  });
  it('preview override bypasses the lock; sample skips the fetch', async () => {
    jest.useFakeTimers({ now: new Date(2027, 6, 1) });
    mockParams = { year: '2027', sample: '1' };
    // jest can't run the registry's dynamic import(), so stub the registered edition; stays valid as editions get registered.
    const edition = editionFor(2027) as Edition, real = EDITION_COMPONENTS[edition];
    EDITION_COMPONENTS[edition] = React.lazy(async () => ({ default: () => <Text>EDITION STUB</Text> }));
    try {
      await render(<EndCreditsScreen />);
      expect(await screen.findByText('EDITION STUB')).toBeTruthy();
    } finally { EDITION_COMPONENTS[edition] = real; }
    expect(mockHook).toHaveBeenCalledWith(null);
  });
  it('an unlocked year fetches as before', async () => {
    jest.useFakeTimers({ now: new Date(2027, 6, 1) });
    mockParams = { year: '2026' };
    await render(<EndCreditsScreen />);
    expect(mockHook).toHaveBeenCalledWith(2026);
    expect(mockFetchTheater).toHaveBeenCalledWith(2026);
  });
  it('closing out of season releases the review cache; in season it keeps it', async () => {
    jest.useFakeTimers({ now: new Date(2027, 6, 1) });
    mockParams = { year: '2026' };
    const out = await render(<EndCreditsScreen />);
    await out.unmount();
    expect(mockRelease).toHaveBeenCalledWith(2026);
    mockRelease.mockClear();
    jest.setSystemTime(new Date(2027, 11, 20));
    mockParams = { year: '2027' };
    const inn = await render(<EndCreditsScreen />);
    await inn.unmount();
    expect(mockRelease).not.toHaveBeenCalled();
  });
});
