import { SAMPLE_REVIEW, WORST_CASE_REVIEW } from '../fixtures/endCreditsSample';
import { detailLabel, spokenLabel } from '../lib/endCreditsA11y';
import { dayOf, filmFact, genreFacts, hm, minutesPerDay, minutesPerTrip, monthFacts, monthText, peakHour, showFact, showText, topTitles, tripMonths, yearTotals } from '../lib/endCreditsFacts';
import type { TheaterYear } from '../store/listsStore';
import type { YearReview, YearReviewTitle } from '../store/watchStore';

const film = (p: Partial<YearReviewTitle>): YearReviewTitle => ({
  tmdb_id: 9, title: 'Orbit', poster_path: '/o.jpg', episodes_watched: 0, media_type: 'movie', minutes_watched: 161, watches: 1, rewatches: 0,
  first_watched: '2026-09-14', last_watched: '2026-09-14', rating: null, ...p,
});
const theater = { stats: { visits: 9, films: 8, minutes: 1125, by_month: [0, 1, 0, 0, 0, 0, 4, 2, 0, 1, 1, 0] } } as unknown as TheaterYear;

describe('facts', () => {
  it('formats days and lengths', () => {
    expect([dayOf('2026-03-03'), dayOf('2026-03-03', true), dayOf('2026-03-03T23:59:00Z'), dayOf(''), dayOf(null), dayOf('2026-13-01')])
      .toEqual(['Mar 3', 'March 3', 'Mar 3', null, null, null]);
    expect([hm(138), hm(120), hm(45), hm(60.4), hm(0)]).toEqual(['2 h 18 min', '2 h', '45 min', '1 h', '0 min']);
  });
  it('a film watched twice shows one length and a date range', () => {
    expect(filmFact(film({ minutes_watched: 322, watches: 2, last_watched: '2026-11-02' }))).toMatchObject({ minutes: 161, length: '2 h 41 min × 2', dates: 'Sep 14 → Nov 2', longDates: 'September 14 to November 2' });
    expect(filmFact(film({}))).toMatchObject({ minutes: 161, dates: 'Sep 14', poster: '/o.jpg' });
  });
  it('a film without a runtime, a count or dates leaves those parts out', () => {
    expect(filmFact(film({ minutes_watched: 0, watches: 0, first_watched: '', last_watched: '' }))).toMatchObject({ minutes: 0, length: null, dates: null, longDates: null });
  });
  it('a show takes its hours, dates and poster from its own row, and never says 0 h', () => {
    expect(showFact(SAMPLE_REVIEW, SAMPLE_REVIEW.top_shows[1])).toMatchObject({ hours: 34, episodes: 52, dates: 'Jan 10 → Sep 2' });
    const lost = showFact({ ...SAMPLE_REVIEW, watched_shows: [] }, SAMPLE_REVIEW.top_shows[1]);
    expect(lost).toMatchObject({ hours: null, episodes: 52, dates: null });
    expect(showText(lost)).toBe('52 episodes');
    expect(showText({ ...lost, hours: 1, episodes: 1 })).toBe('1 hour · 1 episode');
  });
  it('genres are shares of the five listed and count plays', () => {
    expect(genreFacts(SAMPLE_REVIEW)).toEqual([{ genre: 'Drama', pct: 65, plays: 40 }, { genre: 'Sci-Fi', pct: 35, plays: 22 }]);
    expect(genreFacts({ ...SAMPLE_REVIEW, top_genres: [{ genre: 'Drama', count: 3 }] })).toEqual([{ genre: 'Drama', pct: 100, plays: 3 }]);
    expect(genreFacts({ ...SAMPLE_REVIEW, top_genres: [{ genre: 'Drama', count: 0 }] })).toEqual([]);
  });
  it('months are found by number, whatever order they arrive in', () => {
    const m = monthFacts({ ...SAMPLE_REVIEW, months: [...SAMPLE_REVIEW.months!].reverse() })!;
    expect(m[9]).toEqual({ name: 'October', hours: 58, episodes: 87, movies: 0 });
    expect(monthText(m[9])).toBe('58 hours · 87 episodes');
    expect(monthText({ name: 'May', hours: 2, episodes: 0, movies: 1 })).toBe('2 hours · 1 film');
    expect(monthFacts(WORST_CASE_REVIEW)).toBeNull();
  });
  it('averages and peaks are missing rather than NaN', () => {
    expect(peakHour(SAMPLE_REVIEW)).toEqual({ label: '8 pm', plays: 52 });
    expect(minutesPerDay({ ...SAMPLE_REVIEW, minutes_per_active_day: 115.4 })).toBe(115);
    expect(minutesPerTrip(theater)).toBe(125);
    expect(tripMonths(theater)![6]).toEqual({ name: 'July', trips: 4 });
    expect([peakHour(WORST_CASE_REVIEW), minutesPerDay({ ...SAMPLE_REVIEW, active_days: 0 }), minutesPerTrip(undefined), tripMonths(undefined)]).toEqual([null, null, null, null]);
  });
});

describe('detailLabel', () => {
  const r: YearReview = { ...SAMPLE_REVIEW, watched_movies: [film({}), film({ tmdb_id: 10, title: 'Low Tide', minutes_watched: 0, first_watched: '', last_watched: '' })] };
  it('speaks every number a hold shows', () => {
    expect(detailLabel('time', r)).toContain('October 58 hours, 87 episodes.');
    expect(detailLabel('time', r)).toContain('Busiest hour 8 pm, 52 plays.');
    expect(detailLabel('topShows', r)).toContain('The Long Harbor, 34 hours, 52 episodes, January 10 to September 2.');
    expect(detailLabel('movies', r)).toBe('Orbit, 2 h 41 min, watched September 14. Low Tide.');
    expect(detailLabel('bigScreen', r, theater)).toContain('July 4 trips. August 2 trips.');
    expect(detailLabel('bigScreen', r, theater)).toContain('About 2 h 5 min a trip.');
    expect(detailLabel('taste', r)).toBe('Drama 65%, 40 plays. Sci-Fi 35%, 22 plays.');
    expect(detailLabel('rhythm', r)).toContain('9 pm 48 plays.');
    expect(detailLabel('rhythm', r)).toContain('October 58 hours, 87 episodes.');
  });
  it('cards with nothing to hold add nothing', () => {
    for (const k of ['intro', 'type', 'finale'] as const) expect(detailLabel(k, r)).toBe('');
    expect(spokenLabel('intro', r)).toBe('Your 2026 End Credits.');
  });
  it('the worst case never says NaN, null or undefined', () => {
    for (const k of ['time', 'topShow', 'topShows', 'movies', 'bigScreen', 'taste', 'rhythm'] as const) expect(detailLabel(k, WORST_CASE_REVIEW)).not.toMatch(/NaN|null|undefined|\b0 /);
  });
});

describe('share picture titles', () => {
  const show = (i: number) => ({ tmdb_id: i, title: `Show ${i}`, poster_path: `/s${i}.jpg`, episodes_watched: 9, media_type: 'tv' as const });
  const base: YearReview = { ...SAMPLE_REVIEW, watched_shows: [], most_watched_show: null, top_movies: undefined };
  it('five shows: ranked, no films', () => {
    const r = { ...base, top_shows: [1, 2, 3, 4, 5].map(show), watched_shows: [film({ tmdb_id: 1, media_type: 'tv', minutes_watched: 600 })], watched_movies: [film({})] };
    expect(topTitles(r).map((t) => [t.mark, t.title, t.note])).toEqual([['1', 'Show 1', '10 h'], ['2', 'Show 2', ''], ['3', 'Show 3', ''], ['4', 'Show 4', ''], ['5', 'Show 5', '']]);
  });
  it('fewer shows: films fill the places, marked + and never numbered as shows', () => {
    const r = { ...base, top_shows: [show(1)], watched_movies: [1, 2, 3, 4, 5, 6].map((i) => film({ tmdb_id: i, title: `Film ${i}` })) };
    const t = topTitles(r);
    expect(t.map((x) => x.mark)).toEqual(['1', '+', '+', '+', '+']);
    expect(new Set(t.map((x) => x.id)).size).toBe(5); // a show and a film can share a TMDB number
  });
  it('only films are numbered; nothing at all is an empty list', () => {
    expect(topTitles({ ...base, top_shows: [], watched_movies: [film({})] }).map((t) => [t.mark, t.note])).toEqual([['1', 'film']]);
    expect(topTitles({ ...base, top_shows: [], watched_movies: [] })).toEqual([]);
  });
  it('totals: grouped, singular at one, zero shows and films left out', () => {
    expect(yearTotals({ ...base, hours_watched: 1284.4, unique_shows: 1, unique_movies: 0 })).toEqual([['1,284', 'hours'], ['1', 'show']]);
    expect(yearTotals({ ...base, hours_watched: 0, unique_shows: 0, unique_movies: 0 })).toEqual([['0', 'hours']]);
  });
});
