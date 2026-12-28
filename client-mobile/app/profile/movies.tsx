// client-mobile/app/profile/movies.tsx
// Profile > My Movies. Anime lives only under My Anime, so the two lists never
// overlap. The page itself is components/LibraryFrame.tsx.

import { CircleCheck, Clapperboard, History, Layers, Palette, Play } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';

import LanguageFilterModal, { languageDisplayName } from '../../components/LanguageFilterModal';
import { ShelfMovie } from '../../components/LibraryCards';
import LibraryFrame from '../../components/LibraryFrame';
import LibraryMovieRow from '../../components/LibraryMovieRow';
import WatchlistFilterSheet from '../../components/WatchlistFilterSheet';
import { hasAnimationGenreString, isAnimeByGenreStringAndLanguage } from '../../lib/anime';
import { filterMovies, languagesOf, movieShelves, type MovieFilter } from '../../lib/libraryShelves';
import { useWatchStore } from '../../store/watchStore';

export default function ProfileMoviesScreen() {
  // Scoped selectors, not a bare useWatchStore() — see app/_layout.tsx's note.
  const movieWatchlist = useWatchStore((s) => s.movieWatchlist);
  const isLoading = useWatchStore((s) => s.isLoadingMovies);
  const fetchMovieWatchlist = useWatchStore((s) => s.fetchMovieWatchlist);
  const toggle = useWatchStore((s) => s.toggleMovieWatchState);
  const language = useWatchStore((s) => s.selectedLanguage);
  const setLanguage = useWatchStore((s) => s.setLanguageFilter);
  const [filter, setFilter] = useState<MovieFilter>('ALL');
  const [query, setQuery] = useState('');
  const [animationOnly, setAnimationOnly] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => { void fetchMovieWatchlist(); }, [fetchMovieWatchlist]);

  const all = useMemo(
    () => [...movieWatchlist.watch_next, ...movieWatchlist.watched]
      .filter((i) => !isAnimeByGenreStringAndLanguage(i.movie.genres_string, i.movie.original_language)),
    [movieWatchlist],
  );
  const languages = useMemo(() => languagesOf(all.map((i) => i.movie)), [all]);
  const items = useMemo(() => {
    const list = filterMovies(all, filter, language, query);
    return animationOnly ? list.filter((i) => hasAnimationGenreString(i.movie.genres_string)) : list;
  }, [all, filter, language, query, animationOnly]);
  const shelves = useMemo(() => movieShelves(items, filter), [items, filter]);
  const filtersOn = language !== null || animationOnly;
  const words = query.trim();

  return (
    <LibraryFrame
      title="My Movies"
      scope="myMovies"
      noun="movie"
      searchLabel={all.length ? `Search ${all.length} movie${all.length === 1 ? '' : 's'}` : 'Search your movies'}
      query={query}
      onQuery={setQuery}
      tabs={[
        { value: 'ALL', label: all.length ? `All ${all.length}` : 'All', Icon: Layers },
        { value: 'WATCH_NEXT', label: 'Watch next', Icon: Play },
        { value: 'WATCHED', label: 'Watched', Icon: CircleCheck },
        { value: 'LAST_WATCHED', label: 'Last watched', Icon: History },
      ]}
      tab={filter}
      onTab={setFilter}
      onFilters={() => setFiltersOpen(true)}
      filtersOn={filtersOn}
      items={items}
      shelves={shelves}
      blank={!movieWatchlist.watch_next.length && !movieWatchlist.watched.length}
      renderRow={(item) => <LibraryMovieRow item={item} onWatched={toggle} />}
      renderCard={(item) => <ShelfMovie item={item} onToggle={toggle} />}
      empty={{
        Icon: Clapperboard,
        title: words ? 'No matches' : 'No movies here yet',
        text: words
          ? `No movies match "${words}".`
          : filtersOn || filter !== 'ALL' ? 'No movies match this filter.' : 'Add movies from the Movies tab or Discover.',
      }}
      refreshing={isLoading}
      onRefresh={fetchMovieWatchlist}
    >
      <LanguageFilterModal visible={languageOpen} languages={languages} selected={language} onSelect={setLanguage} onClose={() => setLanguageOpen(false)} />
      <WatchlistFilterSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter Movies"
        selectedLanguage={language}
        onOpenLanguagePicker={() => setLanguageOpen(true)}
        languageDisplay={language ? languageDisplayName(language) : 'Any Language'}
        tagToggles={[{ key: 'animation', label: 'Animation', Icon: Palette, active: animationOnly, onPress: () => setAnimationOnly((on) => !on) }]}
        hasActiveFilters={filtersOn || filter !== 'ALL'}
        onReset={() => { setFilter('ALL'); setLanguage(null); setAnimationOnly(false); }}
      />
    </LibraryFrame>
  );
}
