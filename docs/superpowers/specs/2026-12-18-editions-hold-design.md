# Hold to look closer: Terrain, Roll Credits, Box Office, Late Night, Aurora

Date: 2026-12-18 · Branch: `feat/end-credits-editions`
Mockup the user approved: `docs/prototypes/2026-12-18-editions-hold-try.html` (all five editions, all three looks)

## Why

Mixtape lets you hold a chart and slide to read its exact numbers. The user asked for the same in the other editions and
picked "themed for each": every edition answers a hold in its own style, not with one shared bubble.

Success means:
- Holding for 220 ms on any card that has a list or chart shows more detail about the item under the finger, and sliding moves to the next item.
- The page does not scroll, swipe or advance while the finger is held.
- Every swipe, scroll, tap and button that works today still works the same.

## Goals

- A themed hold in all five editions, in all three looks of each.
- Holding a show or film also shows its poster in Terrain, Roll Credits, Box Office and Late Night (added by the user on 2026-12-18). Mixtape and Aurora already show posters.
- A play/pause button in Terrain and Roll Credits, because they move by themselves.
- Screen-reader users get every number the hold shows.

## Non-goals

- Tapping an item to open it (agreed earlier).
- Intro, type and finale cards, and cards that show one single figure: they have nothing to hold.
- Share images, looks, colours, and the backend. No new dependency.
- Mixtape's interaction. Only its two wrong figures change (see Corrections).
- A haptic per item, and an on-screen "hold me" hint.

## Anti-goals

- A hold that scrolls the page, or a page that stays stuck between two cards afterwards.
- A long press on Share, Full breakdown, ✕ or a page dot being swallowed by the hold.
- An invented or mislabelled number.

## Approaches considered

**How it should feel**

| | Idea | Trade-off |
|---|---|---|
| **1 · Themed for each (picked by the user)** | Marker, subtitle, flaps, TV banner, glow | Most character; five small pieces to draw |
| 2 · One shared bubble | Mixtape's bubble everywhere | Cheapest; looks pasted on |

**How the page is locked while holding** (builder-facing, my call)

| | Idea | Trade-off |
|---|---|---|
| **A · Gesture-handler pan that starts after a long press (picked)** | `Gesture.Pan().activateAfterLongPress(220)` around the scroller | Native on both platforms, already installed (2.28) |
| B · Touch events, as in Mixtape | `onTouchMove` | Fine without a scroller; here the native scroll takes the touch and the hold dies |
| C · Replace native scrolling with our own | Full control | Rewrites two working shells |

Why A works, from the library source (not yet seen on a phone):
- Moving more than 10 pt before 220 ms cancels the hold, so a swipe stays a swipe.
- On Android, an active handler makes the root view take the touch away from native scroll views.
- On iOS, the pan and the scroll view's own pan are not allowed to run together, so the one that starts first wins.
- As a second lock, the shell also sets `scrollEnabled={false}` while held.

## The design

### Shared hold (new file `components/endCredits/shells/hold.tsx`)

- Move Mixtape's `HoldSource`, `nearest` and `useHoldPick` here and generalise them. Mixtape keeps its behaviour and its tests.
- The source carries a point, or `null` when not holding, plus the index of the held card. It is a subscription, so finger moves re-render only the chart that owns the items.
- The point is relative to the hold layer. Item positions are also taken relative to that layer (measure the layer and the items with `measureInWindow`, then subtract), so a status-bar offset cannot shift the pick.
- Picking: nearest centre along the list's axis (`x` or `y`), or by straight distance (`xy`) for Terrain's scattered landmarks. Items come from the list the card draws, since editions pick films from different lists. An item with no second fact is still a place: landing on it shows nothing, rather than jumping to a neighbour.
- The gesture is off when a screen reader is on, and fails on touch-down when the card under the finger has nothing to hold. This keeps long presses on the finale's buttons working.

### Shells

- **PagerShell** (Box Office, Late Night): the layer wraps the scroller only, so the page dots stay outside it. The held card is the active card. On release the shell scrolls to the active card's exact offset, so a hold that caught a page mid-swipe cannot leave it between pages.
- **ScrollShell** (Roll Credits, Aurora): two cards can be half visible, so the held card is the one under the finger at the start, `floor((scrollY + touchY) / cardHeight)`. It stays that card until release.
  - Roll mode: holding counts as `busy`. The roll stops at once and goes on 1.5 s after release, as after a drag.
  - New optional prop `playing` (default true). False stops the roll; true starts it again at once from where the list is now, skipping the 1.5 s wait.
- **Terrain** has its own gestures: the long press becomes the same hold pan inside the existing race.
  - Holding still pauses the timer and the map on **every** card, as today, including cards with nothing to inspect.
  - Its landmarks are drawn from known coordinates (`lib/terrain/fields.ts`), not views, so it picks from those coordinates and measures nothing: `x` for months, `xy` for the rest.

### What each edition does

Shared facts: `h`, `eps` and dates come from the title's own row. Dates read `Mar 3 → Nov 28`, or one date if both are the same day. Films follow the same rule: `Watched Mar 2`, or the range if watched again later in the year. Film length is `minutes_watched / watches`. Genre `%` is the share of the listed genres. Singulars are respected (`1 play`).

**Terrain: a survey marker.** Crosshair lines and a ring jump to the nearest landmark, and a flag shows its numbers. The other pins fade to 0.28 and the picked pin hides behind the flag. On the time card the busiest-month pin hides and the picked month's number takes the accent colour. The flag stays 10 pt inside the screen and sits above the point, or below it if it would cover the heading. On the hour ring it sits in the ring's centre.

| Card | Items | Flag |
|---|---|---|
| time | 12 months | October · `58 hours · 87 episodes` (and films, if any) |
| topShows | up to 5 peaks | title · `61 hours · 86 episodes` · dates |
| movies | up to 6 cones | title · `2 h 18 min` · `Watched Mar 2` |
| taste | up to 4 plateaus | genre · `40% of your top genres` · `38 plays` |
| rhythm | 24 hours | `9 pm` · `48 plays` |

**Roll Credits: a film subtitle.** The held line lights up in the look's lead colour with a glow, the others dim, and the detail appears as an italic subtitle in the bottom letterbox bar. The subtitle is a new layer fixed to the screen, with its own dark backing: today's letterbox bars belong to each card, and the held card may be half scrolled.

| Card | Line → subtitle |
|---|---|
| time | Running time → `17 days and 4 hours, end to end.`<br>Episodes → `Across 31 shows.`<br>Feature films → `52 hours of film.`<br>Longest take → `Out of 214 days on set.` |
| topShow | Starring → its dates |
| topShows | each show on the card (#2 to #5) → `34 hours, 52 episodes.` and dates |
| movies | each film → `2 h 18 min.` and `Watched March 2.` |
| bigScreen | Big-screen trips → `Busiest month: July, 4 trips.`<br>In the dark → `About 2 h 5 min a trip.` |
| taste | each genre → `40% of your top genres. 38 plays.` |
| rhythm | Call time → `52 plays in that hour.`<br>Biggest month → `58 hours, 87 episodes.`<br>Longest take → as above<br>Days on set → `About 1 h 55 min each.` |

**Box Office: split-flap.** The held row's tiles fold shut, the text changes, and they open on the second fact (about 250 ms in all). Leaving the row flips it back. PEAK SHOW is the busiest hour of the day, so its second fact is the plays in that hour. Second facts on tile rows are at most 12 characters, the limit at which tiles still fit, and rows keep a fixed height so nothing jumps. Letterboard rows swap their whole line.

| Card | Row → second fact |
|---|---|
| time | HOURS → `17 DAYS 4 H`<br>EPISODES → `31 SHOWS`<br>FILMS → `52 HOURS`<br>PEAK SHOW → `52 PLAYS` |
| topShow | title → its dates |
| topShows | title → `34 H · 52 EPISODES` |
| movies | title → `2 H 18 M · MAR 2` |
| bigScreen | THEATER TRIPS → `9 FILMS` |
| taste | genre → `40% · 38 PLAYS` |
| rhythm | PEAK SHOW → `52 PLAYS`<br>BUSIEST MONTH → `58 HOURS`<br>LONGEST STREAK → `OF 214 DAYS`<br>ACTIVE DAYS → `1H 55M EACH` |

**Late Night: the TV info banner.** The row inverts to the look's colours and a banner slides up from the bottom with a title bar (`NIGHT SHIFT · INFO`) and two lines. If the banner would cover the picked row, it appears under the top chrome instead.

| Card | Rows | Banner |
|---|---|---|
| topShow (guide; its rows gain the title's id) | shows | `61 hours · 86 episodes` · dates |
| | Movie night | `24 films · 52 hours` · `Longest: Orbit, 2 h 41 min` |
| | Off air | nothing |
| topShows | shows | as the guide |
| movies | films | `2 h 18 min long` · `Watched Mar 2` |
| taste | genres | `40% of your top genres` · `38 plays` |

**Aurora: the light moves.** The held bar, row or ring gets the accent glow that the peak has today, the rest dims, and its number replaces an existing one, so nothing new is drawn over the glass.

| Card | What changes |
|---|---|
| time | the big number → that month's hours, with the line below reading `hours in June` |
| topShows | the row's `34 h` → `52 eps` |
| movies | the row's hours → its date |
| bigScreen | `9 trips` → `4 trips in July` |
| taste | the ring glows; `Mostly Drama` → `Crime`, the line below → `15% of your top genres · 38 plays` |
| rhythm | `8 pm` → `9 pm · 48 plays` |

**Posters while holding.** Only for shows and films; months, hours, genres and totals stay as numbers. The lists themselves stay text.

| Edition | Where the poster goes | Size |
|---|---|---|
| Terrain | left side of the flag | 50×75 |
| Roll Credits | a film frame with sprocket holes, above the subtitle | 72×108 |
| Box Office | a lit frame in the look's flap colour, centred under the board; the card's note hides while held | 70×105 |
| Late Night | left side of the info banner; Movie night shows the longest film's poster | 46×69 |

- Never over the held line. Roll Credits moves the frame under the top chrome when it would cover it, and Late Night moves the whole banner.
- On short phones Box Office shrinks the frame to the room left under the board, and shows none if less than 60 pt is free.
- Posters come from the title's own `poster_path` at `w185`, through the same cached image component the editions use now. They start loading when the card becomes active, so a hold does not wait for them.
- No poster, or it has not loaded yet: the text shows as normal. With no `poster_path` there is no frame at all.
- Share images do not change. Posters are hidden from screen readers; the title is already spoken.
- The mockup uses drawn stand-ins, because its shows are made up. It also gained Aurora's poster fan, which the app already has.

**Motion.** Highlights change in about 120 ms. The banner and subtitle enter in about 200 ms and leave faster. Under Reduce Motion everything changes at once.

### Play/pause (Terrain, Roll Credits)

- A 44×44 button next to ✕ in the top chrome, labelled Pause or Play, in the look's ink colour.
- Terrain: pauses auto-advance and keeps the time left. Swiping and tapping still work while paused.
- Roll Credits: pauses the roll. Dragging still works.
- It stays paused across cards until pressed again. It is hidden when there is nothing to pause: on the last card, with a screen reader on, and in Roll Credits under Reduce Motion (the roll is already off).

### Screen readers

Each card is one spoken element, so the new numbers join its label. A new `detailLabel(kind, review, theater)` in `lib/endCreditsA11y.ts` returns the per-item facts, and the five editions speak `cardLabel` then `detailLabel`. Markers, subtitles, posters and banners are hidden from screen readers.

### Missing data

- No second fact for an item (no minutes, no date, no match): that part is left out. If nothing is left, the item shows nothing.
- A card already showing its fallback (no months, no hours of day) has nothing to hold.

## Corrections found while checking the data

The mockup, and in one case the finished Mixtape edition, describe two figures wrongly:

1. **Genre counts are plays, not titles.** `top_genres[].count` adds one for every episode and film watched. The mockup and Mixtape say "titles"; both become "plays". The mockup's `% of your year` becomes `% of your top genres`, because the share is of the listed genres only.
2. **A film watched twice shows double its length.** `minutes_watched` adds up every viewing. Length becomes `minutes_watched / watches`, here and in Mixtape's tracklist.

Two smaller wording changes from the mockup: "3 a day" becomes the number of shows, and "First seen" becomes plain dates, because the dates only cover that year.

## Order and checks

1. Shared hold and the two shells, proven first with tests and in the web build. If the page does not stay locked there, stop and come back to the user.
2. Terrain, Roll Credits, Box Office, Late Night, Aurora, then the Mixtape corrections.
3. Tests: picking, held-card choice, hold not starting on the finale, roll stop and resume, play/pause, every readout, posters (shown, missing, never over the held line), missing data, Reduce Motion, labels. Mixtape's tests keep passing, apart from the two corrected figures.
4. Web check of every edition and look at 360×640, 390×844 and 430×932, with the full and worst-case samples.

**Cannot be checked without a phone build:** the page lock and the smoothness on real iOS and Android. This stays listed as unverified in the docs until a build is made.

## Left to the builder

- How the subtitle text reaches the screen-level overlay in Roll Credits.
- Exact sizes and paddings of the flag, banner and subtitle (follow the mockup).
- Whether the highlight uses opacity or colour where a look's palette makes one unreadable.
