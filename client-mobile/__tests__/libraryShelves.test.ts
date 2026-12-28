import { movieShelves, seasonBars, seenLine, shelfRows, showCard, showShelf, showShelves } from '../lib/libraryShelves';
import type { Episode, MovieWatchlistItem, WatchlistEntry } from '../store/watchStore';

const NOW = new Date(2026, 11, 28, 12);
beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

const eps = (season: number, total: number, watched: number, date = '2020-01-01', runtime = 60): Episode[] =>
  Array.from({ length: total }, (_, i) => ({
    tmdb_id: season * 100 + i + 1, season_number: season, episode_number: i + 1, title: `E${i + 1}`,
    air_date: date, runtime_minutes: runtime, is_watched: i < watched,
  }));

function entry(episodes: Episode[], extra: Partial<WatchlistEntry> = {}, show: Partial<WatchlistEntry['show']> = {}): WatchlistEntry {
  const seasons = new Set(episodes.map((e) => e.season_number)).size;
  const aired = episodes.filter((e) => e.air_date && e.air_date <= '2026-12-28').length;
  return {
    id: 1, status: 'TO_WATCH', is_favorite: false, ignore_catchup: false,
    watched_episode_count: episodes.filter((e) => e.is_watched).length, aired_episode_count: aired,
    progress_percentage: 0, last_watched_at: null, active_rewatch: null, seasons_cached: seasons, added_at: '', updated_at: '',
    show: { tmdb_id: 1, title: 'Show', first_air_date: '2020-01-01', status: 'RETURNING', total_seasons: seasons, episodes, ...show },
    ...extra,
  } as WatchlistEntry;
}

describe('showShelf', () => {
  it.each([
    ['watching', entry(eps(1, 8, 3))],
    ['notStarted', entry(eps(1, 8, 0))],
    ['caughtUp', entry(eps(1, 8, 8))],
    ['finished', entry(eps(1, 8, 8), {}, { status: 'ENDED' })],
    ['finished', entry(eps(1, 8, 8), {}, { status: 'CANCELED' })],
    ['stopped', entry(eps(1, 8, 3), { status: 'ARCHIVED' })],
    ['notOut', entry(eps(1, 8, 0, '2027-01-03'), {}, { first_air_date: '2027-01-03' })],
    ['notOut', entry([], {}, { first_air_date: null })],
  ])('%s', (shelf, e) => expect(showShelf(e)).toBe(shelf));

  it('does not call a show caught up, finished or new because its seasons were never fetched', () => {
    const partial = entry(eps(1, 8, 8), {}, { status: 'ENDED', total_seasons: 5 });
    expect(showShelf(partial)).toBe('watching');
    expect(showCard(partial, NOW)).toMatchObject({ sub: '5 seasons', count: '8 watched', next: null });
    expect(showShelf(entry([], {}, { total_seasons: 5 }))).toBe('notStarted');
  });
});

describe('seasonBars', () => {
  it('has one piece per season, sized by its episodes, and leaves unfetched seasons empty', () => {
    const e = entry([...eps(1, 10, 10), ...eps(2, 6, 2)], {}, { total_seasons: 4 });
    expect(seasonBars(e)).toEqual([
      { season: 1, total: 10, watched: 10 }, { season: 2, total: 6, watched: 2 },
      { season: 3, total: 8, watched: 0 }, { season: 4, total: 8, watched: 0 },
    ]);
  });
  it('ignores specials, and still draws one piece with no data at all', () => {
    expect(seasonBars(entry([...eps(0, 5, 5), ...eps(1, 3, 1)], {}, { total_seasons: 1 }))).toEqual([{ season: 1, total: 3, watched: 1 }]);
    expect(seasonBars(entry([], {}, { total_seasons: 0 }))).toHaveLength(1);
  });
});

describe('showCard', () => {
  it('names what is left and the next episode', () => {
    expect(showCard(entry([...eps(1, 10, 10), ...eps(2, 6, 4)]), NOW)).toMatchObject({
      sub: '2 seasons · 2 left', count: '14 of 16', next: { id: 205, label: 'S02 E05' }, short: '2 left',
    });
  });
  it('counts only watched time for a finished show', () => {
    const card = showCard(entry(eps(1, 5, 5), {}, { status: 'ENDED' }), NOW);
    expect(card).toMatchObject({ sub: 'Finished · 5h with this show', count: '5 episodes', next: null });
    expect(showCard(entry(eps(1, 1, 1, '2020-01-01', 0), {}, { status: 'ENDED' }), NOW)).toMatchObject({ sub: 'Finished', count: '1 episode' });
  });
  it('says when a show starts, or when a caught-up show returns', () => {
    const date = '2027-01-03';
    expect(showCard(entry(eps(1, 8, 0, date), {}, { first_air_date: date }), NOW)).toMatchObject({ sub: 'New show', next: null, coming: 'Starts Sunday, Jan 3' });
    expect(showCard(entry([], {}, { first_air_date: null }), NOW).coming).toBe('No date yet');
    expect(showCard(entry([...eps(1, 8, 8), ...eps(2, 1, 0, date)]), NOW)).toMatchObject({ shelf: 'caughtUp', next: null, coming: 'Sunday, Jan 3' });
    expect(showCard(entry([], {}, { first_air_date: '2028-03-01' }), NOW).coming).toBe('Starts Mar 2028');
  });
  it('offers no episode for a stopped show', () => {
    expect(showCard(entry(eps(1, 8, 3), { status: 'ARCHIVED' }), NOW)).toMatchObject({ sub: 'Stopped · 1 season', count: '3 of 8', next: null });
  });
});

const film = (id: number, watched: boolean, extra: Partial<MovieWatchlistItem> = {}) =>
  ({ id, rewatch_count: 0, watched_at: null, movie: { tmdb_id: id, is_watched: watched }, ...extra }) as MovieWatchlistItem;

it.each([
  [{}, ''],
  [{ theater_format: null }, ''],
  [{ theater_format: '' }, 'In theaters'],
  [{ theater_format: 'IMAX 3D', rewatch_count: 1 }, 'IMAX 3D · seen twice'],
  [{ rewatch_count: 3 }, 'Seen 4 times'],
])('seenLine %j', (extra, line) => expect(seenLine(film(1, true, extra))).toBe(line));

it('splits shelves into rows of three and leaves empty shelves out', () => {
  const rows = shelfRows(movieShelves([film(1, false), film(2, false), film(3, false), film(4, false)]));
  expect(rows.map((r) => (r.kind === 'head' ? `${r.title} ${r.count}` : r.items.length))).toEqual(['Watch next 4', 3, 1]);
  const shows = shelfRows(showShelves([entry(eps(1, 8, 8)), entry(eps(1, 8, 3))]));
  expect(shows.filter((r) => r.kind === 'head').map((r) => (r as { title: string }).title)).toEqual(['Watching', 'Caught up']);
});
