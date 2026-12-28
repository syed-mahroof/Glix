jest.mock('../lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('react-native-android-widget', () => ({
  ...jest.requireActual('react-native-android-widget/lib/commonjs/widgets/FlexWidget'),
  ...jest.requireActual('react-native-android-widget/lib/commonjs/widgets/TextWidget'),
  ...jest.requireActual('react-native-android-widget/lib/commonjs/widgets/ImageWidget'),
  ...jest.requireActual('react-native-android-widget/lib/commonjs/widgets/ListWidget'),
  requestWidgetUpdate: jest.fn().mockResolvedValue(undefined),
}));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { api } from '../lib/api';
import { buildMovieWidgetData, MOVIE_WIDGET_KEY, readMovieWidgetData, writeMovieWidgetData } from '../lib/movieWidget';
import { flushPersist } from '../lib/persistStorage';
import { WIDGET_STORAGE_KEY, readWidgetSnapshot } from '../lib/widgetStorage';
import { useWatchStore, type MovieWatchlistItem } from '../store/watchStore';
import { movieWidget } from '../widgets/android/MovieWatchlistWidget';
import { widgetTaskHandler } from '../widgets/android/WidgetProvider';
const { buildWidgetTree } = jest.requireActual('react-native-android-widget/lib/commonjs/api/build-widget-tree');

const get = api.get as jest.Mock;
const update = requestWidgetUpdate as jest.Mock;
const FULL = { width: 364, height: 300 };
const SMALL = { width: 174, height: 190 };
const ago = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();
const saved = (id: number, title: string, added_at = ago(0), movie: object = {}) =>
  ({ id, added_at, updated_at: added_at, movie: { tmdb_id: id, title, poster_path: '/p.jpg', release_date: '2024-02-27', runtime_minutes: 167, genres_string: 'Drama', vote_average: 8.1, ...movie } }) as MovieWatchlistItem;
type Node = { type: string; props: any; children?: Node[] };
const walk = (n: Node): Node[] => [n, ...(n.children ?? []).flatMap(walk)];
const tree = (drawn: any): Node => buildWidgetTree(drawn.dark);
const texts = (n: Node) => walk(n).filter((x) => x.type === 'TextWidget' && x.props.text).map((x) => x.props.text);
const task = (action: string, size = FULL) =>
  ({ widgetAction: action, widgetInfo: { widgetName: 'MovieWatchlistWidget', widgetId: 9, ...size }, renderWidget: jest.fn() }) as unknown as WidgetTaskHandlerProps;
const lastDrawn = (t: WidgetTaskHandlerProps) => tree((t.renderWidget as jest.Mock).mock.calls.at(-1)[0]);
const settle = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

beforeEach(async () => { jest.clearAllMocks(); get.mockReset(); await AsyncStorage.clear(); });
// Or the store's delayed write fires into the next test file on this worker.
afterEach(() => flushPersist());

describe('drawing', () => {
  it('lists the newest first under its group, and a tap opens the movie', () => {
    const data = buildMovieWidgetData([saved(1, 'Old One', ago(24 * 40)), saved(2, 'New One')]);
    const out = tree(movieWidget(data, FULL));
    const said = texts(out);
    expect(said.slice(0, 4)).toEqual(['MOVIE WATCHLIST', '2 movies', 'Added today', 'New One']);
    expect(said).toContain('2024 · Drama');
    expect(said).toContain('★ 8.1');
    expect(said).not.toContain('This week');
    expect(said.indexOf('Earlier')).toBeLessThan(said.indexOf('Old One'));
    expect(walk(out).filter((n) => n.props.clickAction).map((n) => n.props.clickActionData?.uri)).toEqual(['watchtracker://movie/2', 'watchtracker://movie/1']);
  });

  it('leaves out what is not known, never a zero', () => {
    const bare = saved(1, 'Bare', ago(0), { poster_path: null, release_date: null, runtime_minutes: 0, genres_string: '', vote_average: 0 });
    for (const size of [FULL, SMALL]) {
      const out = tree(movieWidget(buildMovieWidgetData([bare]), size));
      expect(texts(out).join('|')).not.toMatch(/0|null|undefined|NaN|★|·/);
      expect(walk(out).some((n) => n.type === 'ImageWidget')).toBe(false);
    }
    expect(texts(tree(movieWidget(buildMovieWidgetData([bare]), FULL)))).toContain('1 movie');
  });

  it('writes whole hours and short films without an empty part', () => {
    const said = (runtime_minutes: number) => texts(tree(movieWidget(buildMovieWidgetData([saved(1, 'X', ago(0), { runtime_minutes, vote_average: 0 })]), FULL))).slice(5).join('');
    expect([said(120), said(45), said(167)]).toEqual(['2h', '45m', '2h47m']);
  });

  it('shows only the last added movie at 2 by 2', () => {
    const out = tree(movieWidget(buildMovieWidgetData([saved(1, 'Old One', ago(50)), saved(2, 'New One')]), SMALL));
    expect(texts(out)).toEqual(expect.arrayContaining(['Last added', 'New One']));
    expect(texts(out)).not.toContain('Old One');
    expect(out.props.clickActionData).toEqual({ uri: 'watchtracker://movie/2' });
  });

  it('says why it is empty', () => {
    const none = buildMovieWidgetData([]);
    expect(texts(tree(movieWidget(null, FULL))).join()).toContain('Open Glix to sync your movies.');
    expect(texts(tree(movieWidget({ ...none, loggedOut: true }, FULL))).join()).toContain('Log in to see your movies.');
    expect(texts(tree(movieWidget(none, SMALL))).join()).toContain('No movies saved yet.');
  });
});

describe('with the app closed', () => {
  it('redraws a resize from saved data without the network', async () => {
    await writeMovieWidgetData(buildMovieWidgetData([saved(2, 'Kept')]));
    const t = task('WIDGET_RESIZED', SMALL);
    await widgetTaskHandler(t);
    expect(texts(lastDrawn(t))).toContain('Kept');
    expect(get).not.toHaveBeenCalled();
  });

  it('fetches only the movies, saves them and draws them', async () => {
    get.mockResolvedValue({ data: { watch_next: [saved(5, 'Fresh')], watched: [] } });
    const t = task('WIDGET_UPDATE');
    await widgetTaskHandler(t);
    expect(get.mock.calls.map((c) => c[0])).toEqual(['/movies/watchlist/']);
    expect(texts(lastDrawn(t))).toContain('Fresh');
    expect((await readMovieWidgetData())?.movies[0].title).toBe('Fresh');
    expect(await AsyncStorage.getItem(WIDGET_STORAGE_KEY)).toBeNull();
  });

  it('keeps the saved list when the network fails', async () => {
    await writeMovieWidgetData(buildMovieWidgetData([saved(2, 'Kept')]));
    get.mockRejectedValue(new Error('Offline'));
    const t = task('WIDGET_UPDATE');
    await widgetTaskHandler(t);
    expect(texts(lastDrawn(t))).toContain('Kept');
    expect((await readMovieWidgetData())?.movies[0].title).toBe('Kept');
  });

  it('never brings titles back after a sign-out during the request', async () => {
    await writeMovieWidgetData(buildMovieWidgetData([saved(2, 'Private')]));
    get.mockImplementation(async () => {
      await writeMovieWidgetData({ movies: [], total: 0, loggedOut: true, syncedAt: new Date().toISOString() });
      return { data: { watch_next: [saved(2, 'Private')], watched: [] } };
    });
    const t = task('WIDGET_UPDATE');
    await widgetTaskHandler(t);
    expect(texts(lastDrawn(t)).join()).toContain('Log in');
    expect((await readMovieWidgetData())?.loggedOut).toBe(true);
    get.mockClear();
    await widgetTaskHandler(task('WIDGET_UPDATE'));
    expect(get).not.toHaveBeenCalled();
  });
});

describe('from the open app', () => {
  const os = Platform.OS;
  const setOS = (value: string) => Object.defineProperty(Platform, 'OS', { value, configurable: true });
  const movieDraws = () => update.mock.calls.filter((c) => c[0].widgetName === 'MovieWatchlistWidget');
  beforeEach(() => { useWatchStore.setState(useWatchStore.getInitialState(), true); setOS('android'); });
  afterEach(() => setOS(os));
  const signIn = async () => {
    get.mockResolvedValue({ data: useWatchStore.getState().watchlist });
    await useWatchStore.getState().fetchWatchlist();
  };

  it('follows a load, an added movie and a removed one, and ignores the same list again', async () => {
    await signIn();
    expect(movieDraws()).toHaveLength(0);
    const list = { watch_next: [saved(1, 'First', ago(5))], watched: [] };
    get.mockResolvedValue({ data: list });
    await useWatchStore.getState().fetchMovieWatchlist(); await settle();
    expect((await readMovieWidgetData())?.movies.map((m) => m.title)).toEqual(['First']);
    get.mockResolvedValue({ data: JSON.parse(JSON.stringify(list)) });
    await useWatchStore.getState().fetchMovieWatchlist(); await settle();
    expect(movieDraws()).toHaveLength(1);
    (api.post as jest.Mock).mockResolvedValue({ data: saved(2, 'Second') });
    await useWatchStore.getState().addMovieToWatchlist(2); await settle();
    expect((await readMovieWidgetData())?.movies.map((m) => m.title)).toEqual(['Second', 'First']);
    useWatchStore.setState({ movieWatchlist: { watch_next: [], watched: [] } }); await settle();
    expect((await readMovieWidgetData())?.total).toBe(0);
    expect(movieDraws()).toHaveLength(3);
  });

  it('shows the signed-out message until the next account has its own movies', async () => {
    await signIn();
    useWatchStore.setState({ movieWatchlist: { watch_next: [saved(1, 'Private')], watched: [] } }); await settle();
    await useWatchStore.getState().clearWidgetData();
    // A movie request that ends between the clean-up and the reset.
    useWatchStore.setState({ movieWatchlist: { watch_next: [saved(1, 'Private')], watched: [] } }); await settle();
    expect(await readMovieWidgetData()).toMatchObject({ movies: [], loggedOut: true });
    useWatchStore.setState(useWatchStore.getInitialState(), true);
    await signIn(); await settle();
    expect((await readMovieWidgetData())?.loggedOut).toBe(true);
    // The same account signs in again: the same list has to be drawn anew.
    useWatchStore.setState({ movieWatchlist: { watch_next: [saved(1, 'Private')], watched: [] } }); await settle();
    expect((await readMovieWidgetData())?.movies).toHaveLength(1);
  });

  it('draws movies that arrived before the shows after a new sign-in', async () => {
    await useWatchStore.getState().clearWidgetData();
    useWatchStore.setState(useWatchStore.getInitialState(), true);
    useWatchStore.setState({ movieWatchlist: { watch_next: [saved(3, 'Early')], watched: [] } }); await settle();
    expect((await readMovieWidgetData())?.movies[0]?.title).toBe('Early');
  });

  it('cannot stop the other widgets when it fails', async () => {
    const setItem = AsyncStorage.setItem as jest.Mock;
    const real = setItem.getMockImplementation()!;
    setItem.mockImplementation((key: string, value: string) => (key === MOVIE_WIDGET_KEY ? Promise.reject(new Error('full')) : real(key, value)));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await signIn();
      expect(() => useWatchStore.setState({ movieWatchlist: [{ id: 1 }] as any })).not.toThrow();
      await useWatchStore.getState().clearWidgetData();
      expect((await readWidgetSnapshot())?.loggedOut).toBe(true);
      expect(update.mock.calls.slice(-2).map((c) => c[0].widgetName)).toEqual(['WatchlistWidget', 'UpcomingWidget']);
      expect(warn).toHaveBeenCalledTimes(2);
    } finally { setItem.mockImplementation(real); warn.mockRestore(); }
  });

  it('does nothing on an iPhone', async () => {
    setOS('ios');
    useWatchStore.setState({ movieWatchlist: { watch_next: [saved(1, 'X')], watched: [] } }); await settle();
    expect(await AsyncStorage.getItem(MOVIE_WIDGET_KEY)).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});
