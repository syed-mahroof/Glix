jest.mock('../lib/api', () => ({ api: { get: jest.fn() } }));
jest.mock('../lib/widgetStorage', () => ({ readWidgetSnapshot: jest.fn(), writeWidgetSnapshot: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../widgets/android/UpcomingWidget', () => ({ UpcomingWidget: () => null }));
jest.mock('../widgets/android/WatchlistWidget', () => ({ WatchlistWidget: () => null }));
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { api } from '../lib/api';
import { readWidgetSnapshot, writeWidgetSnapshot } from '../lib/widgetStorage';
import { widgetTaskHandler } from '../widgets/android/WidgetProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CHUNK_CHARS, writePersisted } from '../lib/persistStorage';
const payload = { watchlist: [], upcoming: [{ id: 100, title: 'Show', next_episode: 'S1 E1', air_date: '2026-10-12' }], syncedAt: '2026-10-01T00:00:00Z' };

beforeEach(() => {
  jest.clearAllMocks();
  (readWidgetSnapshot as jest.Mock).mockResolvedValue(payload);
});
function props(action: string, height: number) {
  return { widgetAction: action, widgetInfo: { widgetName: 'UpcomingWidget', height, width: 300, widgetId: 1 }, renderWidget: jest.fn() } as unknown as WidgetTaskHandlerProps;
}

it.each([140, 400])('renders saved content at height %i without opening the app or fetching', async (height) => {
  const task = props('WIDGET_RESIZED', height);
  await widgetTaskHandler(task);
  expect(task.renderWidget).toHaveBeenCalledTimes(1);
  expect((task.renderWidget as jest.Mock).mock.calls[0][0].dark.props.data).toEqual(payload);
  expect(api.get).not.toHaveBeenCalled();
});

it('paints the cache before a slow background request and retains it offline', async () => {
  let reject: (err: Error) => void = () => {};
  (api.get as jest.Mock).mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
  const task = props('WIDGET_UPDATE', 140);
  const work = widgetTaskHandler(task);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  expect(task.renderWidget).toHaveBeenCalled();
  reject(new Error('Offline'));
  await work;
  expect(task.renderWidget).toHaveBeenCalledTimes(1);
});

it('does not restore private content when logout occurs during a refresh', async () => {
  const cleared = { watchlist: [], upcoming: [], loggedOut: true, syncedAt: new Date().toISOString() };
  (readWidgetSnapshot as jest.Mock).mockResolvedValueOnce(payload).mockResolvedValueOnce(cleared);
  (api.get as jest.Mock).mockResolvedValue({ data: { to_watch: { results: [] }, up_to_date: { results: [] } } });
  const task = props('WIDGET_UPDATE', 140);
  await widgetTaskHandler(task);
  expect(writeWidgetSnapshot).not.toHaveBeenCalled();
  expect((task.renderWidget as jest.Mock).mock.calls.at(-1)[0].dark.props.data.loggedOut).toBe(true);
});

it('falls back to a chunked (oversized) persisted store when no snapshot exists', async () => {
  await AsyncStorage.clear();
  (readWidgetSnapshot as jest.Mock).mockResolvedValue(null);
  const entry = { id: 1, status: 'TO_WATCH', show: { tmdb_id: 7, title: 'Big Library Show', poster_path: null, episodes: [] } };
  const state = { watchlist: { to_watch: { results: [entry] }, up_to_date: { results: [] }, archived: { results: [] } }, pad: 'x'.repeat(CHUNK_CHARS + 1) };
  await writePersisted('watchtracker-store', JSON.stringify({ state, version: 1 }));
  const task = props('WIDGET_RESIZED', 140);
  await widgetTaskHandler(task);
  expect((task.renderWidget as jest.Mock).mock.calls[0][0].dark.props.data).toBeTruthy();
});
