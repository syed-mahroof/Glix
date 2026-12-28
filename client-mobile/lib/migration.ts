// client-mobile/lib/migration.ts
//
// TV Time Data Import & Glix Export utility.
// Import: reads a TV Time JSON file (Refract extension format), parses and
//         maps it, then sends it to /api/import/tvtime/.
// Export: serializes the Zustand store into two clean JSON files (shows,
//         movies — mirroring the TV Time import's own two-file shape) and
//         shares each via the native share sheet in turn.

import axios from 'axios';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';

import { api } from './api';
import { retryAfterMs } from './errors';
import { useWatchStore } from '../store/watchStore';

// ─── TV Time JSON Shape (Refract export format) ──────────────────────────────

// The real Refract GDPR export nests episode/season indices under
// `number`; some samples in the wild (and this repo's own
// test-tvtime-import.json fixture) use `season_number`/`episode_number`
// instead. Both spellings are accepted — reading only the latter meant
// every season and episode of a real export resolved to `undefined`,
// which the backend then defaulted to 0, matching no episode at all.
interface TVTimeEpisode {
  number?: number;
  episode_number?: number;
  is_watched?: boolean;
  watched_at?: string | null;
}

interface TVTimeSeason {
  number?: number;
  season_number?: number;
  episodes?: TVTimeEpisode[];
}

interface TVTimeShow {
  title: string;
  id?: { tvdb?: string | number | null; imdb?: string | null };
  seasons?: TVTimeSeason[];
  is_watched?: boolean; // sometimes present on shows
}

interface TVTimeMovie {
  title: string;
  id?: { tvdb?: string | number | null; imdb?: string | null };
  is_watched?: boolean;
  watched_at?: string | null;
}

interface ParsedTVTimeFile {
  shows?: TVTimeShow[];
  movies?: TVTimeMovie[];
  // The Refract tool sometimes exports a flat array at top level
  [key: string]: unknown;
}

// ─── Import Result ────────────────────────────────────────────────────────────

export type ImportJobStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED';

/**
 * Live progress + final result of one import run. The backend resolves
 * every entry against TMDB (~1,100 sequential calls for a full series
 * export), so the POST only enqueues — this is what polling returns.
 */
export interface ImportResult {
  id: string;
  status: ImportJobStatus;
  total: number;
  processed: number;
  progress: number; // 0..1, ready for ProgressRing
  shows_imported: number;
  shows_skipped: number;
  movies_imported: number;
  movies_skipped: number;
  episodes_marked: number;
  errors: string[];
  detail: string;
  created_at: string;
  finished_at: string | null;
}

/** What POST /import/tvtime/ returns now: a handle, not a result. */
interface ImportJobHandle {
  job_id: string;
  total: number;
  status: ImportJobStatus;
}

// ─── Normalise Functions ──────────────────────────────────────────────────────

/**
 * Normalises the raw Refract JSON into a canonical shape accepted by our
 * backend endpoint. The Refract tool produces two separate files:
 *   - tvtime-series-YYYY-MM-DD.json  → array of show objects
 *   - tvtime-movies-YYYY-MM-DD.json  → array of movie objects
 *
 * We support both as well as a combined `{ shows, movies }` object.
 */
function normaliseTVTimePayload(raw: ParsedTVTimeFile): {
  shows: TVTimeShow[];
  movies: TVTimeMovie[];
} {
  // Combined shape: { shows: [...], movies: [...] }
  if (raw.shows || raw.movies) {
    return {
      shows: Array.isArray(raw.shows) ? raw.shows : [],
      movies: Array.isArray(raw.movies) ? raw.movies : [],
    };
  }

  // Flat array — try to detect if it's shows or movies based on the first item
  if (Array.isArray(raw)) {
    const arr = raw as (TVTimeShow | TVTimeMovie)[];
    if (arr.length === 0) return { shows: [], movies: [] };
    const firstItem = arr[0] as TVTimeShow;
    const hasSeasons = firstItem && 'seasons' in firstItem;
    if (hasSeasons) {
      return { shows: arr as TVTimeShow[], movies: [] };
    }
    return { shows: [], movies: arr as TVTimeMovie[] };
  }

  return { shows: [], movies: [] };
}

// ─── Main Import Function ─────────────────────────────────────────────────────

/**
 * Opens the native document picker, reads the selected JSON file, and
 * hands the normalised payload to the backend, which enqueues it.
 *
 * Returns a job handle to poll with pollImportJob(), or null if the user
 * cancels the picker. Throws on network/parsing errors (catch in UI).
 */
export async function importTVTimeData(): Promise<ImportJobHandle | null> {
  // 1. Pick file
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null; // user cancelled
  }

  const fileUri = result.assets[0].uri;
  console.log('--- STARTING IMPORT ---');
  console.log('Picked file URI:', fileUri);

  // 2. Read file content
  let rawText: string;
  try {
    rawText = await FileSystem.readAsStringAsync(fileUri, {
      encoding: 'utf8',
    });
    console.log('File read successfully, length:', rawText.length);
  } catch (e: any) {
    console.error('ERROR reading file:', e);
    throw new Error(`Could not read file (${fileUri}): ${e.message}`);
  }

  // 3. Parse JSON
  let parsed: ParsedTVTimeFile;
  try {
    parsed = JSON.parse(rawText);
    console.log('JSON parsed successfully');
  } catch (e: any) {
    console.error('ERROR parsing JSON:', e);
    throw new Error(
      'The file does not contain valid JSON. Please select a TV Time export file.'
    );
  }

  // 4. Normalise to backend shape
  const payload = normaliseTVTimePayload(parsed);

  if (payload.shows.length === 0 && payload.movies.length === 0) {
    throw new Error(
      'No shows or movies found in this file. Make sure you selected a TV Time series or movies export.'
    );
  }

  // 5. Map to backend expected format.
  //
  // Both external ids are forwarded because the two exports carry
  // different ones: series entries have only `id.tvdb` (imdb is null on
  // every row), while movies have a real `id.imdb`. The backend picks
  // the right handle per media type — notably it ignores `tvdb` for
  // movies, where TV Time writes its own internal number rather than a
  // real TVDB id. `watched_at` is forwarded so the backend can preserve
  // the original watch date instead of stamping everything "now".
  const backendPayload = {
    shows: payload.shows.map((s) => ({
      title: s.title,
      tvdb_id: s.id?.tvdb ?? null,
      imdb_id: s.id?.imdb ?? null,
      seasons: (s.seasons ?? []).map((season) => ({
        season_number: season.number ?? season.season_number ?? null,
        episodes: (season.episodes ?? []).map((ep) => ({
          episode_number: ep.number ?? ep.episode_number ?? null,
          is_watched: ep.is_watched ?? false,
          watched_at: ep.watched_at ?? null,
        })),
      })),
    })),
    movies: payload.movies.map((m) => ({
      title: m.title,
      tvdb_id: m.id?.tvdb ?? null,
      imdb_id: m.id?.imdb ?? null,
      is_watched: m.is_watched ?? false,
      watched_at: m.watched_at ?? null,
    })),
  };

  // 6. Enqueue. Returns a job handle immediately — the work runs on a
  //    Celery worker and is polled via pollImportJob().
  const response = await api.post<ImportJobHandle>('/import/tvtime/', backendPayload);
  return response.data;
}

/** One status read for an in-flight import. */
export async function fetchImportJob(jobId: string): Promise<ImportResult> {
  const response = await api.get<ImportResult>(`/import/status/${jobId}/`);
  return response.data;
}

/**
 * Polls an import job to completion, reporting progress as it goes.
 * Resolves with the terminal job state (SUCCESS or FAILED) — a FAILED
 * job is a resolved result carrying `detail`, not a thrown error, so the
 * UI can render the same summary either way.
 *
 * The backend keeps running a 5-10 minute import regardless of whether
 * this client is still listening — a single dropped poll request (one
 * Render cold-start hiccup, one wifi blip) must not read as "the import
 * failed" when it actually kept succeeding server-side the whole time.
 * User-reported bug (2026-07-21): a real import completed successfully
 * server-side (backend logs: SUCCESS, 361 shows) while the app showed
 * "Import Failed — Network Error", because the old version let any single
 * failed GET reject the whole poll loop. Consecutive failures (not total
 * failures) are what should end it — one blip retries, a genuinely dead
 * connection still gives up in reasonable time.
 *
 * Progress-based, not wall-clock-based: a large library (400+ shows) is
 * genuinely ~1,100 sequential TMDB round-trips server-side, chunked into
 * many short Celery invocations (see run_tvtime_import). A fixed ~20min
 * ceiling gave up on real, still-succeeding imports for exactly the users
 * with the biggest libraries — user-reported: "in some number it will
 * wait for long time then fails" — right as processed kept climbing.
 * This only gives up when `processed` stops advancing for a long stretch
 * (STALL_TIMEOUT_MS), which is what actually distinguishes "still working"
 * from "wedged" — plus one generous absolute ceiling as a last-resort
 * backstop against a truly runaway poll.
 */
export async function pollImportJob(
  jobId: string,
  onProgress?: (job: ImportResult) => void,
  intervalMs = 1500
): Promise<ImportResult> {
  // No progress for this long genuinely means stuck, not just a big
  // library — resume_stalled_imports (backend, every 5 min) self-heals a
  // truly orphaned job well inside this window, so a job that's actually
  // alive always shows `processed` moving again before this fires.
  const STALL_TIMEOUT_MS = 10 * 60 * 1000;
  // Last-resort backstop so a pathological case (server stuck re-queuing
  // an empty chunk forever, say) can't poll literally forever.
  const ABSOLUTE_CEILING_MS = 2 * 60 * 60 * 1000;
  // ~8 consecutive misses at 1.5s apart (plus each fetch's own up-to-15s
  // axios timeout) comfortably absorbs a transient network blip or a
  // Render free-tier cold start without giving up on a healthy import.
  const maxConsecutiveFailures = 8;
  let consecutiveFailures = 0;
  let lastError: unknown = null;

  const startedAt = Date.now();
  let lastProcessed = -1;
  let lastProgressAt = Date.now();

  while (Date.now() - startedAt < ABSOLUTE_CEILING_MS) {
    let job: ImportResult | null = null;
    let nextPollMs = intervalMs;
    try {
      job = await fetchImportJob(jobId);
      consecutiveFailures = 0;
    } catch (err) {
      consecutiveFailures += 1;
      lastError = err;
      if (consecutiveFailures >= maxConsecutiveFailures) {
        throw err;
      }
      if (axios.isAxiosError(err) && err.response?.status === 429) {
        nextPollMs = Math.max(intervalMs, retryAfterMs(err) ?? 10_000);
      }
    }

    // Stall check lives outside the try/catch above: it must throw
    // straight out of the loop, never get folded into the network-failure
    // retry counter (a stuck-but-reachable job would otherwise reset
    // consecutiveFailures to 0 on every successful poll and never trip it).
    if (job) {
      onProgress?.(job);
      if (job.status === 'SUCCESS' || job.status === 'FAILED') {
        return job;
      }
      if (job.processed !== lastProcessed) {
        lastProcessed = job.processed;
        lastProgressAt = Date.now();
      } else if (Date.now() - lastProgressAt >= STALL_TIMEOUT_MS) {
        throw new Error(
          'Import seems stuck — no progress for a while. It may still finish in the background; check back shortly.'
        );
      }
    }
    const remainingMs = startedAt + ABSOLUTE_CEILING_MS - Date.now();
    if (remainingMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(nextPollMs, remainingMs)));
    }
  }
  if (lastError) throw lastError;
  throw new Error('Import is taking longer than expected. Check back shortly.');
}

// ─── Export Function ──────────────────────────────────────────────────────────

/**
 * Writes one JSON payload to cache and triggers the native share sheet for
 * it. Shared helper for exportGlixData()'s two files.
 */
async function writeAndShare(
  fileNameSuffix: string,
  payload: unknown,
  dialogTitle: string
): Promise<void> {
  const jsonString = JSON.stringify(payload, null, 2);
  const fileName = `glix-${fileNameSuffix}-${new Date().toISOString().split('T')[0]}.json`;
  const fileUri = `${FileSystem.cacheDirectory}${fileName}`;

  await FileSystem.writeAsStringAsync(fileUri, jsonString, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const sharingAvailable = await Sharing.isAvailableAsync();
  if (!sharingAvailable) {
    Alert.alert(
      'Sharing not available',
      `Your export was saved to the app cache at:\n${fileUri}`
    );
    return;
  }

  await Sharing.shareAsync(fileUri, {
    mimeType: 'application/json',
    dialogTitle,
    UTI: 'public.json',
  });
}

/**
 * Serialises the current Zustand store state into two structured JSON
 * files — shows and movies, mirroring the TV Time GDPR export's own
 * two-file convention (tvtime-series-*.json / tvtime-movies-*.json) — and
 * shares each in turn via the native share sheet.
 */
export async function exportGlixData(): Promise<void> {
  const state = useWatchStore.getState();
  const exportedAt = new Date().toISOString();
  const profile = state.profile
    ? {
        username: state.profile.username,
        total_time_watched_minutes: state.profile.total_time_watched,
        watched_days: state.profile.watched_days,
        earned_badges: state.profile.earned_badges,
      }
    : null;

  const showsPayload = {
    exported_at: exportedAt,
    app: 'Glix',
    version: '2.0',
    profile,
    shows: [
      ...state.watchlist.to_watch.results,
      ...state.watchlist.up_to_date.results,
      ...state.watchlist.archived.results,
    ].map((entry) => ({
      tmdb_id: entry.show.tmdb_id,
      title: entry.show.title,
      status: entry.status,
      is_favorite: entry.is_favorite,
      progress_percentage: entry.progress_percentage,
      watched_episode_count: entry.watched_episode_count,
      episodes: entry.show.episodes.map((ep) => ({
        tmdb_id: ep.tmdb_id,
        season: ep.season_number,
        episode: ep.episode_number,
        title: ep.title,
        is_watched: ep.is_watched,
      })),
    })),
  };

  const moviesPayload = {
    exported_at: exportedAt,
    app: 'Glix',
    version: '2.0',
    movies: [
      ...state.movieWatchlist.watch_next,
      ...state.movieWatchlist.watched,
    ].map((item) => ({
      tmdb_id: item.movie.tmdb_id,
      title: item.movie.title,
      is_watched: item.movie.is_watched,
      runtime_minutes: item.movie.runtime_minutes,
    })),
  };

  // Sequential, not parallel: shareAsync resolves only once its sheet is
  // dismissed, so firing both at once would show two overlapping share
  // sheets. This way the user sees shows, dismisses it, then movies.
  await writeAndShare('shows', showsPayload, 'Export Glix Shows');
  await writeAndShare('movies', moviesPayload, 'Export Glix Movies');
}
