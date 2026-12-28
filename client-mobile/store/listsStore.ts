// client-mobile/store/listsStore.ts
// Mostly in-memory Zustand store for user-created lists ("Movies2026",
// etc.) — distinct from watchStore.ts's Watchlist/MovieWatchlist ("want to
// watch" trackers). Kept separate, mirroring discoverStore.ts's precedent,
// rather than growing the already-1300+-line persisted store further.
//
// Phase 83 (C13) stale-while-revalidate: only the list summaries (`lists`,
// the "My Lists" hub) are persisted (debounced, same storage as
// watchStore/discoverStore/socialStore) — app/lists/index.tsx already
// calls fetchLists() unconditionally on mount, so that becomes the
// background revalidation for free. activeListDetail/membership stay
// unpersisted: both are per-navigation snapshots (whichever list/item is
// currently open), not something a returning visit to the hub should
// paint stale content for.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '../lib/api';
import { createDebouncedStorage, markStorageHydrated } from '../lib/persistStorage';
import { extractErrorMessage } from '../lib/errors';
import type { TheaterVisit, TheaterVisitFields } from '../lib/theater';
import { useWatchStore } from './watchStore';

// Named so `onRehydrateStorage` below can pass the exact same instance
// handed to `storage:` into markStorageHydrated() — see watchStore.ts's
// identical note for why this deliberately has NO explicit type argument.
const listsStorage = createDebouncedStorage();

export type MediaType = 'tv' | 'movie';

export interface CustomListSummary {
  id: number;
  name: string;
  description: string;
  is_private: boolean;
  item_count: number;
  /** Per-media-type breakdown, powers the All/Shows/Movies filter on the
   *  "My Lists" hub — a list can hold both, so item_count alone can't. */
  tv_count: number;
  movie_count: number;
  cover_posters: string[];
  created_at: string;
  updated_at: string;
}

export interface CustomListItem {
  id: number;
  media_type: MediaType;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  added_at: string;
}

export interface CustomListDetail extends CustomListSummary {
  items: CustomListItem[];
}

/** GET /theater/?year= — one year (or 'all') of the Theater watches log. */
export interface TheaterYear {
  year: number | 'all';
  available_years: number[];
  visits: TheaterVisit[];
  stats: {
    visits: number;
    films: number;
    minutes: number;
    undated: number;
    first_day: number;
    by_language: { language: string; count: number }[];
    by_genre: { genre: string; count: number }[];
    by_format: { format: string; count: number }[];
    by_month: number[];
    favorite_weekday: string | null;
    repeats: { tmdb_id: number; title: string; poster_path: string | null; count: number }[];
  };
}

export interface CopyItem {
  media_type: MediaType;
  tmdb_id: number;
}

export interface CopyResult {
  copied: Record<string, number>;
  theater_added: number;
  skipped_unreleased: number;
}

interface ListsStoreState {
  lists: CustomListSummary[];
  /** When `lists` was last fetched live — persisted alongside it so the
   *  hub can flag a stale-while-revalidate snapshot instead of silently
   *  presenting it as fresh (C13). */
  listsFetchedAt: number | null;
  isLoadingLists: boolean;
  activeListDetail: CustomListDetail | null;
  isLoadingListDetail: boolean;
  /** Which of the user's lists contain the item currently open in
   *  AddToListSheet — keyed so switching sheets/items never shows stale
   *  checkmarks from whatever was open before. */
  membership: Record<string, number[]>;
  error: string | null;
  /** Keyed by String(year) or 'all'. Only the current year is persisted. */
  theaterByYear: Record<string, TheaterYear>;
  isLoadingTheater: boolean;
  /** Visits per movie, for the Add to list sheet's theater section. */
  movieVisits: Record<number, TheaterVisit[]>;

  fetchLists: () => Promise<void>;
  createList: (name: string, description?: string, isPrivate?: boolean) => Promise<CustomListSummary | null>;
  renameList: (listId: number, name: string) => Promise<boolean>;
  deleteList: (listId: number) => Promise<boolean>;
  fetchListDetail: (listId: number) => Promise<void>;
  fetchMembership: (mediaType: MediaType, tmdbId: number) => Promise<void>;
  /** isInList: what the caller already knows (the list screen only removes);
   *  omitted, it is read from the membership cache the add-to-list sheet fills. */
  toggleListItem: (listId: number, mediaType: MediaType, tmdbId: number, isInList?: boolean) => Promise<boolean>;
  fetchTheater: (year: number | 'all') => Promise<void>;
  fetchMovieVisits: (tmdbId: number) => Promise<void>;
  /** Returns whether the call also marked the movie watched, or null on error. */
  logTheaterVisit: (tmdbId: number, fields: TheaterVisitFields) => Promise<{ markedWatched: boolean } | null>;
  updateTheaterVisit: (visit: TheaterVisit, fields: Partial<TheaterVisitFields>) => Promise<boolean>;
  deleteTheaterVisit: (visit: TheaterVisit) => Promise<boolean>;
  copyItems: (items: CopyItem[], listIds: number[], toTheater: boolean) => Promise<CopyResult | null>;
}

function membershipKey(mediaType: MediaType, tmdbId: number) {
  return `${mediaType}:${tmdbId}`;
}

export const useListsStore = create<ListsStoreState>()(
  persist(
    (set, get) => ({
  lists: [],
  listsFetchedAt: null,
  isLoadingLists: false,
  activeListDetail: null,
  isLoadingListDetail: false,
  membership: {},
  error: null,
  theaterByYear: {},
  isLoadingTheater: false,
  movieVisits: {},

  fetchLists: async () => {
    // Deliberately not clearing `lists` here (C13) — the "My Lists" hub
    // already renders real rows whenever `lists` is non-empty regardless
    // of isLoadingLists, which is what lets a stale persisted snapshot
    // stay on screen while this call's own unconditional-on-mount fetch
    // (app/lists/index.tsx) resolves in the background.
    set({ isLoadingLists: true, error: null });
    try {
      const response = await api.get<CustomListSummary[]>('/lists/');
      set({ lists: response.data, listsFetchedAt: Date.now(), isLoadingLists: false });
    } catch (error) {
      set({ error: extractErrorMessage(error), isLoadingLists: false });
    }
  },

  createList: async (name, description, isPrivate = true) => {
    try {
      const response = await api.post<CustomListSummary>('/lists/', {
        name,
        description,
        is_private: isPrivate,
      });
      set((state) => ({ lists: [response.data, ...state.lists] }));
      return response.data;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return null;
    }
  },

  renameList: async (listId, name) => {
    const previous = get().lists;
    set({
      lists: previous.map((l) => (l.id === listId ? { ...l, name } : l)),
    });
    try {
      await api.patch(`/lists/${listId}/`, { name });
      return true;
    } catch (error) {
      set({ lists: previous, error: extractErrorMessage(error) });
      return false;
    }
  },

  deleteList: async (listId) => {
    const previous = get().lists;
    set({ lists: previous.filter((l) => l.id !== listId) });
    try {
      await api.delete(`/lists/${listId}/`);
      return true;
    } catch (error) {
      set({ lists: previous, error: extractErrorMessage(error) });
      return false;
    }
  },

  fetchListDetail: async (listId) => {
    set({ isLoadingListDetail: true, error: null });
    try {
      const response = await api.get<CustomListDetail>(`/lists/${listId}/`);
      set({ activeListDetail: response.data, isLoadingListDetail: false });
    } catch (error) {
      set({ error: extractErrorMessage(error), isLoadingListDetail: false });
    }
  },

  fetchMembership: async (mediaType, tmdbId) => {
    try {
      const response = await api.get<{ list_ids: number[] }>('/lists/membership/', {
        params: { media_type: mediaType, tmdb_id: tmdbId },
      });
      set((state) => ({
        membership: { ...state.membership, [membershipKey(mediaType, tmdbId)]: response.data.list_ids },
      }));
    } catch (error) {
      set({ error: extractErrorMessage(error) });
    }
  },

  toggleListItem: async (listId, mediaType, tmdbId, isInList) => {
    const key = membershipKey(mediaType, tmdbId);
    const previousIds = get().membership[key] ?? [];
    const wasIn = isInList ?? previousIds.includes(listId);
    // Optimistic — the sheet's checkmark flips immediately.
    const optimisticIds = wasIn ? previousIds.filter((id) => id !== listId) : [...previousIds, listId];
    set((state) => ({ membership: { ...state.membership, [key]: optimisticIds } }));
    const delta = wasIn ? -1 : 1;
    const countField = mediaType === 'tv' ? 'tv_count' : 'movie_count';
    set((state) => ({
      lists: state.lists.map((l) =>
        l.id === listId ? { ...l, item_count: l.item_count + delta, [countField]: l[countField] + delta } : l
      ),
    }));

    try {
      await api.post('/lists/items/toggle/', { list_id: listId, media_type: mediaType, tmdb_id: tmdbId });
      return true;
    } catch (error) {
      set((state) => ({
        membership: { ...state.membership, [key]: previousIds },
        lists: state.lists.map((l) =>
          l.id === listId ? { ...l, item_count: l.item_count - delta, [countField]: l[countField] - delta } : l
        ),
        error: extractErrorMessage(error),
      }));
      return false;
    }
  },

  fetchTheater: async (year) => {
    set({ isLoadingTheater: true, error: null });
    try {
      const response = await api.get<TheaterYear>('/theater/', { params: { year } });
      set((state) => ({
        theaterByYear: { ...state.theaterByYear, [String(year)]: response.data },
        isLoadingTheater: false,
      }));
    } catch (error) {
      set({ error: extractErrorMessage(error), isLoadingTheater: false });
    }
  },

  fetchMovieVisits: async (tmdbId) => {
    try {
      const response = await api.get<{ visits: TheaterVisit[] }>('/theater/', { params: { movie: tmdbId } });
      set((state) => ({ movieVisits: { ...state.movieVisits, [tmdbId]: response.data.visits } }));
    } catch (error) {
      set({ error: extractErrorMessage(error) });
    }
  },

  logTheaterVisit: async (tmdbId, fields) => {
    try {
      const response = await api.post<TheaterVisit & { marked_watched: boolean }>('/theater/', {
        movie_id: tmdbId,
        ...fields,
      });
      const { marked_watched: markedWatched, ...visit } = response.data;
      set((state) => ({
        movieVisits: { ...state.movieVisits, [tmdbId]: [visit, ...(state.movieVisits[tmdbId] ?? [])] },
      }));
      refreshLoadedTheaterYears();
      return { markedWatched };
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return null;
    }
  },

  updateTheaterVisit: async (visit, fields) => {
    try {
      const response = await api.patch<TheaterVisit>(`/theater/${visit.id}/`, fields);
      set((state) => ({
        movieVisits: {
          ...state.movieVisits,
          [visit.tmdb_id]: (state.movieVisits[visit.tmdb_id] ?? []).map((v) => (v.id === visit.id ? response.data : v)),
        },
      }));
      refreshLoadedTheaterYears();
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  deleteTheaterVisit: async (visit) => {
    try {
      await api.delete(`/theater/${visit.id}/`);
      set((state) => ({
        movieVisits: {
          ...state.movieVisits,
          [visit.tmdb_id]: (state.movieVisits[visit.tmdb_id] ?? []).filter((v) => v.id !== visit.id),
        },
      }));
      refreshLoadedTheaterYears();
      return true;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return false;
    }
  },

  copyItems: async (items, listIds, toTheater) => {
    try {
      const response = await api.post<CopyResult>('/lists/items/copy/', {
        items,
        list_ids: listIds,
        to_theater: toTheater,
      });
      void get().fetchLists();
      if (toTheater) refreshLoadedTheaterYears();
      return response.data;
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      return null;
    }
  },
    }),
    {
      name: 'lists-store',
      storage: listsStorage,
      onRehydrateStorage: () => () => {
        markStorageHydrated(listsStorage);
      },
      // Only the list summaries are worth painting stale on a cold start
      // (C13) — activeListDetail/membership are per-navigation snapshots,
      // and every loading/error field must start fresh each session.
      partialize: (state) => {
        // Only this year's theater log: it paints the pinned My Lists card
        // instantly; other years are a tap away and not worth the storage.
        const currentKey = String(new Date().getFullYear());
        const current = state.theaterByYear[currentKey];
        return {
          lists: state.lists,
          listsFetchedAt: state.listsFetchedAt,
          theaterByYear: current ? { [currentKey]: current } : {},
        };
      },
    }
  )
);

/** After a theater write, re-fetch each year already on screen so stats,
 *  months and the pinned card stay true (one small request per loaded year). */
function refreshLoadedTheaterYears() {
  const { theaterByYear, fetchTheater } = useListsStore.getState();
  for (const key of Object.keys(theaterByYear)) {
    void fetchTheater(key === 'all' ? 'all' : Number(key));
  }
  // The tickets on My Movies carry the format of the latest visit.
  void useWatchStore.getState().fetchMovieWatchlist();
}
