// Screen-reader sentence for each End Credits card. Final values only.
import { daysAndHours, primeTime, watcherType, type CreditCard } from './endCredits';
import type { TheaterYear } from '../store/listsStore';
import type { YearReview } from '../store/watchStore';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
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
