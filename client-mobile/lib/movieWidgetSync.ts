import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import type { MovieWatchlistBuckets } from '../store/watchStore';
import { movieWidget } from '../widgets/android/MovieWatchlistWidget';
import { buildMovieWidgetData, writeMovieWidgetData, type MovieWidgetData } from './movieWidget';

interface MovieStore {
  getState: () => { movieWatchlist: MovieWatchlistBuckets };
  getInitialState: () => { movieWatchlist: MovieWatchlistBuckets };
  subscribe: (listener: (state: { movieWatchlist: MovieWatchlistBuckets }) => void) => unknown;
}

let store: MovieStore | null = null;
let signedOut = false;
let seen: MovieWatchlistBuckets | null = null;
let drawn = '';

async function show(data: MovieWidgetData): Promise<void> {
  await writeMovieWidgetData(data);
  // Does nothing when the widget is not placed, or not in this build.
  requestWidgetUpdate({
    widgetName: 'MovieWatchlistWidget',
    renderWidget: (info) => movieWidget(data, info),
    widgetNotFound: () => {},
  }).catch(() => {});
}

async function sync(movies: MovieWatchlistBuckets): Promise<void> {
  if (Platform.OS !== 'android' || movies === seen) return;
  seen = movies;
  try {
    const data = buildMovieWidgetData(movies.watch_next);
    // Several screens load this list again on every visit. Drawing the same
    // list again would download every poster again.
    const key = JSON.stringify([data.movies, data.total]);
    if (key === drawn) return;
    drawn = key;
    await show(data);
  } catch (error) {
    console.warn('Failed to sync the movie widget', error);
  }
}

/** Redraws the widget whenever the movie list in the store changes, whoever
 *  changes it, so none of the add, remove and tick functions know about it. */
export function followMovies(movieStore: MovieStore): void {
  store = movieStore;
  const initial = movieStore.getInitialState();
  movieStore.subscribe((state) => {
    // The sign-out ends by putting the first state back (lib/sessionReset.ts).
    if (state === initial) signedOut = false;
    // The first state's list means "not loaded", which is not "no movies".
    if (signedOut || state.movieWatchlist === initial.movieWatchlist) return;
    void sync(state.movieWatchlist);
  });
}

/** Sign-out: nothing of this account is drawn until the store is reset. */
export async function clearMovieWidget(): Promise<void> {
  signedOut = store !== null && store.getState() !== store.getInitialState();
  drawn = '';
  if (Platform.OS !== 'android') return;
  try {
    await show({ movies: [], total: 0, loggedOut: true, syncedAt: new Date().toISOString() });
  } catch (error) {
    console.warn('Failed to clear the movie widget', error);
  }
}
