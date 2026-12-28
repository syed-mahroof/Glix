// The poster on a shelf of My Shows, My Movies and My Anime: the same cards as
// the main tabs, with what a library needs to say below them.

import React from 'react';

import { hasAired } from '../lib/dateFormat';
import { formatRuntime, movieSeenOn, showCard } from '../lib/libraryShelves';
import type { MovieWatchlistItem, WatchlistEntry } from '../store/watchStore';
import MoviePosterCard from './MoviePosterCard';
import ShowPosterCard from './ShowPosterCard';

export function ShelfShow({ entry }: { entry: WatchlistEntry }) {
  const card = showCard(entry);
  return (
    <ShowPosterCard
      showId={entry.show.tmdb_id}
      title={entry.show.title}
      posterPath={entry.show.poster_path}
      label={card.short}
      subtitle={card.sub}
      progressPercentage={entry.progress_percentage}
    />
  );
}

export function ShelfMovie({ item, onToggle }: { item: MovieWatchlistItem; onToggle: (movieId: number) => void }) {
  const { movie, my_rating: rating } = item;
  const seen = movie.is_watched;
  return (
    <MoviePosterCard
      movieId={movie.tmdb_id}
      title={movie.title}
      posterPath={movie.poster_path}
      runtime={seen ? (rating != null ? `★ ${rating}` : 'Seen') : formatRuntime(movie.runtime_minutes)}
      year={seen ? movieSeenOn(item) : movie.release_date?.slice(0, 4)}
      subtitle={movie.genres_string || undefined}
      ratingBadge={movie.vote_average > 0 ? `★ ${movie.vote_average.toFixed(1)}` : undefined}
      checkmark={{ isWatched: seen, disabled: !seen && !hasAired(movie.release_date), onPress: () => onToggle(movie.tmdb_id) }}
    />
  );
}
