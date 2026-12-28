// client-mobile/app/profile/shows.tsx
// Profile > My Shows. Anime lives only under My Anime, so the two lists never
// overlap. The page itself is components/LibraryFrame.tsx.

import { BookOpen, CircleCheck, History, Layers, Play } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';

import LanguageFilterModal, { languageDisplayName } from '../../components/LanguageFilterModal';
import { ShelfShow } from '../../components/LibraryCards';
import LibraryFrame from '../../components/LibraryFrame';
import LibraryShowRow from '../../components/LibraryShowRow';
import WatchlistFilterSheet from '../../components/WatchlistFilterSheet';
import { isAnimeByGenresAndLanguage } from '../../lib/anime';
import { filterShows, languagesOf, showShelves, type ShowFilter } from '../../lib/libraryShelves';
import { useWatchStore } from '../../store/watchStore';

export default function ProfileShowsScreen() {
  // Scoped selectors, not a bare useWatchStore() — see app/_layout.tsx's note.
  const watchlist = useWatchStore((s) => s.watchlist);
  const isLoading = useWatchStore((s) => s.isLoadingWatchlist);
  const fetchWatchlist = useWatchStore((s) => s.fetchWatchlist);
  const language = useWatchStore((s) => s.selectedLanguage);
  const setLanguage = useWatchStore((s) => s.setLanguageFilter);
  const [filter, setFilter] = useState<ShowFilter>('ALL');
  const [query, setQuery] = useState('');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => { void fetchWatchlist(); }, [fetchWatchlist]);

  const all = useMemo(
    () => [...watchlist.to_watch.results, ...watchlist.up_to_date.results, ...watchlist.archived.results]
      .filter((e) => !isAnimeByGenresAndLanguage(e.show.genres, e.show.original_language)),
    [watchlist],
  );
  const languages = useMemo(() => languagesOf(all.map((e) => e.show)), [all]);
  const items = useMemo(() => filterShows(all, filter, language, query), [all, filter, language, query]);
  const shelves = useMemo(() => showShelves(items, filter), [items, filter]);
  const filtersOn = language !== null;
  const words = query.trim();

  return (
    <LibraryFrame
      title="My Shows"
      scope="myShows"
      noun="show"
      searchLabel={all.length ? `Search ${all.length} show${all.length === 1 ? '' : 's'}` : 'Search your shows'}
      query={query}
      onQuery={setQuery}
      tabs={[
        { value: 'ALL', label: all.length ? `All ${all.length}` : 'All', Icon: Layers },
        { value: 'TO_WATCH', label: 'Continuing', Icon: Play },
        { value: 'LAST_WATCHED', label: 'Last watched', Icon: History },
        { value: 'ENDED', label: 'Ended', Icon: CircleCheck },
      ]}
      tab={filter}
      onTab={setFilter}
      onFilters={() => setFiltersOpen(true)}
      filtersOn={filtersOn}
      items={items}
      shelves={shelves}
      blank={!watchlist.to_watch.results.length && !watchlist.up_to_date.results.length && !watchlist.archived.results.length}
      renderRow={(entry) => <LibraryShowRow entry={entry} />}
      renderCard={(entry) => <ShelfShow entry={entry} />}
      empty={{
        Icon: BookOpen,
        title: words ? 'No matches' : 'No shows here yet',
        text: words
          ? `No shows match "${words}".`
          : filtersOn || filter !== 'ALL' ? 'No shows match this filter.' : 'Start tracking shows from the Discover tab.',
      }}
      refreshing={isLoading}
      onRefresh={fetchWatchlist}
    >
      <LanguageFilterModal visible={languageOpen} languages={languages} selected={language} onSelect={setLanguage} onClose={() => setLanguageOpen(false)} />
      <WatchlistFilterSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter Shows"
        selectedLanguage={language}
        onOpenLanguagePicker={() => setLanguageOpen(true)}
        languageDisplay={language ? languageDisplayName(language) : 'Any Language'}
        tagToggles={[]}
        hasActiveFilters={filtersOn || filter !== 'ALL'}
        onReset={() => { setFilter('ALL'); setLanguage(null); }}
      />
    </LibraryFrame>
  );
}
