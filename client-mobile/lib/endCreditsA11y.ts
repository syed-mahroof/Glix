// Screen-reader sentence for each End Credits card. Final values only.
import { daysAndHours, hourLabel, plural, primeTime, watcherType, type CreditCard } from './endCredits';
import { filmFact, genreFacts, hm, minutesPerDay, minutesPerTrip, monthFacts, monthText, peakHour, showFact, showText, tripMonths } from './endCreditsFacts';
import type { TheaterYear } from '../store/listsStore';
import type { YearReview } from '../store/watchStore';

const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');

export function cardLabel(kind: CreditCard, r: YearReview, theater?: TheaterYear): string {
  const hours = Math.round(r.hours_watched || 0);
  const top = r.top_shows[0] ?? r.most_watched_show;
  switch (kind) {
    case 'intro': return `Your ${r.year} End Credits.`;
    case 'time': return `${plural(hours, 'hour')} watched in ${r.year}. That's ${daysAndHours(hours)}.`;
    case 'topShow': return top ? `Your top show was ${top.title}, with ${plural(top.episodes_watched, 'episode')} watched.` : 'No top show this year.';
    case 'topShows': return `Your top shows: ${list(r.top_shows.slice(0, 3).map((s) => s.title))}.`;
    case 'movies': return `${plural(r.movies_watched ?? 0, 'movie')} watched, ${plural(Math.round(r.movie_hours ?? 0), 'hour')} on the big and small screen.`;
    case 'bigScreen': return `${plural(theater?.stats?.visits ?? 0, 'cinema visit')}, ${plural(theater?.stats?.films ?? 0, 'film')}.`;
    case 'taste': {
      const g = r.top_genres.slice(0, 3).map((x) => x.genre);
      return g.length ? `Your taste: ${list(g)}.` : r.favorite_genre ? `Your favorite genre was ${r.favorite_genre}.` : 'Your taste this year.';
    }
    case 'rhythm': {
      const t = primeTime(r.hour_counts);
      return [
        t ? `You watch most around ${t}.` : null,
        r.biggest_month ? `Your biggest month was ${r.biggest_month}.` : null,
        r.longest_streak > 1 ? `Longest streak: ${r.longest_streak} days.` : null,
        `${plural(r.active_days ?? 0, 'active day')}.`,
      ].filter(Boolean).join(' ');
    }
    case 'type': { const w = watcherType(r); return `You are ${w.title}. ${w.blurb}`; }
    case 'finale': return `That's a wrap on ${r.year}. Share your End Credits or see the full breakdown.`;
  }
}

/** Every number a hold can show on the card, so a screen reader gets them too; '' when there are none. */
export function detailLabel(kind: CreditCard, r: YearReview, theater?: TheaterYear): string {
  const say = (xs: (string | 0 | false | null | undefined)[]) => xs.filter(Boolean).map((x) => `${x}.`).join(' ');
  const show = (s: Parameters<typeof showFact>[1]) => { const f = showFact(r, s); return [f.title, showText(f, ', '), f.longDates].filter(Boolean).join(', '); };
  const months = monthFacts(r), peak = peakHour(r), day = minutesPerDay(r);
  const big = months?.find((m) => m.name === r.biggest_month);
  switch (kind) {
    case 'time': return say([
      ...(months ?? []).map((m) => monthText(m) && `${m.name} ${monthText(m, ', ')}`),
      r.unique_shows && plural(r.unique_shows, 'show'),
      r.movie_hours && Math.round(r.movie_hours) > 0 && `${plural(Math.round(r.movie_hours), 'hour')} of film`,
      r.longest_streak > 1 && `Longest streak ${r.longest_streak} of ${plural(r.active_days ?? 0, 'active day')}`,
      peak && `Busiest hour ${peak.label}, ${plural(peak.plays, 'play')}`,
    ]);
    case 'topShow': { const top = r.top_shows[0] ?? r.most_watched_show; return top ? say([show(top)]) : ''; }
    case 'topShows': return say(r.top_shows.slice(0, 5).map(show));
    case 'movies': return say((r.watched_movies ?? r.top_movies ?? []).slice(0, 6).map(filmFact)
      .map((f) => [f.title, f.length, f.longDates && `watched ${f.longDates}`].filter(Boolean).join(', ')));
    case 'bigScreen': { const trip = minutesPerTrip(theater); return say([
      ...(tripMonths(theater) ?? []).map((m) => m.trips > 0 && `${m.name} ${plural(m.trips, 'trip')}`),
      trip && `About ${hm(trip)} a trip`,
    ]); }
    case 'taste': return say(genreFacts(r).map((g) => `${g.genre} ${g.pct}%, ${plural(g.plays, 'play')}`));
    case 'rhythm': return say([
      ...(r.hour_counts ?? []).map((n, h) => n > 0 && `${hourLabel(h)} ${plural(n, 'play')}`),
      big && monthText(big) && `${big.name} ${monthText(big, ', ')}`,
      day && `About ${hm(day)} per active day`,
    ]);
    default: return '';
  }
}

/** What a card with a hold speaks: its sentence, then everything the hold shows. */
export const spokenLabel = (kind: CreditCard, r: YearReview, theater?: TheaterYear): string =>
  [cardLabel(kind, r, theater), detailLabel(kind, r, theater)].filter(Boolean).join(' ');
