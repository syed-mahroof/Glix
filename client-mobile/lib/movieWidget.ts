// What the Movie watchlist widget shows, and where it is saved. Apart from
// lib/widgetPayload.ts and lib/widgetStorage.ts on purpose: a fault here must
// not reach the Next up and Upcoming widgets.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MovieWatchlistItem } from '../store/watchStore';
import { todayLocalIso } from './dateFormat';

export const MOVIE_WIDGET_KEY = 'glix-movie-widget';
const CAP = 20;

export interface MovieWidgetItem {
  /** TMDB id, as in the app's /movie/[id] page. */
  id: number;
  title: string;
  poster_path: string | null;
  added_at: string;
  /** '' or 0 when unknown: the widget leaves those out. */
  year: string;
  genre: string;
  runtime: number;
  rating: string;
}

export interface MovieWidgetData {
  movies: MovieWidgetItem[];
  /** Every saved movie, also past the cap. */
  total: number;
  loggedOut?: boolean;
  syncedAt: string;
}

export function buildMovieWidgetData(watchNext: MovieWatchlistItem[], now: Date = new Date()): MovieWidgetData {
  // The server sorts by last change, so a new rating would move a movie up.
  const movies = [...watchNext]
    .sort((a, b) => (Date.parse(b.added_at) || 0) - (Date.parse(a.added_at) || 0) || b.id - a.id)
    .slice(0, CAP)
    .map(({ added_at, movie }) => ({
      id: movie.tmdb_id,
      title: movie.title,
      poster_path: movie.poster_path,
      added_at,
      year: movie.release_date?.slice(0, 4) ?? '',
      genre: movie.genres_string?.split(',')[0].trim() ?? '',
      runtime: movie.runtime_minutes || 0,
      rating: movie.vote_average > 0 ? movie.vote_average.toFixed(1) : '',
    }));
  return { movies, total: watchNext.length, syncedAt: now.toISOString() };
}

/** Worked out at every redraw, because "today" changes while the app is closed. */
export function movieGroup(addedAt: string, now: Date): 'Added today' | 'This week' | 'Earlier' {
  const added = Date.parse(addedAt);
  if (!added) return 'Earlier';
  const day = todayLocalIso(new Date(added));
  if (day >= todayLocalIso(now)) return 'Added today';
  return day >= todayLocalIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)) ? 'This week' : 'Earlier';
}

export const writeMovieWidgetData = (data: MovieWidgetData): Promise<void> =>
  AsyncStorage.setItem(MOVIE_WIDGET_KEY, JSON.stringify(data));

export async function readMovieWidgetData(): Promise<MovieWidgetData | null> {
  try {
    const value = JSON.parse((await AsyncStorage.getItem(MOVIE_WIDGET_KEY)) ?? 'null');
    return Array.isArray(value?.movies) && Number.isFinite(Date.parse(value.syncedAt)) ? value : null;
  } catch {
    return null;
  }
}
