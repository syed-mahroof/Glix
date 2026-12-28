# Home screen widgets: polished Airing soon, new Movie watchlist

Status: approved by the user on 2026-12-28 (Airing soon 1, Movie watchlist A, both following the phone's light or
dark theme).

Mockups (sample data; local only, they contain copyrighted artwork):
`docs/screenshots/2026-12-28-widgets-2/index.html`

## Why
The user likes the current Airing soon widget and wants the same setup, only more refined. They also want
a widget for movies they plan to watch, with the last one added first.

## The rule for this work
In the user's words, the current widget is "working just fine perfectly" and this update "shouldn't affect
anything". So the Airing soon change is a change of look only, and the movie widget is built beside the
existing widgets, not inside them.

## 1. Airing soon (Android): look only
Changes:
- "AIRING SOON" stays lime. At its right: how many releases come in the next 7 days ("6 this week").
- Day headings turn white, in normal case, with the date after them ("Tomorrow  Dec 29", the date order the rest of Glix
  uses). The count for a day with several episodes stays.
- Posters grow from 32x46 to 38x56 and rows from 58 to 66 high. Three rows still fit in the 4 by 3 size.
- The episode name follows the number ("S6 E6 · London Bridges"). Without a name (or with "TBA") the
  line reads as today.
- The days left keep their place and colour, with a larger number and a smaller "D". The time is brighter.
- The line between days starts at the text instead of crossing the whole widget.

Does not change: which episodes show, their order and grouping, the 45 days and 50 item limits, days left,
air times and the "~" for estimated times, where a tap goes, scrolling, the refresh every 30 minutes, the
signed-out and empty messages, sizes, and its entry in `app.json`.

Below 250 dp wide, rows keep the smaller poster and text they have today and show no episode name: the larger
ones would leave a show name three letters.

Data: the saved widget data gains one optional field, the episode name. Data saved by an older version has
no such field and still draws.

## 2. Movie watchlist (Android): new widget
- Shows movies that are saved and not watched, newest `added_at` first. The widget sorts by that date
  itself, because the server sorts by last change. Movies added at the same moment: highest id first.
- Heading "MOVIE WATCHLIST" with the full number of movies. Up to 20 movies, scrolling.
- Groups, by the phone's own date at the time of drawing: Added today, This week (last 7 days), Earlier.
  Empty groups are not drawn.
- Row: poster, title (up to two lines), year and first genre. At the right the length in lime and the
  rating. An unknown length, year, genre or rating is left out, never shown as 0.
- A tap opens the movie in Glix.
- Default size 4 by 3. It can shrink to 2 by 2, which shows only the last added movie.
- Messages: never synced, signed out, and "No movies saved yet".

Updates: right after a movie is added, removed or ticked in Glix, and every 30 minutes with the app closed.
If the network fails, the last saved list stays.

Kept apart from the other widgets:
- its own drawing file, its own saved data and its own request to the existing `/movies/watchlist/` address;
- in the background task it branches off before the existing code, which stays as it is;
- one listener on the movie list in the store, so none of the add, remove and tick functions change;
- signing out clears it after the other two, in its own step, so a failure here cannot stop theirs.

No server change and no new dependency.

## 3. Light and dark
Both widgets follow the phone's theme, not the theme chosen inside Glix. Dark is the approved black design.
Light uses Glix's light colours: near-white ground, dark text, olive in place of lime. Next up stays black.

Safety rule: the widget library downloads every poster again for each theme, and Android stops a widget
refresh after about 30 seconds. So up to 25 rows are drawn in both themes, which never exceeds today's
maximum of 50 drawn rows. A longer list is drawn once, in the phone's current theme, and changes theme at
its next refresh.

## Not in this work
- Next up: not touched. It was drawn in the mockups to match, but the user did not pick it.
- iPhone widgets: not touched.
- Ticking from the home screen, a small design for Airing soon.

## Approaches considered
- **Separate movie widget with its own data (chosen).** A little more code, but it cannot break or slow the
  two working widgets.
- **Add movies to the existing widget data.** Less code, but all three widgets would share one saved record
  and one refresh, and a fault in movies could blank Airing soon.
- **One widget with a switch between shows and movies.** Only one can be seen at a time, and it changes the
  working widget the most.

## How we know nothing broke
1. Before any edit: a new test records what the current Airing soon draws (episodes, order, headings, days
   left, times, tap targets) for today, tomorrow, several on one day, estimated time, no time, far dates,
   signed out and empty. After the edit the same facts must hold.
2. The existing widget tests pass. One file, `widgetProvider.test.tsx`, reads what is handed to Android and
   must look inside the new light and dark pair; nothing else in it changes.
3. New tests for movies: order, groups around midnight, missing details, sign-out, failed network, and that
   a movie failure leaves the other widgets' data untouched.
4. Full app tests and typecheck, before and after.
5. On a real phone, before release: both existing widgets, then the new one. This cannot be checked here.

## Release
Airing soon's new look can travel in a normal app update. The movie widget is registered with Android, so
it needs a new build of the app. An older installed app that gets the new code simply finds no movie
widget and does nothing (checked in the widget library). Nothing is built, pushed or released without the user's yes.
