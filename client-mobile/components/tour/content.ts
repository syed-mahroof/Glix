// client-mobile/components/tour/content.ts
// Every word and sample of the new-user tour and the button guide.
// A hub that gains a button needs a line in GUIDE and a <Spot> in Practice.tsx.

export type HubKey = 'index' | 'movies' | 'discover' | 'profile';

export const HUBS: { key: HubKey; title: string; text: string }[] = [
  { key: 'index', title: 'Shows', text: 'Your shows and their next episodes.' },
  { key: 'movies', title: 'Movies', text: 'What to watch, and what you have seen.' },
  { key: 'discover', title: 'Discover', text: 'Find something new.' },
  { key: 'profile', title: 'Profile', text: 'Your stats, badges, reviews and settings.' },
];

export interface Step {
  /** Id of the <Spot> the light falls on, and the only thing that works. */
  target: string;
  /** Which of the four moves it belongs to, from 0. */
  move: number;
  title: string;
  text: string;
  /** What the light opens onto once it worked. */
  result?: string;
  done?: string;
  doneText?: string;
}

export const STEPS: Step[] = [
  { target: 's-tick', move: 0, title: 'Watched it? Tick it.', text: 'Tap the round button on the first show.',
    result: 's-row', done: 'Next episode, ready.', doneText: 'The strip rolled on by itself. That one tap is most of Glix.' },
  { target: 's-away', move: 1, title: 'These icons open.', text: 'Each one is a different pile of shows. Tap the hourglass.',
    result: 's-list', done: 'Found the forgotten ones.', doneText: 'Shows you left for two weeks or more wait here.' },
  { target: 's-upcoming', move: 2, title: 'What comes out next?', text: 'Tap Upcoming.',
    result: 's-list', done: 'A countdown to every episode.', doneText: 'We can remind you when each one airs.' },
  { target: 'tab-discover', move: 3, title: 'Now find something new.', text: 'Tap the compass.' },
  { target: 'd-poster', move: 3, title: 'Press and hold a poster.', text: 'Keep holding until it lifts.' },
  { target: 'save', move: 3, title: 'Save it.', text: 'Tap Watchlist and see where it goes.' },
];
export const HOLD_STEP = 4;
export const MOVES = ['Tick', 'Sort', 'Countdown', 'Save'];

export interface GuideEntry { id: string; name: string; how: string; text: string }
const tap = (id: string, name: string, text: string, how = 'Tap'): GuideEntry => ({ id, name, how, text });

export const GUIDE: Record<HubKey, GuideEntry[]> = {
  index: [
    tap('s-kind', 'Shows and Anime', 'Switch between your normal shows and your anime. Each keeps its own list.'),
    tap('s-lists', 'My Lists', 'Your own collections, like “Watch with Mum”. Make as many as you like.'),
    tap('s-watchlist', 'Watch list', 'Every show you follow, sorted by what to do next.'),
    tap('s-upcoming', 'Upcoming', 'New episodes on the way, with a countdown to each one. See them as a list, a grid or a calendar.'),
    tap('s-next', 'Watch next', 'Shows you are in the middle of. The next episode is always ready.'),
    tap('s-away', 'Been a while', 'Shows you have not touched for two weeks or more.'),
    tap('s-new', 'Not started', 'Shows you saved but never began.'),
    tap('s-history', 'History', 'Everything you watched, day by day. Ticked by mistake? Undo it here.'),
    tap('s-layout', 'List or grid', 'Switch between detailed rows and a wall of posters.'),
    tap('s-poster', 'Show', 'Opens the show: every season, the cast, where to stream it and your rating. Hold it for a quick look.', 'Tap, or press and hold'),
    tap('s-strip', 'Episode strip', 'The lime frame is the episode you are on. Green ones are watched.', 'Look'),
    tap('s-tick', 'Tick', 'Marks this episode watched and rolls to the next one.', 'Tap, or swipe the card left'),
  ],
  movies: [
    tap('m-lists', 'My Lists', 'Your own movie collections.'),
    tap('m-next', 'Watch next', 'Movies you saved and have not seen.'),
    tap('m-watched', 'Watched', 'Every movie you have seen, the latest first.'),
    tap('m-layout', 'List or grid', 'Switch between rows and a wall of posters.'),
    tap('m-poster', 'Movie', 'Opens the movie: trailer, cast, where to stream it and your rating. Hold it for a quick look.', 'Tap, or press and hold'),
    tap('m-tick', 'Tick', 'Marks the movie as watched and tears its ticket.', 'Tap, or swipe the card left'),
  ],
  discover: [
    tap('d-search', 'Search', 'Find any show or movie by name.'),
    tap('d-filter', 'Filter and sort', 'Narrow by genre and more, or change the order.'),
    tap('d-shows', 'Shows', 'Fill this page with TV shows.'),
    tap('d-movies', 'Movies', 'Fill this page with movies.'),
    tap('d-view', 'View Details', 'Opens the full page for this title.'),
    tap('d-peek', 'Quick Peek', 'A fast look without leaving this page.'),
    tap('d-poster', 'Any poster', 'Holding lifts the poster, so you can read about it and save it.', 'Tap to open, hold to peek'),
  ],
  profile: [
    tap('p-settings', 'Settings', 'Theme, notifications, privacy and this guide.'),
    tap('p-photo', 'Your photo', 'Change your profile picture.'),
    tap('p-edit', 'Edit', 'Change how your profile looks.'),
    tap('p-shows', 'Shows', 'All the shows you track.'),
    tap('p-movies', 'Movies', 'All the movies you track.'),
    tap('p-followers', 'Followers', 'People who follow you.'),
    tap('p-following', 'Following', 'People you follow.'),
    tap('p-time', 'Your watch time', 'All the time you have spent watching, added up.', 'Tap to refresh'),
    tap('p-myshows', 'My Shows', 'Your whole show library.'),
    tap('p-mymovies', 'My Movies', 'Your whole movie library.'),
    tap('p-anime', 'My Anime', 'Your anime, kept apart from your shows.'),
    tap('p-lists', 'My Lists', 'Your own collections, for shows and movies.'),
    tap('p-analytics', 'Analytics', 'Charts of what, when and how much you watch.'),
    tap('p-achievements', 'Achievements', 'Badges you have earned, and the next ones to chase.'),
    tap('p-reviews', 'My Reviews', 'Every rating and review you wrote.'),
    tap('p-community', 'Community', 'See what other people are watching and saying.'),
    tap('p-year', 'Year in Review', 'Your year of watching, told as a story you can share.'),
    tap('p-import', 'Import from TV Time', 'Brings your history over from TV Time.'),
    tap('p-backup', 'Back Up My Data', 'Saves a copy of everything you track.'),
  ],
};

/** The whole guide in reading order, each entry with its hub. */
export const ALL = HUBS.flatMap(({ key }) => GUIDE[key].map((entry) => ({ ...entry, hub: key })));

export interface SampleShow {
  id: number; title: string; poster: string | null; season: number; episode: number;
  /** Titles of this episode and of the one after it. */
  names: [string, string];
}

export const POSTER = {
  severance: '/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg',
  bear: '/sHFlbKS3WLqMnp9t2ghADIJFnuQ.jpg',
  shogun: '/7O4iVfOMQmdCSxhOg1WnzG1AgYT.jpg',
  andor: '/59SVNwLfoMnZPPB6ukW6dlPxAdI.jpg',
  dark: '/apbrbWs8M9lyOpJYU5WXrpFbk1Z.jpg',
  dragon: '/7QMsOTMUswlwxJP0rTTZfmz2tX2.jpg',
  lastOfUs: '/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg',
  wednesday: '/9PFonBhy4cQy7Jz20NpMygczOkv.jpg',
  arcane: '/fqldf2t8ztc9aiwn3k6mlX3tvRT.jpg',
  succession: '/7HW47XbkNQ5fiwQFYGWdw9gs144.jpg',
  chernobyl: '/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg',
} as const;

// Negative ids: never a real title, so no saved cover or card state can match.
export const WATCH_NEXT: SampleShow[] = [
  { id: -1, title: 'Severance', poster: POSTER.severance, season: 2, episode: 4, names: ['Woe’s Hollow', 'Trojan’s Horse'] },
  { id: -2, title: 'The Bear', poster: POSTER.bear, season: 2, episode: 6, names: ['Fishes', 'Forks'] },
  { id: -3, title: 'Shōgun', poster: POSTER.shogun, season: 1, episode: 8, names: ['The Abyss of Life', 'Crimson Sky'] },
];
export const AWAY: SampleShow[] = [
  { id: -4, title: 'Andor', poster: POSTER.andor, season: 1, episode: 10, names: ['One Way Out', ''] },
  { id: -5, title: 'Dark', poster: POSTER.dark, season: 1, episode: 5, names: ['Truths', ''] },
];
export const COMING = [
  { title: 'House of the Dragon', poster: POSTER.dragon, episode: 'S04E01', when: 'Tomorrow', soon: true },
  { title: 'The Last of Us', poster: POSTER.lastOfUs, episode: 'S03E01', when: 'In 6 days', soon: false },
  { title: 'Wednesday', poster: POSTER.wednesday, episode: 'S03E01', when: 'In 19 days', soon: false },
];
export const MOVIES = [
  { id: -11, title: 'Spirited Away', poster: '/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg', minutes: 125, genres: 'Animation, Fantasy', year: '2001' },
  { id: -12, title: 'Dune: Part Two', poster: '/8b8R8l88Qje9dn9OE8PY05Nxl1X.jpg', minutes: 166, genres: 'Science Fiction, Adventure', year: '2024' },
  { id: -13, title: 'Past Lives', poster: '/k3waqVXSnvCZWfJYNtdamTgTtTA.jpg', minutes: 106, genres: 'Drama, Romance', year: '2023' },
];
export const RAIL = [
  { title: 'Arcane', poster: POSTER.arcane },
  { title: 'Succession', poster: POSTER.succession },
  { title: 'Chernobyl', poster: POSTER.chernobyl },
  { title: 'Dark', poster: POSTER.dark },
];
