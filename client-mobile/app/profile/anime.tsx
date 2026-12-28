// client-mobile/app/profile/anime.tsx
// Profile > My Anime: anime shows and movies (Animation genre + Japanese, see
// lib/anime.ts) on one page, with a Shows | Movies switch. Each side is My
// Shows or My Movies with other titles in it, and keeps its own tab.

import { CircleCheck, History, Layers, Play } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import LanguageFilterModal, { languageDisplayName } from '../../components/LanguageFilterModal';
import { ShelfMovie, ShelfShow } from '../../components/LibraryCards';
import LibraryFrame from '../../components/LibraryFrame';
import LibraryMovieRow from '../../components/LibraryMovieRow';
import LibraryShowRow from '../../components/LibraryShowRow';
import { SegmentedControl } from '../../components/SegmentedControl';
import ToriiIcon from '../../components/ToriiIcon';
import WatchlistFilterSheet from '../../components/WatchlistFilterSheet';
import { isAnimeByGenresAndLanguage, isAnimeByGenreStringAndLanguage } from '../../lib/anime';
import { filterMovies, filterShows, languagesOf, movieShelves, showShelves, type MovieFilter, type ShowFilter } from '../../lib/libraryShelves';
import { useWatchStore } from '../../store/watchStore';

export default function ProfileAnimeScreen() {
  // Scoped selectors, not a bare useWatchStore() — see app/_layout.tsx's note.
  const watchlist = useWatchStore((s) => s.watchlist);
  const movieWatchlist = useWatchStore((s) => s.movieWatchlist);
  const loadingShows = useWatchStore((s) => s.isLoadingWatchlist);
  const loadingMovies = useWatchStore((s) => s.isLoadingMovies);
  const fetchWatchlist = useWatchStore((s) => s.fetchWatchlist);
  const fetchMovieWatchlist = useWatchStore((s) => s.fetchMovieWatchlist);
  const toggle = useWatchStore((s) => s.toggleMovieWatchState);
  const language = useWatchStore((s) => s.selectedLanguage);
  const setLanguage = useWatchStore((s) => s.setLanguageFilter);
  const [segment, setSegment] = useState<'shows' | 'movies'>('shows');
  const [showFilter, setShowFilter] = useState<ShowFilter>('ALL');
  const [movieFilter, setMovieFilter] = useState<MovieFilter>('ALL');
  const [query, setQuery] = useState('');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    void fetchWatchlist();
    void fetchMovieWatchlist();
  }, [fetchWatchlist, fetchMovieWatchlist]);

  const shows = useMemo(
    () => [...watchlist.to_watch.results, ...watchlist.up_to_date.results, ...watchlist.archived.results]
      .filter((e) => isAnimeByGenresAndLanguage(e.show.genres, e.show.original_language)),
    [watchlist],
  );
  const movies = useMemo(
    () => [...movieWatchlist.watch_next, ...movieWatchlist.watched]
      .filter((i) => isAnimeByGenreStringAndLanguage(i.movie.genres_string, i.movie.original_language)),
    [movieWatchlist],
  );
  const shownShows = useMemo(() => filterShows(shows, showFilter, language, query), [shows, showFilter, language, query]);
  const shownMovies = useMemo(() => filterMovies(movies, movieFilter, language, query), [movies, movieFilter, language, query]);
  const showRows = useMemo(() => showShelves(shownShows, showFilter), [shownShows, showFilter]);
  const movieRows = useMemo(() => movieShelves(shownMovies, movieFilter), [shownMovies, movieFilter]);

  const onShows = segment === 'shows';
  const total = onShows ? shows.length : movies.length;
  const languages = useMemo(() => languagesOf(onShows ? shows.map((e) => e.show) : movies.map((i) => i.movie)), [onShows, shows, movies]);
  const resetTab = useCallback(() => (onShows ? setShowFilter('ALL') : setMovieFilter('ALL')), [onShows]);
  const filtersOn = language !== null;
  const narrowed = filtersOn || (onShows ? showFilter : movieFilter) !== 'ALL';
  const words = query.trim();

  const shared = {
    title: 'My Anime',
    scope: 'myAnime' as const,
    searchLabel: total ? `Search ${total} anime ${total === 1 ? segment.slice(0, -1) : segment}` : `Search your anime ${segment}`,
    query,
    onQuery: setQuery,
    onFilters: () => setFiltersOpen(true),
    filtersOn,
    empty: {
      Icon: ToriiIcon,
      title: words ? 'No matches' : `No anime ${segment} tracked yet`,
      text: words
        ? `No anime ${segment} match "${words}".`
        : narrowed ? `No anime ${segment} match this filter.` : `Anime ${segment} you track will show up here.`,
    },
    above: (
      <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
        <SegmentedControl
          segments={[{ value: 'shows', label: 'Shows' }, { value: 'movies', label: 'Movies' }]}
          selectedValue={segment}
          onValueChange={setSegment}
        />
      </View>
    ),
    children: (
      <>
        <LanguageFilterModal visible={languageOpen} languages={languages} selected={language} onSelect={setLanguage} onClose={() => setLanguageOpen(false)} />
        <WatchlistFilterSheet
          visible={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          title="Filter Anime"
          selectedLanguage={language}
          onOpenLanguagePicker={() => setLanguageOpen(true)}
          languageDisplay={language ? languageDisplayName(language) : 'Any Language'}
          tagToggles={[]}
          hasActiveFilters={narrowed}
          onReset={() => { resetTab(); setLanguage(null); }}
        />
      </>
    ),
  };
  const all = { value: 'ALL' as const, label: total ? `All ${total}` : 'All', Icon: Layers };
  const last = { value: 'LAST_WATCHED' as const, label: 'Last watched', Icon: History };

  return onShows ? (
    <LibraryFrame
      {...shared}
      noun="show"
      tabs={[all, { value: 'TO_WATCH', label: 'Continuing', Icon: Play }, last, { value: 'ENDED', label: 'Ended', Icon: CircleCheck }]}
      tab={showFilter}
      onTab={setShowFilter}
      items={shownShows}
      shelves={showRows}
      blank={!watchlist.to_watch.results.length && !watchlist.up_to_date.results.length && !watchlist.archived.results.length}
      renderRow={(entry) => <LibraryShowRow entry={entry} />}
      renderCard={(entry) => <ShelfShow entry={entry} />}
      refreshing={loadingShows}
      onRefresh={fetchWatchlist}
    />
  ) : (
    <LibraryFrame
      {...shared}
      noun="movie"
      tabs={[all, { value: 'WATCH_NEXT', label: 'Watch next', Icon: Play }, { value: 'WATCHED', label: 'Watched', Icon: CircleCheck }, last]}
      tab={movieFilter}
      onTab={setMovieFilter}
      items={shownMovies}
      shelves={movieRows}
      blank={!movieWatchlist.watch_next.length && !movieWatchlist.watched.length}
      renderRow={(item) => <LibraryMovieRow item={item} onWatched={toggle} />}
      renderCard={(item) => <ShelfMovie item={item} onToggle={toggle} />}
      refreshing={loadingMovies}
      onRefresh={fetchMovieWatchlist}
    />
  );
}
