import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { api } from '../../lib/api';
import { buildMovieWidgetData, readMovieWidgetData, writeMovieWidgetData, type MovieWidgetData } from '../../lib/movieWidget';
import type { MovieWatchlistBuckets } from '../../store/watchStore';
import { movieWidget } from './MovieWatchlistWidget';

// As for the other widgets: well under the 30 seconds Android gives this task.
const TIMEOUT_MS = 15000;

/** Redraws the Movie watchlist widget with the app closed. Same rules as the
 *  other widgets (WidgetProvider.tsx): saved data first, then the network. */
export async function movieWidgetTask({ widgetAction, widgetInfo, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  const draw = (data: MovieWidgetData | null) => renderWidget(movieWidget(data, widgetInfo));
  const startedAt = Date.now();
  const saved = await readMovieWidgetData();
  draw(saved);
  if (saved?.loggedOut || (widgetAction !== 'WIDGET_UPDATE' && widgetAction !== 'WIDGET_ADDED')) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let fresh: MovieWidgetData;
  try {
    const { data } = await api.get<MovieWatchlistBuckets>('/movies/watchlist/', { signal: controller.signal, timeout: TIMEOUT_MS });
    fresh = buildMovieWidgetData(data.watch_next);
  } catch {
    return; // The saved list is already on screen.
  } finally {
    clearTimeout(timer);
  }
  // A change or a sign-out in the open app during the request is newer.
  const latest = await readMovieWidgetData();
  if (latest && (latest.loggedOut || Date.parse(latest.syncedAt) > startedAt)) return draw(latest);
  await writeMovieWidgetData(fresh);
  draw(fresh);
}
