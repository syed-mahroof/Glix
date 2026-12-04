/** True when the season card shows a filled circle ("Unmark Season Watched"). */
export function isSeasonFullyWatched(episodeCount?: number, watchedCount?: number): boolean {
  return typeof episodeCount === 'number' && episodeCount > 0 && watchedCount === episodeCount;
}

/** What the season card's circle does on tap, given a fresh fetch of the
 *  season's aired episodes. The card's own state picks mark vs unmark, so a
 *  tap never does the opposite of the label: the card counts by date while
 *  the fresh list uses the exact air time, and on the day an episode airs
 *  an "empty" card can see every already-aired episode watched. */
export function planSeasonToggle(
  aired: { tmdb_id: number; is_watched: boolean }[],
  cardFullyWatched: boolean
): { watched: boolean; ids: number[] } | null {
  const ids = aired.filter((ep) => ep.is_watched === cardFullyWatched).map((ep) => ep.tmdb_id);
  return ids.length ? { watched: !cardFullyWatched, ids } : null;
}
