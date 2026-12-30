# Watch History by day and show

**Date:** 2026-12-30. **Asked for:** a cleaner, more refined Watch History. **Picked by the user:** direction A, day headings with a show's episodes folded into one card.

## Why
Every episode is a full card today: the same poster, title and "Watched Dec 30, 2026" again and again, each with a bright lime tick. A season marked at once fills the list with near-identical cards, and nothing separates the days.

## Approaches
- **A, by day and show (picked):** short list, one card per show and day. One extra tap to reach an episode inside a group.
- **B, timeline with times:** diary feel, but a season marked at once gives ten rows with the same time.
- **C, quiet list:** smallest change, posters still repeat.

## Design
- **Day headings:** "Today", "Yesterday", then "Monday, Dec 28"; with the year when it is not this year. The day is the viewer's own day, on the device clock. On the right, the number of episodes that day. The oldest day loaded so far shows no number until all of it is loaded, so it is never a wrong one. A folded card on that day says "20+ episodes" until then.
- **One episode of a show that day:** a card with poster, title and "S02 E01 · Hello, Ms. Cobel". Tap opens the show, as today.
- **Two or more:** one card with the poster, title, the range ("S03 E02–E04") and "3 episodes". It sits where the latest of them would. Tap opens or closes it. Tapping the poster opens the show.
- **Opened card:** one line per episode, newest first: number and name, with its tick. Tapping a line opens the episode. More than 20 episodes: the first 20, then "Show 20 more".
- **Tick:** a quiet grey ring instead of solid lime. It still marks the episode as unwatched, with the same Undo message. Episodes of shows no longer on the watchlist keep a tick that cannot be tapped, as today. When a group is left with one episode it becomes a single card; an empty day loses its heading.
- **Removed:** the date on every row, the lime episode code, the lime circle.
- Loading, empty and pull-to-refresh states stay. Dark and light themes, screen reader labels and reduced motion are covered.

## How
- `lib/historyDays.ts` (new, pure): turns the loaded episodes into headings, singles and groups. `components/HistoryRow.tsx` becomes the single card, `components/HistoryGroupCard.tsx` (new) the folded one, in the style of `UpcomingGroupCard`. Which cards are open is kept in the screen, because list cells are reused.
- Folding can make a full page of 20 episodes a single card, too short to scroll. The list then loads the next page by itself until the screen is full.
- No server change, no new dependency.

## Not in this change
- Splitting History between Shows and Anime. The history data does not say which shows are anime, so a correct split needs a server change. Both headings keep showing the full history, as today.
- Times of day, search, filters, movies.

## Checks
Tests written first: days around midnight and in another time zone, same show watched twice in a day with another in between, groups across two pages, undo, a group shrinking to one, automatic loading of the next page, recycled cards. Then all app tests, typecheck, and the screen in the browser in both themes, with long titles and a day of 100 episodes.
