# App refinement: library, episode, profile, upcoming, cards and Discover

Status: all designs approved by the user on 2026-12-28.

Mockups (sample data; local only, they contain copyrighted artwork):
- Round 1: `docs/screenshots/2026-12-28-mockups/index.html`
- Round 2: `docs/screenshots/2026-12-28-mockups-2/index.html`
- Round 3: `docs/screenshots/2026-12-28-mockups-3/index.html`

## Why
The main tabs were redesigned in December. The pages around them still use the older look, repeat the
same card for different jobs, or hide what matters. The goal is one premium, consistent app without
changing what any page can do.

## Approved

### 1. My Shows, My Movies, My Anime (round 2, section 1)
- List, shows and anime: a card in the colour of its poster with a bar of the whole series, one piece
  per season. Unfinished shows get a "next episode" pill. Finished shows get a lime seal, the user's
  stars and the hours spent. Shows with no aired episode get an outline bar and their start date.
- List, movies: a watched movie keeps a lime stub with the user's rating and the date. A theater visit
  shows its format on the ticket.
- Grid: shelves by progress. Shows and anime: Watching, Not started, Caught up, Finished, Not out yet,
  Stopped. Movies: Watch next, Watched. Empty shelves are not drawn. (Not started and Stopped were not in
  the mockup, but such shows exist and must have a truthful shelf.)
- My Anime works exactly like My Shows.

### 2. Episode page (round 2, section 2)
- The photo melts into the page. A number strip jumps to any episode of the season.
- Mark watched is lime. After watching, lime moves to the Next episode card.
- Reactions, MVP, Where to Watch and Comments stay. The last episode of a season points to the next
  season, or shows no Next card when there is none.

### 3. Upcoming, grid (round 2, section 5)
- Every day keeps its own section. One show that day: one wide picture. Three: three posters. Two or
  four: pairs. Five or more: posters that wrap. The nearest day is lime.

### 4. Upcoming, calendar (round 2, section 6)
- Posters on the days, a tick for watched, a red dot for missed, a number for more than one episode.
- Opens on the next release. An empty day offers the next day with a release. A small handle folds the
  month into one week. That day's episodes are listed below.
- Days come from `resolveDisplayDateIso`, so they match the list. Guessed times keep the "~". Unknown
  times say "Time not announced". Offline, it shows the saved dates and says when they were saved.

### 5. List and grid button (round 2, section 7)
- One button in Shows, Movies, My Shows, My Movies and My Anime. Four shapes slide between rows and
  tiles. The icon shows the view the user is in (today it shows the other one). The accessibility label
  still names the action, "Switch to grid view". With Reduce Motion it changes without sliding.
- The choice stays saved per page, as today.

### 6. Grid cards (round 2, sections 8 and 9)
- Shows tab: option A, clean poster. Nothing on the artwork; progress, episode and tick sit below.
- Movies tab: option A, poster ticket. The poster is the ticket; time, year and tick are on the stub.

### 7. Discover, shows and movies (round 2, section 10, option B)
- New on Streaming: wide pictures with the service logo and an add button.
- Trending This Week becomes Top 10 this week: its first ten titles with large numbers.
- All other rows: clean posters with rating and year.
- The hero, For You, the genre grid, hold to preview, the source credits (JustWatch, TVmaze,
  Watchmode) and every "tap to retry" state stay.

### 8. Agreed from round 1
- Season page: the progress card names the next episode; the top card is removed.
- Analytics and Statistics become one page. The old Statistics route opens it, so old links still work.
- Community: each comment shows its show and episode. A spoiler is fully hidden.
- Year in Review chart: all 12 months fit, with the chosen month lit.
- Create account, reset password, comments and followers get the shared look.
- The old search page is deleted: `client-mobile/app/search.tsx` and its line in `app/_layout.tsx`.
  Nothing opens it. `__tests__/searchStaleResults.test.tsx` imports it, so its case must first be
  covered on the Discover search, which replaced it.

### 9. Upcoming, list (round 3, section 1, option A, chosen 2026-12-28)
- Day label, then one row per episode in the colour of its poster. The next release has a lime edge and
  a running countdown; on release day it says "Out now" and shows the tick.
- The missed sections (Last month, Last week) are two buttons on one line. Several episodes of a show on
  one day stay one card that opens.
- An unknown time shows the number of days large and "Time not announced" small.

### 10. Profile Library block (round 3, section 2, option A refined, chosen 2026-12-28)
- Four tiles: Shows, Movies, Anime, Lists. Posters rise out of a pocket in the colour of the first
  poster and spread while pressed. One title stands in the middle; none shows what to do.

### 11. Slow phones (asked for on 2026-12-28)
`prefersStill()` in `lib/motion.ts` already names them: under 3 GB of memory (2.5 GB on iOS), Android
older than 9, or Reduce Motion. Every effect in this spec has two versions:

| Effect | Normal phone | Slow phone |
| --- | --- | --- |
| Poster colour behind a row or tile | small poster, blurred | plain glass card, no extra image |
| Shapes sliding in the view button | spring | jump to the new shape |
| Countdown on the next release | every second in the last day | every minute, no seconds |
| Posters spreading, calendar folding | animated | changes at once |
| Pictures on calendar days | poster | poster at the smallest size, no fade-in |

Layout, text, colours and every action are the same in both.

## Data
Already sent to the app: episodes with season, runtime and watched state (bar, next episode, hours),
`backdrop_path` for shows and movies, watched date and rewatch count for movies.

New and optional, so older app builds keep working:
- Library lists: the user's own show rating; the user's own movie rating and latest theater format.
- Community comments: show title, poster, season number and episode number.
- Followers: number of shows in common.

Each is added to the query of the list, never looked up row by row. A missing value hides its element.

## Rules
- No new dependency. Use the existing theme colours in dark, light and accent themes.
- Touch areas stay at least 48 high. Names, dates and counts meet AA contrast on artwork.
- Large text, Reduce Motion, loading, empty, error and offline states are part of each page.
- Lists stay on FlashList. Blurred poster colour on every row must be measured on a mid-range Android
  phone; if it drops frames, use one flat colour taken from the poster.

## Approaches considered
1. Build page by page behind the existing components (chosen): each step can be tested and used alone.
2. One large change: fewer merges, but a fault in one page holds back all of them.
3. New shared card component for every page: less code, but the user asked for each page to have its own.

## Order
1. List and grid button, then the two grid cards.
2. My Shows, My Movies, My Anime, with the rating and theater fields.
3. Upcoming grid, calendar and list.
4. Episode page and Season page.
5. Discover.
6. Profile block, Analytics with Statistics, Year in Review chart.
7. Community, comments, followers, sign-in pages, and the old search page.

Each step: tests first, `npm run typecheck`, full jest, pytest where the API changes, a web preview in
dark and light, and a dated entry in the four state documents.
