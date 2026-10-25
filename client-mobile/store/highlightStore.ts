import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type HighlightMedia = 'show' | 'movie';

export function highlightKey(accountId: number, media: HighlightMedia, mediaId: number): string {
  return `${accountId}:${media}:${mediaId}`;
}

interface HighlightState {
  // Store only selected IDs, separate from the large library snapshot.
  highlights: Record<string, true>;
  toggle: (accountId: number, media: HighlightMedia, mediaId: number) => void;
}

export const useHighlightStore = create<HighlightState>()(
  persist(
    (set) => ({
      highlights: {},
      toggle: (accountId, media, mediaId) => set((state) => {
        const key = highlightKey(accountId, media, mediaId);
        const highlights = { ...state.highlights };
        if (highlights[key]) delete highlights[key];
        else highlights[key] = true;
        return { highlights };
      }),
    }),
    {
      name: 'watchtracker-highlights',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ highlights }) => ({ highlights }),
    }
  )
);
