import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useWatchStore } from './watchStore';

type Kind = 'movie' | 'show';
type Covers = Record<string, string>;

export function coverKey(account: number, kind: Kind, id: number) {
  return `${account}:${kind}:${id}`;
}

export const useCovers = create<{ covers: Covers; choose: (key: string, path: string | null) => void }>()(
  persist((set) => ({
    covers: {},
    choose: (key, path) => set(state => {
      const covers = { ...state.covers };
      if (path) covers[key] = path;
      else delete covers[key];
      return { covers };
    }),
  }), { name: 'glix-library-posters', storage: createJSONStorage(() => AsyncStorage) })
);

export function useLibraryPoster(kind: Kind, id: number, original: string | null) {
  const account = useWatchStore(state => state.profile?.id);
  return useCovers(state => account ? state.covers[coverKey(account, kind, id)] ?? original : original);
}
