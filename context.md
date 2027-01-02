# Glix Project Context

## 2027-01-02 — "Too many requests", the grid ticket, and widgets that go blank

Three reports: the "Too many requests. Try again shortly." banner on most opens of Shows and Movies; a black film over the neon of a long-pressed movie in the grid; home screen widgets that turn invisible and come back later.

**Too many requests**
- Cause, captured live on 2 January: the free server sleeps after about 15 quiet minutes, and Render, the host in front of it, can then refuse requests with a bare 429 (`x-render-routing: hibernate-rate-limited`) before they reach Glix. It goes on refusing while it is asked again. The app sent its health check and every read at once, tried again after seconds and polled `/health/` every 2.5 s. Replayed against the sleeping server, that pattern got 27 refusals out of 27 in 40 s and never woke it. The fixes of 25 and 29 December kept that polling.
- Fix: after 14 quiet minutes the app sends one request, held open for up to 100 s, and everything else waits for it, writes too. A refusal is followed by 10 s and then 25 s of silence, then reported. Sent to the host while it was still refusing, this pattern was refused once, then held, and the server was up 62 s later. A refusal from the host now reads "Glix is waking up. Try again in a minute."
- Files: `client-mobile/lib/warmup.ts`, `lib/api.ts`, `lib/errors.ts`, `app/_layout.tsx`.
- Still open: the server goes on sleeping, so the first open after a quiet spell waits about a minute for new data. Each live pattern was measured once. What makes Render refuse is not known: another burst of six to the sleeping server was held for 62 s and answered.

**Grid ticket** (`client-mobile/components/MoviePosterCard.tsx`)
- Cause: the card was painted neon and the stub's mostly black glass was drawn over it. Ticking moved the stub 5 px; it never tore off.
- Fix: a long-pressed stub is solid neon and its punched corners show the page. Ticking swings the stub open from the tick's side, drops it and fades it, then the poster leaves. The movie is still marked after 660 ms, and Reduce Motion still skips the animation.
- Picture: `docs/prototypes/2027-01-02-grid-ticket.jpg`.

**Widgets**
- Cause: the code that redraws the widgets was registered in `app/_layout.tsx`. With the app closed Android runs the entry file but draws no screen, so that file never loaded and every scheduled redraw was dropped. When Android resets a widget (a restart or an app update), the library's empty, see-through layout stayed until the app was running again.
- Fix: a new entry file, `client-mobile/index.js`, registers it, and `main` in `package.json` points there. The closed app now really refreshes the widgets every 30 minutes, which also means requests to the server that were not sent before.
- Not changed: until the redraw is done a reset widget is still see-through for a moment. A visible placeholder needs a store build.

**Checks**
- New tests `sleepingServer` (9), `widgetEntry` (1) and two for the ticket; each failed before its fix. Five older test files follow the new wording and the shared wake-up.
- `npx jest` in two halves: 1009 of 1009 passed. Two earlier runs at full load had timeouts in slow tests ("series complete", and once a guided tour test), which passed alone. `npm run typecheck` clean. An Android bundle was built: its first module registers the widget code.
- The ticket was compared before and after in the web build, dark at 390 px and light at 360 px, with the clock stopped at four moments of the tear.
- Not checked: a real phone, for any of the three. No backend change, no new dependency.
- App release: EAS update on the `preview` branch for version 1.1.0, sent from this commit. No native change since build 5b5d9b8. `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_END_CREDITS_PREVIEW` are set in the shell, as `eas update` does not read `env` from `eas.json`.

## 2026-12-30 — Statistics follow a finished TV Time import

If statistics had been opened shortly before a TV Time import finished, they could stay old for up to 5 minutes afterwards, and the monthly summary for up to 15.

- Cause: `run_tvtime_import` writes episodes with `bulk_create`, which sends no signals, and at the end it cleared only the two watchlist caches. Movies in the import do send signals, so an import with new movies cleared the statistics by chance.
- Fix: the end of the import also calls `_bust_analytics_dashboard_and_statistics_cache` from `core/signals.py`. No change in the app, which already asks for fresh data after an import.
- Files: `backend/core/tasks.py`, `backend/core/tests/test_tvtime_import.py`.
- Test: `test_statistics_follow_a_finished_import`, for the four pages; all four failed before the fix.
- Checks: `pytest`: 402 of 402 passed.
- As before, by design: the monthly summary of a past year, and the full-history heatmap, are not cleared and can be up to 15 minutes old.

## 2026-12-30 — GitHub's Backend CI prepares the static files

Backend CI had failed on every push to `main` since 4 December (`4153e62`), when `test_admin_login_throttle.py` was added.

- Cause: its three tests open the admin sign-in page, which looks up its styles in the static files manifest. The Dockerfile runs `collectstatic`, and a developer's computer already has the files; CI had neither, so the page raised "Missing staticfiles manifest entry".
- Fix: the test step in `.github/workflows/backend.yml` runs `python manage.py collectstatic --noinput` before `pytest`. No change in the app or the server.
- Checks: in a clean copy of the code with CI's settings, the three tests failed without the step and passed with it; the full suite there: 398 of 398 passed.

## 2026-12-30 — Statistics follow a whole season at once

After a whole season (or a catch-up) was marked as watched, the dashboard, statistics and genres stayed as they were for up to 5 minutes, and the monthly summary for up to 15.

- Cause: `BulkWatchStateToggleView` writes the episodes with `bulk_create`, which sends no signals, and it cleared only the watchlist cache itself. Unticking a season was not affected: its delete does send signals.
- Fix: the view also calls `_bust_analytics_dashboard_and_statistics_cache` from `core/signals.py`, the same call that a single episode uses. No change in the app or in any response.
- Files: `backend/core/views.py`, `backend/core/tests/test_watchlist_cache.py`.
- Test: `test_statistics_follow_a_whole_season_ticked_and_unticked`, for the four pages; all four failed before the fix.
- Checks: `pytest`: 398 of 398 passed.
- Same gap, fixed in a later entry above: the TV Time import also uses `bulk_create` and clears only the two watchlist caches, so statistics can lag by the same time after an import.

## 2026-12-30 — Watch History by day and show

User request: a cleaner, more refined Watch History. Design: `docs/superpowers/specs/2026-12-30-watch-history-by-day-design.md` (direction A, picked from three).

- A heading per day ("Today", "Yesterday", "Monday, Dec 28", with the year for older years) and the number of episodes that day. The oldest loaded day shows no number until all of it is loaded, and its folded card says "20+ episodes" until then.
- One card per show and day. Two or more episodes fold into one card with the range and the number; it opens to one line per episode, 20 at a time. The poster opens the show, a line opens the episode.
- The tick is a quiet ring instead of a lime circle. It still marks the episode as unwatched, with Undo. The date on every row and the lime episode code are gone.
- Files: `lib/historyDays.ts` (grouping), `components/HistoryList.tsx`, `components/HistoryGroupCard.tsx`, `components/HistoryRow.tsx`, `pastDay` in `lib/dateFormat.ts`, `app/(tabs)/index.tsx`. `formatEpisodeRange` accepts any items with a season and episode number. No server change.
- The history data does not say which shows are anime, so History stays the same under both headings, as before.
- Tests: `historyDays.test.ts` (also run in three time zones), `historyList.test.tsx`; each failed before its code.
- Checks: `npx jest`: 997 of 997 passed in 130 files. `npm run typecheck`: no errors. `pytest`: 394 of 394 passed. In the browser with 130 test episodes, at 360 px and 375 px, dark and light: folding, opening, "Show 20 more", untick and Undo, episode and show links, and all 7 pages loading while a 100-episode day stays one card. Not checked on a phone.
- Known here, fixed in the entry above: marking a whole season as watched does not clear the saved statistics, so they can be up to 5 minutes behind (15 for the monthly summary).

## 2026-12-30 — Lighter stats, icons, list pictures and season cards

Fixes 2 to 5 of the smoothness audit. Fix 1 (the whole watchlist, about 3 MB, is saved again after every tick) is not done; it needs its own plan. Goes out together with the Watch History change above.

- **Stats** (`backend/core/analytics_views.py`): genres, monthly summary and achievements loaded the whole show and episode once per watched episode. They now read only the columns they use. With 500 shows and 8,500 watched episodes: genres 542 to 38 ms, monthly summary 621 to 124 ms, about 28 MB to 2.5 MB each. All stats endpoints gave the same answer as the old code on the same data.
- **Icons** (`client-mobile/babel-lucide-icons.js`, `babel.config.js`): `lucide-react-native`'s main file loaded all of its icons, about 1,750 files, at every start. The build now points each import at its own icon file. App code is unchanged: keep importing from `lucide-react-native`. A name that is not an icon keeps the original import. Off in Jest, where the mocks replace the main file.
- **Lists** (`HistoryRow`, `ActivityRow`, `UserRow`, `CommentCard`): pictures have a `recyclingKey`, so a reused row no longer shows the last picture until the new one loads.
- **Season cards** (`SeasonCard.tsx`, `app/show/[id].tsx`): the page gave every card new functions on each change, so all of them were drawn again. The cards now get the same functions each time, with the season number as an argument.
- **Found, not changed:** ticking a whole season (`BulkWatchStateToggleView`) does not clear the saved stats, because `bulk_create` sends no signals. Analytics shows the old totals for up to 5 minutes, the monthly summary for up to 15. A single episode tick does clear them.
- Tests: `test_analytics_light_queries.py`, `lucideImports.test.ts`, `recycledPictures.test.tsx`, `seasonCardRedraw.test.tsx`; each failed before its change.
- Checks: `pytest`: 394 of 394 passed. `npx jest`: 985 of 985 passed in 128 files. `npm run typecheck`: no errors. Android `expo export`: 4,018 to 2,364 modules, icon files 1,753 to 99, bundle 5,585 to 4,430 KB. Seen in the browser with 40 test shows: icons on each screen opened, Watch History and People pictures, analytics, a season tick. Not checked on a phone, where the picture flash and the faster start would show.

## 2026-12-30 — Quick Peek picture fills the top of the sheet

- User screenshot: in Discover's Quick Peek the picture started below a plain 48 px strip that held the handle and the close button. In `components/QuickPeek.tsx` that strip now lies over the picture, which runs to the rounded top edge. The poster, the title and the sheet's height are unchanged.
- The strip lets a drag through to the list. The close button uses `heroGlassFill`, the token for controls over artwork, and the handle is brighter so it shows on a picture.
- Only Discover's sheet has this strip; the library's own peek (`CinematicLift`) is untouched.
- Test: one case in `approvedMobileMockups.test.tsx`, failing before the change.
- Checks: `npx jest`: 977 of 977 passed in 125 files. `npm run typecheck`: no errors. Seen in the browser at 375 x 812 in dark and light, and with no picture. Not checked on a phone.

## 2026-12-30 — Taste comparison switch, and a sweep of 429 and 5xx errors

- **"Could not change taste comparison"** (user screenshot): same cause as the covers below. The live API does not know `share_taste`, so its answer lacks it and the app reports a failure. It works against the API in this branch. **Fixed by deploying the API, not by the app.**
- Every endpoint the app calls was checked on the live server. Missing: `profile/backdrops/...`, `library/.../posters/` and `users/<name>/taste/`. All eight sign-in endpoints answer. Also waiting for the deploy: the Discover length filter, your rating and theater format on library cards, "shows in common" in Followers, what a Community post is about, and the personal tint in End Credits. The app copes without them.
- App, `lib/errors.ts`: when the host answers with its own 5xx page, every screen now says "Glix isn't responding right now. Try again in a minute." instead of "Request failed with status code 503". Import and export errors on Profile use the same shared text.
- API: 96 endpoints were called with TMDB down, TMDB limited and bad input (4,800 calls). One 500 can be reached from the app: `discover/genres/` with TMDB down. `custom_exception_handler` now answers 502 with a clear message for any TMDB failure a view does not catch. Five texts written for logs ("Show 777 unavailable from TMDB and not cached.") are now plain words.
- Known, not changed: malformed requests (a list instead of an object, letters for an id) still answer 500 on about 20 endpoints. The app never sends them.
- Tests: `test_tmdb_down.py` (API) and one more case in `signInWaking.test.tsx`; each failed before its change.
- Checks: `pytest`: 391 of 391 passed. `npx jest`: 976 of 976 passed in 125 files. `npm run typecheck`: no errors.
- App release: EAS update on the `preview` branch for version 1.1.0 (no native change since build 5b5d9b8). `eas update` does not read `env` from `eas.json`, so `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_END_CREDITS_PREVIEW` must be set in the shell. The API is **not** deployed yet.

## 2026-12-29 — Sign-in, lists that open part-way down, blank rows; covers and posters need a server deploy

User-reported after the latest app build, with screenshots.

- **Profile cover and poster choice do nothing: the live server is older than the app.** The build came from `feat/end-credits-editions`; Render runs `main` (d7debbb, 5 December, 63 commits behind). On the live server `profile/backdrops/trending/`, `profile/backdrops/<kind>/<id>/`, `library/<kind>/<id>/posters/` and `users/<name>/taste/` answer 404, and `PATCH /profile/` ignores `appearance`. So covers, frames and bios are not kept, and `EditablePoster` hides its pencil because it gets no choices. No code change fixes this. **Deploy the API from this branch** (migrations 0021 and 0022 run on start). Against the new API on this computer a cover saves and reloads, and the pencil appears.
- **"Too many requests. Try again shortly." on sign-in.** That text only appears for a 429 without a wait time or a message. Glix's own limits always send both, so the refusal came from in front of our server, most likely Render while it was waking up (an inference; it was not captured live). Reads already waited and tried again; sign-in did not. New `postAuth()` in `lib/api.ts` does the same for username, Google and Apple sign-in, sign-up and password reset: at most two more tries. Real limits, wrong passwords and every other error are reported at once. `login.tsx` and `forgot-password.tsx` now use the shared error text instead of their own copies.
- **"Last watched" opened part-way down.** FlashList v2 follows its first visible row when the data changes, even at the top. In the browser, My Shows and My Movies stayed at 2600 px and My Anime landed at 1975. Each tab is now a new list that follows no row: `LibraryFrame.tsx` (the three library pages), Movies, Shows with its History, Followers / Following, Reviews and Theater diary.
- **Same cause, found in the sweep:** new posts above the screen after a refresh in Community, a comment you just wrote, a new Discover search or filter, and a title added to a list. Those lists no longer follow a row either.
- **Blank gaps in History.** The gaps were one row high and among the first 8 rows, the only ones drawn invisible until `EaseIn` faded them in. This was its third fault (1 and 26 December), so `EaseIn` and `useIntroWindow` are removed. The first rows no longer rise into place. Found by elimination, not reproduced on a phone.
- **Same cause, found in the sweep:** Achievements badges waited 60 ms times their position before appearing, so far badges were blank while scrolling. They now appear at once.
- **API, `WatchHistoryView`:** episodes marked together share one time and had no fixed order, so a page could repeat one and drop another. They are now ordered by show, then latest episode first. The response shape is unchanged.
- Tests: new `signInWaking`, `listStartsAtTop`, `listsFollowNoRow`, `rowsAlwaysVisible` and `achievementRows` (app), `test_history_order.py` (API). Each failed before its change. `easeIn.test.tsx` went with its component.
- Checks: `npx jest`: 975 of 975 passed in 125 files. `npm run typecheck`: no errors. `pytest`: 387 of 387 passed. In the browser at 390 × 844 with 120 shows, 200 episodes and 80 movies: "Last watched" opens at 0 with the newest first on all three pages; History has no hidden rows and no gaps, and its pages hold all 200 episodes once.
- Not verified: a real phone, a real refusal from Render, and live TMDB pictures in the two pickers (this computer has no key). The app fixes are JavaScript only, so an EAS update carries them.

## 2026-12-29 — Discover: no glass strip behind the header (dark)

- Asked for: remove the full-width glass that faded in behind the search bar and the Shows / Movies tabs while scrolling. Light theme lost it on 1 December; dark theme now matches.
- `app/(tabs)/discover.tsx`: the strip, its bottom line and the scroll listener that only served it are gone. The search bar, the filter button and the tabs keep their own glass.
- Tests: one added to `discoverErrors.test.tsx`; it failed before the change. Seen in the browser at 360 × 740 in dark theme, at the top and scrolled.
- Also fixed: `profileCoverPicker.test.tsx` left a delayed store save waiting, which fired after the file ended and made a random other test fail in full runs. It now flushes it, like the other test files that write to a saved store.
- Not verified: a real phone.

## 2026-12-29 — Discover: filter by length

- Asked for: an hour and minute filter for movies and shows in the Discover filter sheet. The user picked quick choices over typed or stepped lengths and approved the mockup (`docs/prototypes/2026-12-29-discover-length-filter.html`; spec in `docs/superpowers/specs/2026-12-29-discover-length-filter-design.md`).
- App: `components/DiscoverFilterSheet.tsx` has a new group between Sort by and Genre. Movies, "Length": Any length, Under 1h 30m, 1h 30m – 2h, 2h – 2h 30m, Over 2h 30m. Shows, "Episode length": Any length, Under 30m, 30 – 45m, 45m – 1h, Over 1h. `app/(tabs)/discover.tsx` shows the choice as a chip that can be removed. `store/discoverStore.ts` keeps it as `selectedRuntime` and drops it when switching between shows and movies, because the choices differ.
- API: `GET /api/discover/filter/` takes optional `runtime_min` and `runtime_max` in minutes (0 to 1000, otherwise 400) and passes them to TMDB as `with_runtime.gte` and `with_runtime.lte` (`core/views.py`, `core/serializers.py`, `core/services.py`). Without them nothing changes, so older app builds keep working. The response shape is unchanged.
- TMDB's trending list cannot filter by length, so Trending becomes Popular while a length is picked, as it already did for platforms and New releases. For shows, TMDB filters by the length of one episode.
- Tests: new `discoverLength.test.tsx`; additions to `discoverErrors.test.tsx` and `test_discover_availability.py`. Each new test failed before the change.
- Checks: API `pytest`, whole suite in four parts: 386 passed. App `npx jest`: 956 of 956 passed in 121 files. `npm run typecheck`: no errors. Seen in the browser at 360 × 740 with sample titles in place of TMDB: movies in light theme and shows in dark theme, the chip, removing it, and the switch from movies to shows.
- Not verified: live results from TMDB (this computer has no key) and a real phone. The API must be deployed before the app update: an older API ignores the length and returns unfiltered titles.

## 2026-12-29 — Light theme: white titles on the picture

- Asked for: titles you can read in the light theme. Three looks were shown in `docs/prototypes/2026-12-29-light-titles.html`; the user picked B, "White on the picture". Design note: `docs/superpowers/specs/2026-12-29-light-titles-design.md`.
- Cause: in the light theme the blurred artwork starts right under the photo with no page colour over it, so near-black titles lay on dark artwork (about 1.1:1 on black).
- App: new `components/TitleShade.tsx`. It draws one dark gradient behind the title block (72% black behind the words, then page colour), and `titleInk()` gives the light-on-dark colours for the words on it. Used by `app/show/[id].tsx`, `app/movie/[id].tsx` and `app/episode/[id].tsx`. `components/EpisodeRail.tsx` now takes its colours from the page, because the number strip lies on the photo too. Dark theme and pages without artwork are unchanged.
- Also fixed, after the user saw a thin line in the mockup: `components/ArtworkWash.tsx` could show a hairline at the photo's edge and at the end of the colour on uneven scales. Its layers now overlap by 1 px. This applies to every screen that uses it, in both themes.
- Tests: new `titleShade.test.tsx` (12) and one more in `artworkWash.test.tsx`. Each new behaviour failed before its change.
- Checks: `npx jest`: 948 of 948 passed in 120 files. `npm run typecheck`: no errors. In the browser at 360x740: the three pages in light theme with real artwork, the movie page on pure black and pure white artwork, a show without artwork, and the episode page in dark theme. No API code changed, so the API tests were not run again.
- Not checked: a real phone, the "Rewatching" line on the episode page, and larger system text.
- Found, not changed: the season page's small subtitle is still weak in the light theme over dark artwork (about 2.7:1 on black). The comments and list pages share that background.

## 2026-12-29 — Full check of the 28 December work: seven bugs fixed

- Asked for: one last check of everything committed and uncommitted since the last update: tests, bugs, UI and UX, performance and memory. Covered: commit `5cb4fd7` and the uncommitted widget work.
- Fixed on the server:
  - TV Time import (`core/services.py`, `core/tasks.py`): when TMDB answered 429 the import skipped the title for good. The import now waits and tries again, at most twice and 10 seconds each time. Page requests still fail at once.
  - Badges (`core/badge_constants.py`, `core/signals.py`, `core/tasks.py`): Century Hours, Marathon Runner and Hall of Fame were on the achievements page but no code awarded them. All hour badges now come from one list, `HOUR_BADGES`. Users who are already past the hours get them with their next watched episode.
  - Watchlist (`core/serializers.py`): every show that was never started cost two extra queries. The sample library went from 22 queries to 8, and the number no longer grows with the library.
- Fixed in the app:
  - `components/LibraryFrame.tsx` and My Shows, My Movies and My Anime: with nothing saved yet, the page said "No shows here yet" while loading and after an error. It now shows the loading rows, or the error with a retry.
  - `components/ProfileCoverPicker.tsx`: "My library" drew every title at once (400 cards for 400 titles). It is now a list that draws only what is near the screen.
  - `components/MonthlyBarStrip.tsx`: the monthly average divided the running year by 12. It now divides by the months so far.
  - `components/GenreGrid.tsx`: a genre name on two lines ("Action & Adventure") sat against the left edge of its tile. It is centred now.
- Tests: new `test_hour_badges.py` and `profileCoverPicker.test.tsx`; additions to `test_rate_limit_diagnostics.py`, `test_tvtime_import.py`, `test_watchlist_cache.py`, `libraryPages.test.tsx` and `approvedMobileMockups.test.tsx`. Each failed before its fix. The genre tile was compared on screen before and after instead. `jest.config.js` allows 60 seconds per test, because the default of 5 seconds failed the frame-by-frame animation tests whenever the computer was busy; `tour.test.tsx` and `auroraEdition.test.tsx` lost their own, now lower, limits.
- Checks: API `pytest`, whole suite in four parts: 380 passed. App `npx jest`: 935 of 935 passed in 119 files. `npm run typecheck`: no errors. `makemigrations --check`: no changes. `manage.py check`: no issues. An earlier Jest run at the same time as the API suite had 4 timeouts; the same tests pass alone.
- Looked at in the browser at 360 × 740 with made-up data (20 shows, 60 movies, very long names, an empty account): the four tabs, My Shows (list and grid), My Movies, show, season, episode, movie, comments, community, public profile, analytics, achievements, year in review, End Credits, lists, tour, settings and the profile editor, most of them in dark and light.
- Performance and memory: timers, listeners and endless animations in the changed screens are cleaned up; no leak found by reading the code. Endpoints take 0.02 to 0.54 seconds on the sample data once Redis is connected.
- Found, not changed:
  - Light theme: on the show, movie and episode pages the title lies on the blurred artwork, so with dark artwork it is dark text on a dark picture and hard to read. Older than this commit (`ArtworkWash`, 1 December). Needs a design decision.
  - The bottom sheets for profile, avatar, "add to list" and "copy to list" do not move up for the keyboard, so on an iPhone it can cover the fields and Save. Only `DiscoverFilterSheet` handles it.
  - A preset avatar shows on the profile pages only; comments, community and connections show the initials. Needs one more optional field from the API.
- Not verified: a real phone, the iPhone keyboard, frame rate and memory on a device, and pages that need TMDB (this computer has no key, so Discover's titles, cast and similar titles did not load). The Movie watchlist widget still needs a new Android build. Not committed, pushed or released.

## 2026-12-28 — Home screen widgets: polished Airing soon, new Movie watchlist

- Asked for: the Android Upcoming widget as it is but refined, and a new widget with the movies saved to watch, last added first. The working widget must not break. Spec: `docs/superpowers/specs/2026-12-28-home-widgets-design.md`; plan: `docs/superpowers/plans/2026-12-28-home-widgets.md`.
- Airing soon (`widgets/android/UpcomingWidget.tsx`): larger posters and text, the episode name, the date beside the day, "N this week", brighter times, "…" on cut text. Episodes, order, days left, times, tap targets, limits and messages are unchanged. Below 250 dp wide the poster and row text stay as small as before, without the episode name.
- Movie watchlist (`widgets/android/MovieWatchlistWidget.tsx`, `movieWidgetTask.ts`, `lib/movieWidget.ts`, `lib/movieWidgetSync.ts`): up to 20 unwatched movies in the groups Added today, This week and Earlier, with length and rating; a tap opens the movie. Below 250 dp wide it shows only the last added movie. It has its own saved data (`glix-movie-widget`) and its own request to `/movies/watchlist/`, and it redraws when the movie list in the store changes. Sign-out clears it after the other two widgets.
- Light and dark (`widgets/android/theme.ts`): both follow the phone's theme, not the one chosen in Glix. Up to 25 rows are drawn in both themes; a longer list is drawn once, in the phone's theme at that moment, because the library downloads every poster again for each theme and Android stops a refresh after about 30 seconds.
- Other files: one optional field, `episode_title`, in `lib/widgetPayload.ts`; the draw calls, the listener and the sign-out line in `store/watchStore.ts`; one early branch in `WidgetProvider.tsx`; one new entry in `app.json`. Next up, the iPhone drawings and the server are not edited.
- Checks: what the old widget showed was recorded in `upcomingWidgetFacts.test.tsx` before the first edit, and the same test passes after it. New tests: `upcomingWidgetLook`, `movieWidget`, `movieWidgetTask` (also run in Los Angeles and Auckland time). `widgetProvider.test.tsx` now looks inside the light and dark pair; its checks are the same. Full jest: 929 of 930 pass; the one failure, `skippedFrames` › "series complete", is a 5 second timeout that also happens on the code before this change. Typecheck clean. Both widgets were drawn from the real code in a browser, light and dark, at several sizes and with large text.
- Found on the way: a test that changes the store must end with `flushPersist()`. Otherwise its delayed write fails the first test of the next file on the same worker.
- Not verified: a real phone. The Movie watchlist widget needs a new Android build, because Android learns about widgets from `app.json` at build time. Not committed, pushed or released.

## 2026-12-28 — App refinement: library, Upcoming, episode, Discover, Profile, Analytics, Community and sign-in

- Asked for: every approved mockup built (Upcoming A "Colour rows", Profile A refined, Discover B and the rest), with a lighter version for slow phones. Spec: `docs/superpowers/specs/2026-12-28-app-refinement-design.md`; plan: `docs/superpowers/plans/2026-12-28-app-refinement.md`.
- List and grid: one button whose icon turns from rows to tiles (`ViewToggle.tsx`), on the Shows, Movies, My Shows, My Movies and My Anime pages. Grid cards: clean posters for shows, poster tickets for movies.
- My Shows, My Movies, My Anime: coloured rows with a season bar and the next episode, tickets with your rating and date, and shelves by progress in the grid (`LibraryFrame.tsx`, `LibraryShowRow.tsx`, `LibraryMovieRow.tsx`, `LibraryCards.tsx`, `lib/libraryShelves.ts`).
- Upcoming: rows take the colour of their poster and the next release stands out with a countdown; grid by day; calendar with posters, ticks for watched and a dot for missed (`UpcomingRow.tsx`, `UpcomingDay.tsx`, `UpcomingCountdown.tsx`, `CalendarGrid.tsx`, `lib/upcomingLayout.ts`, `lib/calendarDays.ts`, `lib/useNow.ts`).
- Episode page: the photo melts into the page, an episode rail and the next episode under the Watched button, cast faces for the MVP vote. Season page: progress ring and the next episode.
- Discover: wide streaming cards with the service logo and an add button, outlined Top 10 numerals, posters with rating and year. The separate search page (`app/search.tsx`) is removed: nothing opened it, and its test for late answers now covers the Discover search.
- Profile: one Library block of four tiles (`LibraryPockets.tsx`), then Badges and one Insights card. Community appears once. Analytics and Statistics are one page; `/statistics` redirects there. Year in Review fits all 12 months (`BarRow.tsx`).
- Community: each comment names its show and episode and opens it. Comments on episodes now appear in the feed, but only for episodes you have watched. A spoiler is not drawn until opened and says what it spoils. "View 1 reply" replaces "View 1 replies". The comments page takes its show's colour. Followers show how many shows you share. Create account and reset password carry the logo and glow (`PageHead.tsx`, `AuthHead.tsx`).
- API, all additions optional for older app builds: watchlist `my_rating` and `theater_format`; episode detail `watched_at`, `comment_count` and `show.total_seasons`; comment feed `about`; follower lists `shows_in_common` (one query a page, null for private people). No migration.
- Slow phones and Reduce Motion: `prefersStill()` keeps the same layout and actions with still icons, no spreading posters, no fades and smaller Discover pictures.
- Removed because these changes left them unused: `LayoutToggle`, `TabPill`, `FloatingFilterButton`, `BorderBeam`, `MVPVotingSheet`, `ContinueWatchingCard`, `ReactionSummary`, and `upcomingCountdown` in `lib/dateFormat.ts`. `formatCountdown` there is now used only by its own tests.
- Checked: `npm run typecheck` clean; `npx jest` 899 of 900 pass (the one failure is named below); `pytest` 367 pass. Web preview with sample data against the approved pictures at 390 and 360 wide, dark and light, and with Reduce Motion.
- Known, not from this work: the `skippedFrames` "series complete" test times out at 5 seconds, as it did before; the watchlist still makes two extra lookups for each show you never started (`get_last_watched_at`).
- Not verified: a real phone, and the automatic slow-phone switch on a real slow phone. Not committed. The new API fields need a backend deploy before the app shows them.

## 2026-12-28 — Themed icon traced from the real logo, and iPhone light, dark and tinted icons

- Asked for: a themed icon closer to the original, and a logo variant for each phone's icon styles. Replaces the simplified themed drawing in the entry below.
- `client-mobile/assets/adaptive-icon-monochrome.png`: redrawn. The outer rings, the orbit and the lower loop are traced from the lines in `Glix.png`; the lens ring, dial ticks (40, fewer than the original) and pupil arc are drawn to match, with soft glass shading as partial transparency.
- `client-mobile/assets/ios-icon-light.png`, `ios-icon-dark.png` (transparent, iOS adds its own dark background) and `ios-icon-tinted.png` (greyscale) are new, wired through `ios.icon` in `client-mobile/app.json`. The logo fills 80% of the width and the square border drawn inside the old icon is gone.
- Not changed: `icon.png` (still the fallback), the favicon, the splash and the login logo.
- Limit: brand styles such as ART+, Flux and Radiance on OPPO and OnePlus phones are drawn by the phone maker for apps it supports. An app can only supply the colour and one-colour layers.
- Checked: simulated masks cut 0% in six shapes, 0.46% in the 7-sided cookie, about 23% in a wide oval. Expo's own Android and iPhone icon generators ran on the real `app.json` in a scratch folder and wrote every variant. `npm run typecheck` clean; `npx jest` 106 suites / 806 pass (30-second test limit, two workers per half).
- Not verified: a real phone. A launcher that ignores partial transparency would show the glass shading differently. Needs a new store build. Not committed.

## 2026-12-28 — Android icon fits every launcher shape, plus a themed version

- Asked for: "resize and themed", sharper and more refined. Before, `adaptive-icon.png` was a copy of `icon.png`: the logo was about 694 x 717 px where Android normally shows only the middle 683, so every shape cut its outer ring. The layer behind it was white.
- `client-mobile/assets/adaptive-icon.png`: rebuilt at 2048 x 2048 from the full-size artwork (`Glix.png`, 1254 px). Transparent, no tile or border, lines slightly heavier, logo sized to Android's 66 of 108 dp safe circle.
- `client-mobile/assets/adaptive-icon-monochrome.png` (new): a simplified one-colour drawing (ring, orbit, lens) for themed icons on Android 13 and later. The fine glass rings and dial ticks are left out because they vanish at icon size.
- `client-mobile/app.json`: `android.adaptiveIcon.monochromeImage` added, `backgroundColor` `#ffffff` to `#000000`.
- Not changed: `icon.png` (iPhone), the favicon, the splash and the login logo.
- Checked: simulated masks cut 0% of the logo in circle, squircle, rounded, square, teardrop and arch, 0.15% in the 7-sided cookie. A wide oval (72% high) still cuts about 26%; accepted, since fitting it would make the logo tiny everywhere else. Expo's own icon generator ran on the real `app.json` in a scratch folder and wrote the foreground, monochrome and `ic_launcher.xml` files. `npm run typecheck` clean. `npx jest` in two halves next to the typecheck: 790 of 806 passed, 16 failed in 8 files, and every failure reason logged was the 5-second timeout. Those 8 files passed when rerun with less load (`skippedFrames` needed a run of its own).
- Not verified: a real phone or launcher. Android 7 and older show the logo smaller, because they draw the whole canvas. Needs a new store build; `eas update` cannot change an app icon. Not committed.

## 2026-12-26 — Movies hub: two big tabs

- Asked for: option A of the mockups. Design: `docs/superpowers/specs/2026-12-26-movies-hub-tabs-design.md`.
- `app/(tabs)/movies.tsx`: the three pills became two tabs, Watch next and Watched, 50 high like Shows and Discover (`SegmentedControl large`). List/grid is one 50 by 50 button beside them, so the controls use one row instead of two.
- Watched now always shows the most recently watched movie first. The Last watched tab was that same list in that order, so it is gone. Before, Watched was ordered by when the entry last changed. My Movies and Anime under Profile keep their Last Watched filter.
- `components/tour/`: the practice Movies hub and the button guide follow. The guide now has 44 buttons, not 45.
- Links that open a tab still work: `highlightFilter` accepts `WATCH_NEXT` and `WATCHED`. Nothing in the app sent `LAST_WATCHED`.
- Checks: new `moviesTabs.test.tsx` (4) and one more test in `tour.test.tsx`; all five failed first. `npm run typecheck` clean. Full `npx jest --testTimeout=20000` in two halves: 805 of 806 passed; `skippedFrames` "series complete" ran out of time while the web build was running, and passed when run again alone. Expo web build: both tabs, the order, list and grid, and the guide's Movies page at 360 wide in dark; Watch next at 320 wide in light.
- Not verified: a real phone (haptics, TalkBack/VoiceOver, large text).

## 2026-12-26 — New-user tour and a guide to every button

- Asked for: the tour from the mockup, all of it, for first-time users, skippable, and reachable again from Settings. Design: `docs/superpowers/specs/2026-12-26-new-user-tour-design.md`.
- New route `app/tour.tsx`. `/tour` runs once, right after "Add a few shows": a welcome, four moves the user does with their own hands (tick an episode; open the hourglass; tap Upcoming; hold a poster and save it), and a closing ticket. Skip is on every step. `/tour?mode=steps` and `/tour?mode=guide` open the moves or the button guide directly and go back to where they were opened.
- The guide puts a lime dot on all 45 buttons of the four hubs. A tap explains the button and never uses it; "Next button" walks through all of them.
- New `components/tour/`: `content.ts` (every text and sample title), `Practice.tsx` (the four hubs from the app's real parts, with sample data in local state), `Spotlight.tsx` (the dark layer with a gliding light), `Scenes.tsx` (welcome, ticket, flying poster). Nothing is saved or sent. On the first run the practice rows are the shows the user just picked.
- `app/onboarding.tsx`: the three text slides, their dots and the swipe are gone. The show picker, Skip and the retry card stay, and it now ends at `/tour`. `app/settings.tsx`: new Help section with "Take the tour" and "What every button does". `app/_layout.tsx`: the route, without the back swipe. `components/IconTabs.tsx`: optional `wrap` around each icon, used only by the tour.
- Reduce Motion and slow phones: same steps, nothing glides, pulses or flies. The pulse stops in the background. With a screen reader every step has a "Do it for me" button and nothing moves on by itself.
- Found while clicking through and fixed: the light stayed on the pressed button and hid what the tap had changed, so it now opens onto the result; a sample movie named Oppenheimer had the poster of Dune: Part Two, and now has the right name; guide dots were cut off on Profile's numbers; "Countdown" touched its neighbour on the ticket at 320 wide.
- Checks: new `tour.test.tsx` (11) and `settingsHelp.test.tsx` (2), `onboardingRecovery.test.tsx` updated. The tour and onboarding tests failed first; the Settings test was written after its code. `npm run typecheck` clean. Full `npx jest --testTimeout=20000` in two halves: 801 of 801 passed. With Jest's normal 5 s limit two older tests time out on this computer (`skippedFrames` "series complete", `ratingReviewCard` share). In the Expo web build: onboarding to tour to home, Skip, both Settings entries and back, all four moves, the ticket, the guide on all four hubs, dark and light, 320, 360 and 390 wide, and Reduce Motion.
- Not verified: a real phone (hold gesture, haptics, Android back button, TalkBack/VoiceOver, large text). The show picker was seen with sample posters only, because the local movie database returns no titles.
- Keep in mind: a hub that gains or loses a button needs the same change in `components/tour/content.ts` and `Practice.tsx`. Users who already have an account do not get the tour on their own; they find it in Settings.

## 2026-12-26 — Main tabs 50 high, and a sub-menu of icons that open

- Asked for: the Shows hub's Watch list/Upcoming and Discover's Shows/Movies at the same height, 50, with bold words, because they are the main control of the page. Under them on the Shows hub, a quieter sub-menu of icons where the selected one opens to show its name. Design: `docs/superpowers/specs/2026-12-26-hub-tabs-50-design.md`.
- `components/SegmentedControl.tsx`: new optional `large` (50 high, radius 14 with an 11 pill inside, words 16.5 bold). Only the Shows hub passes it; every other screen that uses the tabs is unchanged.
- New `components/IconTabs.tsx`: a row of icons, the selected one in a soft grey box with a lime icon and its name. 36 high boxes in 48 high touch areas. The name slides open in 280 ms, instantly under Reduce Motion and on slow phones. On a narrow phone the closed icons go from 44 down to 36 wide so the open name is never cut.
- `app/(tabs)/index.tsx`: Watch next, Been a while, Not started and History are now `IconTabs` (same keys, so notification links still land on the right section). List/grid became one button at the end of the row, hidden on History as before. Upcoming's List/Grid/Calendar uses the same row. `FilterPill` and `LayoutToggle` are no longer used here, but other screens still use them.
- `app/(tabs)/discover.tsx`: Shows/Movies went from 52 to 50 high and from 13 to 16.5 bold words, icons kept.
- New-user tour: mockup only, nothing built. `docs/prototypes/2026-12-26-new-user-tour.html` has four hands-on steps and a "?" button guide that explains 40 buttons.
- Fault found while checking and fixed: at 320 wide the open name squeezed its own icon away.
- Checks: new `__tests__/hubTabs.test.tsx` (6), each new behaviour failed first. `npm run typecheck` clean. Full `npx jest` in three shards: 786 of 787 passed. The one failure is `skippedFrames` › "series complete", a time-out: it needs 5.2 s alone against Jest's 5 s limit, passes with a longer limit, and uses nothing changed here. In the Expo web build against the local API with sample shows, dark and light: tabs measured 50 on both hubs, all four sections, list/grid, Upcoming's three views, and widths 320, 360 and 390.
- Not verified: a real phone (the slide, the haptic, large text sizes), and Discover with real titles, because the movie database could not be reached from this computer.
- Noticed, not changed: `/discover/genres/` answers 500 when the movie database is unreachable, where `/discover/releases/` answers 502. The Movies hub still has the older pills. The Expo web preview stops on `import.meta` and has no secure storage, so it was patched in the page only.

## 2026-12-26 — Slow phones: nothing ends wrong, and decoration holds still

- Reported: the first card of a list could stay invisible on a slow phone. Every animated component in `client-mobile/` was then checked for the same two questions: does it end right when frames are skipped, and is it too heavy for a weak phone.
- Faults fixed. A normal phone could hit them too, a slow one much more easily:
  - `components/EaseIn.tsx`: a row whose whole fade was skipped stayed invisible. It now writes its finished state.
  - `components/MoviePosterCard.tsx` (Movies, grid view): when the store refused a tick, because the last save for that movie was still running, the faded poster never came back. It now returns, ready to tick again.
  - `components/ThemeReveal.tsx`: tapping Light then Dark while the circle was still growing ended on Light. The last tap now wins.
  - `components/EndCreditsStory.tsx` (years without an edition): a hold that began before the first frame stopped the story for good. It now carries on after release.
- Slow phones get the still version of decoration. `lib/motion.ts` has a new `prefersStill()`: Reduce Motion is on, or `isLowEndDevice()`. `usePrefersReducedMotion()` now returns it, so every screen that already had a Reduce Motion version uses it on slow phones: hub glow, loading shimmer, poster wall, border beam, badge tilt, count-ups, hero parallax and autoplay, sheets, all End Credits editions. `EaseIn`, `AutoHeight`, `posterFlight`, `ThemeReveal`, `UpcomingGroupCard` and the confetti in `CompletionCelebration` ask it directly. `CinematicLift` skips the real Android blur there, and `TimeWatchedCard` no longer counts up unseen.
- Kept on slow phones, because it answers a touch: button press, watched tick, episode reel slide, ticket tear, tab pill. These read `isReduceMotionEnabled()`, which still means the phone's own setting only. End Credits cards turn by tap or swipe there.
- `isLowEndDevice()`: under 3 GB of RAM or Android older than 9, as before. On iPhone the limit is now 2.5 GB, because 3 GB iPhones are fast enough. A 4 GB budget Android phone is not counted as slow: it keeps the full motion.
- Tests: new `__tests__/skippedFrames.test.tsx` (7) and `__tests__/slowPhone.test.tsx` (8), plus `easeIn`. The tests for each fault and for the slow-phone version failed before the change. The four frozen-entrance checks and the confetti check are guards and were not seen failing. `easeIn` and `posterFlight` now stand in for `prefersStill`.
- Checks: `npm run typecheck` clean. `npx jest` in two shards passed 781 tests across 102 suites. In the Expo web build with sample data, as a normal and as a 2 GB phone: Shows and Settings on both, Movies on the slow one. Nothing moves while idle on the slow phone, the glow still moves on the normal one. A refused grid tick faded out and came back. Light then Dark in quick succession ended on Dark on both. The episode tick still advanced the reel on the slow phone. End Credits, Discover, the peek and the celebrations were covered by tests only.
- Not checked: a real phone, slow or fast. No backend change, no new dependency.

## 2026-12-25 — Reads wait out a waking server instead of showing a 429

- Reported: "Request failed with status code 429" on Shows. That text means the response had no `detail`, and every 429 from our Django code has one, so it did not come from the Glix limit. The likely source is Render's layer while the free server wakes (a request to the sleeping server took 75 s). This is an inference: no live 429 was captured, and Render's free-tier page does not mention one.
- In `client-mobile/lib/api.ts`, a GET that gets a 429 with no Glix source header and no `detail` now waits for `/health/` and is sent again, at most twice. This covers every screen that reads through `api`, not only Shows. Reads that fail together share one health poll. A Retry-After of up to 60 seconds is respected. Glix and TMDB limits, longer cooldowns and all writes are still not retried. A read is dropped if the account signs out during the wait.
- `client-mobile/lib/warmup.ts` now builds the health URL per call, because `api.ts` imports it.
- Verification: `client-mobile/__tests__/wakingServer429.test.ts` (9 tests). The retry tests failed before the change. The shared-poll and sign-out tests fail when their guard is removed. `npm run typecheck`, all 764 Jest tests across 100 suites and `git diff --check` passed. No backend change.
- Unverified: a real wake-up on a phone. Marking an episode while the server wakes can still fail with a message, because writes are not repeated.

## 2026-12-25 — Episode reel cards on Shows, ticket cards on Movies

- Shows watch list (`components/ShowRow.tsx`, new `EpisodeReel.tsx`, `lib/episodeReel.ts`): larger poster, two-line title, a readable air date in place of the "4300 DAYS AGO" tag, and a strip of the season's episodes with the next one framed. The strip slides on each tick. Years used as season numbers and four-digit episode numbers fit.
- Movies page (`components/MovieRow.tsx`, new `lib/ticketPath.ts`): Watch Next is a full ticket with year, running time and check on a tear-off stub. Watched and Last Watched are used tickets: the gap holds the tick and the watched date. Marking tears the stub off, undo slides it back. The shared tick is `components/WatchTick.tsx`.
- `store/watchStore.ts`: marking a movie now sets `watched_at` at once and undo clears it. Before, a just-marked movie had no date until the next refetch. `SwipeWatched` has an optional `clip` prop so the stub can leave the card. Loading and missing-data rows match the new sizes. No backend change, no new dependency.
- Checks: `npm run typecheck` clean. `npx jest` in two shards passed 764 tests across 100 suites; `watchRowCards` was rerun after adding its Reduce Motion test, 12 of 12. In the Expo web build with sample data, dark and light, 360 and 390 px wide: tick, tear, undo, swipe, highlight, refused save, three fast taps, season rollover, unreleased, missing data and very long values.
- Not checked: a real phone (frame rate, haptics, large system text, screen reader). Rows below a removed movie still jump up instead of sliding, as before.
- Seen: on a slow phone `components/EaseIn.tsx` could leave a list's first card invisible, with the old row too. Fixed on 2026-12-26. Design: `docs/superpowers/specs/2026-12-25-episode-reel-and-movie-ticket-design.md`.

## 2026-12-24 — Profile covers and avatar customization

- Added ProfileCustomizationSheet, ProfileCoverPicker and ProfileAppearance for the Profile tab and public profiles. Covers scroll with the header and replace the halo only while a cover is set. Updated Settings data stays compatible with existing remote avatars.
- Bundled 13 original avatar portraits and an initials option. The editor previews the selected avatar, bio, backdrop crop, frame and earned badge. Save persists appearance on the account. Public profiles show saved preferences.
- Added profile appearance to the owner and public APIs, validated editable fields and badge ownership, and exposed trending titles and TMDB backdrops. Migration 0022_profile_appearance applied to the local database.
- Ran npm run typecheck, the four profile appearance tests, Django system and migration checks, and git diff --check. The interactive previews verified both cover modes, scrolling, portrait filters, Save and visitor presentation at widths down to 360px. npx jest --runInBand --silent --testTimeout=30000 passed 727 tests across 97 suites. venv/Scripts/python.exe -m pytest -q --create-db passed 362 tests. No connected device or live catalog validation.

## 2026-12-23 — Swipe to watched, library posters, taste comparison and Upcoming labels

- Mobile Shows and Movies list rows now use SwipeWatched for eligible left swipes with the original tick feedback and a five-second Undo. The existing circle, grid and long-press actions remain. dateFormat, the Shows tab and UpcomingGroupCard use Aired or Time unconfirmed, preserving earlier-day labels.
- EditablePoster and libraryPosters add device-local, account-scoped cover choices to saved title details, library rows and grids, library peeks, personal lists, history and profile collections. The authenticated library posters endpoint checks membership before TMDBService retrieves choices.
- Settings, watchStore and TasteComparison on other users' profiles add an opt-in animated match with shared favourites. The API checks both accounts on each read. UserProfile.share_taste defaults off. Migration 0021_taste_opt_in applied locally. Updated profile serializer, services, profile and social views, URL routes and tests.
- npm run typecheck passed. npx jest --runInBand --silent --testTimeout=25000 passed 723 tests across 96 suites. venv/Scripts/python.exe -m pytest -q --create-db --maxfail=2 passed 360 tests. Browser demo checked with sample data. Physical device gestures, haptics, live poster delivery and multi-device behaviour remain unverified. No deployment.

## 2026-12-23 — Poster transitions, season completion, interactive ratings and Last Time

- Mobile only. PosterFlight animates measured movie and show poster taps over the stack. Library, Discover, search, history, profile, year review and custom list entry points retain their routes. RatingReviewCard previews half stars and commits a drag on release.
- episodeMilestones, watchStore, the season screen, SeasonCelebration and the root layout handle confirmed season finishes. Series completion takes priority. A returning show's latest season waits for evidence of a later season to avoid celebrating weekly catch-up.
- Show details now hosts LastTime above progress after 14 days away. It requests up to three prior watched summaries on expansion and links to the next aired episode. Active rewatches are excluded. No API or persistence changes.
- Mobile checks included posterFlight, watchStore and ratingReviewCard tests. npm run typecheck passed. A parallel Jest run hit the review-sharing timeout. npx jest --runInBand --silent --testTimeout=20000 passed all 716 tests in 95 suites. Browser comparisons use sample data. Physical device transitions, haptics and live recap latency remain unverified.

## 2026-12-23 — Cinematic Lift for recommendations, search and library

- Shared the Discover animation in `client-mobile/components/CinematicLift.tsx`. `TitlePeekPressable.tsx` and `usePosterHold.ts` support movie and show recommendations, Discover search results and matches, and the shows-only Search route. `DiscoverPosterPeek.tsx`, `QuickPeek.tsx`, `MovieRow.tsx` and `ShowRow.tsx` reuse the motion with their respective actions. Existing library cards, including those in profile grids, inherit it. The hero sheet and highlight gestures retain their behavior.
- Extended `client-mobile/__tests__/discoverPosterPeek.test.tsx` for both media types, filters, recommendation navigation and library actions. Typecheck and 712 Jest tests across 94 suites passed. Phone rendering, haptics and blur remain unverified. Additional screen concepts are previews only.

## 2026-12-23 — Discover Cinematic Lift

- In `client-mobile/app/(tabs)/discover.tsx`, enable poster holds on For You, releases and all feed rows for movies and shows. `HorizontalMediaList.tsx` measures the poster. `DiscoverPosterPeek.tsx` lifts it after a 380 ms hold, starts revealing details after 140 ms and respects Reduce Motion. `QuickPeek.tsx` shares watchlist state and actions. Hero and Analytics interactions stay unchanged.
- `client-mobile/__tests__/discoverPosterPeek.test.tsx` initially failed before implementation and now covers both segments, navigation, saving, dismissal, hold timing and cancellation. Typecheck and all 704 tests across 94 suites passed. Native animation, haptics and blur remain unverified on a phone.

## 2026-12-23 — Discover Quick Peek eye button

- In `client-mobile/components/HeroCarousel.tsx`, replaced the labeled Quick Peek pill with a 21-point eye in a 48-point circle matching View Details. Kept the accessible name, action and existing modal.
- Extended `client-mobile/__tests__/heroCarousel.test.tsx`. The new style assertion failed before the change. Typecheck and all 701 Jest tests passed. Device rendering remains unverified.

## 2026-12-23 — Discover For You spacing

- In `client-mobile/app/(tabs)/discover.tsx`, lift the populated For You row by 38 layout points only beneath a hero. Existing hero controls and other list styles are unchanged.
- Added coverage in `client-mobile/__tests__/discoverErrors.test.tsx` for feeds with and without a hero. The new check failed before the change. Typecheck and all 701 Jest tests passed. Exact device appearance remains unverified.

## 2026-12-23 — Duplicate reads and TMDB rate limits

- Shows focus can share a current Watchlist read or reuse a successful read for 60 seconds. Episode changes invalidate reuse. Manual, release-time and post-mutation refreshes still fetch. Discover requests For You once per active segment and watch version, with explicit refresh and retry available.
- Account reset invalidates Watchlist reads and cancels For You so late results cannot repopulate those stores after logout.
- Discover feed, genre covers, filters, providers and releases, avatar options and uncached show and movie adds preserve TMDB 429 responses and send the source, request reference and Retry-After when available. Streaming releases continue to serve usable fallback data.
- Changed Shows, Discover, their stores and session reset in `client-mobile/`. Backend changes are in `core/exceptions.py`, `search_views.py`, `views.py`, `profile_views.py` and `release_sources.py`. Watchlist payload and persistence schema are unchanged.
- Verification: `npm run typecheck`, 700 Jest tests across 93 suites, 357 Django tests with real PostgreSQL migrations and an in-memory cache, and `git diff --check` passed. The focused mobile run covered 70 tests, including logout, manual refresh, watched progress and retry behavior. Render, live Redis and physical-device behavior remain unverified.

## 2026-12-23 — Discover glass control layering

- The search placeholder, search icon and filter icon now paint above the existing Discover glass. The blur and tint ignore pointer input, and the placeholder uses the existing secondary text color.
- Updated `client-mobile/app/(tabs)/discover.tsx`.
- The local Expo web check reproduced the blocked search field and covered icon before the fix. After the fix both controls received clicks in dark and light themes, and searching for Arcane returned its title row in each theme. The captures use sample data. Native phone rendering was not checked.
- `npm run typecheck`, `npx jest --maxWorkers=3 --testTimeout=60000 --silent` and `git diff --check` passed. Jest reported 92 suites and 687 passing tests, with a worker teardown warning.

## 2026-12-23 — Episode cache and rate-limit recovery

- Season refreshes keep the cached episode ID and related watch history, rewatch ticks, interactions and notification timestamps when TMDB supplies a replacement ID for the same slot. Existing IDs with ambiguous numbering are retained and logged. A missing TMDB season no longer interrupts refresh or notification processing for other cached episodes.
- Glix and TMDB HTTP 429 responses carry a source and request reference. The backend logs the route, source, retry delay and Render request ID. The app logs the response source when present and omits query strings, bodies and credentials. Search and Browse keep loaded pages and offer a targeted retry. Import respects Retry-After. Season ticks share reconciliation reads and overlapping Movie Watchlist reads discard older responses.
- Main files: `backend/core/services.py`, `tasks.py`, `search_views.py`, `exceptions.py`, `rate_limit_diagnostics.py` and `config/settings/base.py`. Mobile changes are in `client-mobile/lib/{api,errors,migration}.ts`, `store/{discoverStore,watchStore}.ts`, Discover and Season.
- Verification: `venv/Scripts/python.exe -m pytest -q --tb=short` passed 345 tests on an isolated PostgreSQL database. `npm run typecheck` and `npx jest --maxWorkers=3 --testTimeout=60000 --silent` passed, including 695 tests across 93 suites. `git diff --check` passed. Render deployment, on-device logging and real-device retry behaviour remain unverified.

## 2026-12-22 — Discover, movie analytics and achievement mockups

- Discover now shows recent searches and curated suggestions, compact search results, and removable applied filters above a two-column results grid. Recent queries are stored with the account-scoped Discover cache, with a five-query limit and clearing on sign-out. Removing an availability filter preserves explicit sort choices and other filters.
- Featured titles can open Quick Peek with the existing watchlist actions and title routes. Movie analytics opens its current-year chart on the current month and supports bar taps and previous/next month controls. Unlocks and earned achievements use a shared full-card tilt and glare treatment that stops under Reduce Motion or when the app goes into the background.
- Main files: `client-mobile/app/(tabs)/discover.tsx`, `client-mobile/store/discoverStore.ts`, `client-mobile/components/DiscoverFilterSheet.tsx`, `HeroCarousel.tsx`, `QuickPeek.tsx`, `MonthlyBarStrip.tsx`, `BadgeUnlockModal.tsx` and `TiltBadge.tsx`, plus the analytics, achievements and root routes. Implementation spec and plan are in `docs/superpowers/`.
- Verification: `npm run typecheck` and `npx jest --maxWorkers=3 --testTimeout=60000 --silent` passed (92 suites, 687 tests). `git diff --check` passed. Phone rendering, screen-reader output and native gestures remain unverified.


## 2026-12-22 — Glix mobile audit refinements

Season episode rows wrap titles to two lines and give the original watch checkmark its own 48 × 48 point control with the full episode name. Opening details, revealing the synopsis, and changing watched state are separate actions. Upcoming keeps List, Grid, and Calendar in place with 34 × 30 point buttons, two points larger per dimension.

Onboarding scrolls its posters vertically with a hidden scroll indicator and a fixed footer. A failed add can be retried on its own, or the user can continue with the titles already saved. The bottom tabs use the existing light and dark theme colors for a more translucent glass surface and stronger inactive icon contrast. Android accessibility activation calls the existing tab navigation path.

Updated `client-mobile/components/EpisodeRow.tsx`, `client-mobile/app/(tabs)/index.tsx`, `client-mobile/app/onboarding.tsx`, `client-mobile/components/LiquidTabBar.tsx`, and the related mobile tests. The approved design and plan are in `docs/superpowers/{specs,plans}/2026-12-22-glix-mobile-audit-refinements*.md`.

`npm run typecheck` passed. `npx jest --maxWorkers=3 --testTimeout=60000 --silent` passed all 91 suites and 680 tests. All seven episode-row and season-timing tests also passed in America/Los_Angeles. Regression checks reproduced the original episode-row focus issue and onboarding's early exit after a partial save. The Android tab color calculation exceeded 3:1 for black and white backdrops in both themes. Native-device layout, larger system text, VoiceOver and TalkBack, and physical-device glass rendering remain unverified.

## 2026-12-19 — Simplified Plan your watch

The show-detail planner now has one finish result, a collapsible What to watch picker, and a switch between daily time and whole episodes. The picker supports Up next, Everything left, Whole series, and individual seasons with rewatch for completed seasons. Selecting an uncached season loads that season with the existing endpoint and offers retry if it fails. Watch days and runtime details expand on demand.

Both pace amounts, the selected mode and watch days persist. Older settings keep their time and days. The plan respects local release days and reports a catch-up date for available episodes when the full finish is pending. Undated and uncached episodes contribute to the workload without implying a release day. The planner uses current show details for release dates and the watchlist for watched progress.

Updated `app/show/[id].tsx`, `components/SeriesWatchCalculator.tsx`, `lib/watchPlan.ts`, `store/preferencesStore.ts`, and their mobile tests. The approved design and plan are in `docs/superpowers/{specs,plans}/2026-12-19-simplified-watch-planner*.md`.

`npm run typecheck` passed. `npx jest --maxWorkers=3 --testTimeout=60000 --silent` passed all 89 suites and 675 tests. All 36 planner and date tests also passed in the America/Los_Angeles time zone. Physical-device layout, large text, and screen-reader interaction remain unverified.

## 2026-12-19 — Rotating review phrases and Absolute cinema reaction

The private review card on show and movie detail now picks one of five phrases per half-star score and skips the last phrase used for that score on the open card. Absolute cinema adds a decorative gray-haired face with two raised palms in both themes. Existing reviews reopen with the default verdict, which share images also use. A failed rating save restores the previous score and phrase. Ratings and notes keep the existing API contract.

Updated `client-mobile/components/RatingReviewCard.tsx`, `client-mobile/lib/reviewShare.ts`, and their two test files. The design and plan are in `docs/superpowers/{specs,plans}/2026-12-19-review-rating-phrases*.md`.

`npm run typecheck` passed. `npx jest --maxWorkers=2 --testTimeout=60000` passed all 89 suites and 667 tests, including both themes, half-star selection, note protection, and failed-save recovery. The new card tests reproduced the fixed-label behavior before the change. All 50 app phrases match the approved demo. Real-device emoji rendering, large text and VoiceOver/TalkBack are unverified.

## 2026-12-19 — Shared pictures: posters no longer at risk of going missing on Android

**What was wrong.** The standard End Credits picture and the review picture (poster, card, ticket) drew their posters with `expo-image`. On Android 8 and newer Glide may hand out hardware bitmaps for those, and `react-native-view-shot` draws into a software canvas, which cannot draw them. Neither picture waited for its posters either. Found by reading the library sources (Glide 4.16 `DecodeJob`, view-shot `ViewShot.java`), not seen on a phone.

**What changed.**
- New `components/SharePoster.tsx`: React Native's `Image` for artwork in a captured picture, and `postersReady()`, which waits for it (4 s at most). Used by `EndCreditsShareImage`, `ReviewShareImage` and the six editions (`endCredits/shareKit.tsx`, whose own copy is gone).
- `EndCreditsStory` and `ReviewShareSheet` wait before capturing, and capture nothing if closed while waiting.
- Blurred backgrounds stay on `expo-image`: blurring makes a plain bitmap. The Year in Review card has no pictures.

**Checks.** New `__tests__/sharePosters.test.tsx`: 6 of 7 red before, all green after. `npm run typecheck` clean; `npx jest` 89 suites, 663 tests, all pass. Both pictures looked at in a browser, with and without posters: same look as before.

**Not verified.** The real capture on an Android phone (in `docs/qa/2026-12-11-end-credits-device-checklist.md`).

## 2026-12-19 — End Credits: the last page is the picture you share; Night range; new year order; AGENTS.md

**Share pages (all six editions, three looks each).** The last page now shows the exact 360 x 640 picture that "Share" sends, at 1080 x 1920, with the year's posters and up to five top titles. Before, the picture had no poster and named one show at most. Spec: `docs/superpowers/specs/2026-12-18-end-credits-share-page-design.md`.
- **Terrain:** posters stand as a mountain range in front of the sunrise. **Mixtape:** a record sleeve and track list. **Roll Credits:** a film one-sheet with "The End", a film strip and the cast. **Box Office:** a lit sign, three framed posters, a letterboard and the ticket. **Late Night:** the #1 show on a TV and the programme guide. **Aurora:** posters fanned out in the light over glass.
- **Shared parts:** `components/endCredits/shareKit.tsx` (page frame, poster, names, one share action that replaces six copies) and `topTitles` / `yearTotals` in `lib/endCreditsFacts.ts`. Fewer than five shows: films fill the places, marked "+". No poster: a tile with the title, in black or white by contrast. One to four titles: the names, posters and TV grow, so a thin year fills the picture too.
- **Posters on Android:** the pictures use React Native's `Image`, not `expo-image`, because the capture draws in software and cannot draw the hardware bitmaps Glide hands out. Share waits up to 4 s for posters.
- **Box Office, last page:** its cards are narrower than the screen, so the last one could never scroll into place (47 px short on a 390 px phone) and stayed tilted and off centre. `shells/PagerShell.tsx` now makes the last page as wide as the screen; new test, red before and green after. Late Night uses the same pager without `peek` and is unchanged.
- Found on the way: in Mixtape the picture's entrance wrapper swallowed taps, so "back" stopped working on the last page. Fixed, covered by the existing test.

**Terrain, Night range.** The mountains were redrawn as a layered night range in Skia, with a drag to look around (`components/endCredits/terrain/`, `lib/terrain/`). Spec and plan: `docs/superpowers/{specs,plans}/2026-12-18-terrain-night-range*.md`.

**Which year gets which edition** (`EDITIONS` in `lib/endCredits.ts`): 2027 Box Office, 2028 Aurora, 2029 Mixtape, 2030 Late Night, 2031 Terrain, 2032 Roll Credits, then 2033 Terrain, 2034 Roll Credits, 2035 Aurora, 2036 Box Office, 2037 Mixtape, 2038 Late Night.

**Guides for coding agents.** `AGENTS.md` (root, `backend/`, `client-mobile/`) holds the shared rules for Codex and any other agent; `CLAUDE.md` imports it and adds only what is specific to Claude Code.

**Checks.** `npm run typecheck` clean; `npx jest` 88 suites, 656 tests, all pass (new: `__tests__/endCreditsSharePage.test.tsx`). In a browser: the pictures of all six editions in all three looks with full, thin (one, two or three titles) and worst-case data, a very light poster colour, and the real last page at 390 x 844 and 360 x 640.

**Not verified.** Nothing was run on a phone. Still to check there: the shared image on Android and iOS (posters and mountains present), smoothness and heat of Terrain, haptics. `EndCreditsShareImage` and `ReviewShareImage` had the same Android risk: fixed in the entry above.

## 2026-12-18 — End Credits: hold to look closer in every edition (no device build)

**What changed.** Mixtape already had hold-to-inspect. The other five editions now have it too, each in its own style. You press and hold a card and slide your finger: the nearest item shows a second fact, with its poster when it is a show or film. Letting go puts everything back. Spec: `docs/superpowers/specs/2026-12-18-editions-hold-design.md`. Plan: `docs/superpowers/plans/2026-12-18-editions-hold.md`.
- **Terrain:** a crosshair and a flag on the peak, month, plateau or hour.
- **Roll Credits:** a film subtitle under the held line, plus a play/pause button.
- **Box Office:** the row flips like a departure board to its second fact, with a framed poster.
- **Late Night:** a TV info banner that moves to the top when it would cover the held row.
- **Aurora:** the light moves to the held bar, row or ring, and its number replaces an existing one.
- **Shared parts:** `shells/hold.tsx` (gesture, nearest-item picking, posters) and `lib/endCreditsFacts.ts` (the facts). Missing data leaves the part out.
- **Mixtape figures:** genre counts now say "plays", and a film's length is one viewing.

**Found in the browser check and fixed.**
- Box Office: `2 H 49 M × 2 · MAR 13 → NOV 28` needed 362 pt and had 209 pt on a 360 pt phone, past the 60% shrink limit. A long held fact now uses tighter letter spacing (`marquee/marqueeUi.tsx`). Resting titles are unchanged.
- Late Night: long titles and lines in the banner were cut. They now shrink to 75% before they are cut (`channel/channelUi.tsx`).

**Checks.** `npm run typecheck` is clean; `npx jest` passes 86 suites / 599 tests. In a desktop browser, holding and sliding on the cards found no broken values, nothing off screen, no overlaps, no scrolling while held, and everything restored on release. Covered: Roll Credits, Box Office, Late Night and Aurora in all three looks with full data plus worst-case data in the first look; Terrain in two looks with full data; Mixtape in one look, where only a still press was possible. Sizes were a mix of 360×640, 390×844 and 430×932; not every card in every look and size.

**Not verified.**
- Anything on a real phone: scrolling staying locked during a hold, smoothness, haptics.
- The two text fixes on screen. Browsers do not shrink text to fit, so they rest on measured widths and unit tests.

## 2026-12-18 — End Credits: tapping back from the last card works (Mixtape, Terrain; no device build)

- **Bug.** On Mixtape's last card, tapping the left side did nothing, and the tape deck is hidden there, so there was no way back by touch. On Terrain's last card, taps and swipes that started on the headline or the summary card were ignored (the page dots still worked).
- **Cause.** The last card's wrapper lets its children take touches, because it has buttons. Full-size layers inside it took every touch: Mixtape's `Reveal`, background and summary card, and Terrain's headline and summary card. Not web-only: React Native hit testing follows the same rule. Older than the Side B redesign.
- **Fix.** `Reveal` is `pointerEvents="box-none"`; those decorative layers are `"none"`. Share and Full breakdown still take taps. Files: `mixtape/mixtapeUi.tsx`, `mixtape/MixtapeFinale.tsx`, `terrain/TerrainCards.tsx`.
- **Checks.** One new test each in `mixtapeEdition` and `terrainEdition`; both fail without the fix and pass with it. `npm run typecheck` is clean; `npx jest` passes 84 suites / 524 tests.
- **Not verified.** On a real phone, or in a fresh web export.

## 2026-12-18 — Mixtape: "Side B" redesign with hold-to-inspect and a tape deck (no device build)

**What changed.** Mixtape (2028) had five cards on one plain template: films, big screen, taste, rhythm and type. Each was a heading, one giant value and small lines. Those cards now look like parts of one cassette. The user asked for it to be interactive "in the best and safe way". Spec: `docs/superpowers/specs/2026-12-18-mixtape-side-b-design.md`. Plan: `docs/superpowers/plans/2026-12-18-mixtape-side-b.md`. Mockups: `docs/prototypes/2026-12-18-mixtape-directions.html` (direction A) and the clickable `docs/prototypes/2026-12-18-mixtape-side-b-try.html`.
- **The cards:**
  - Films: the "Side B" tracklist, B1–B5 with a poster and `h:mm` lengths.
  - Big screen: a 12-month level meter.
  - Taste: a graphic equaliser, one column per genre with its %.
  - Rhythm: a waveform of the 24 hours with the peak lit, under the prime time.
  - Type: a cassette label (type, blurb, A1/A2/B1 facts) with reels that spin only while the tape plays.
- **Hold to inspect.** Holding already paused the story. Now, while you hold, sliding the finger picks the nearest track, column or bar and shows its numbers in a bubble. Edge bubbles pin to their side.
- **Tape deck.** A ⏮ / ▶❚❚ / ⏭ pill sits at the bottom. Pause stays paused across skips. The deck is hidden on the finale and when a screen reader is on.
- **Taps behave as before.** A tap anywhere still goes back or next. Tapping items inside a card was left out on purpose.
- **Screen readers.** Each card's spoken label now carries every chart number: `chartLabel()` appended in `labelFor`.
- **Fallbacks and layout.**
  - Any card whose data is missing or all zero falls back to its old content.
  - Every card's bottom text sits higher to clear the deck: `Stack` is at `bottom + 104`.
  - Short phones (<740 pt) use one-line track titles and a smaller meter and wave.

**Files.**
- `shells/TapStoryShell.tsx` and `shells/types.ts`: optional `onHold`, `deck`, and a `playing` 4th argument to `renderCard`. Without them the shell is unchanged, and only Mixtape uses it.
- New: `mixtape/mixtapeCharts.tsx` (Tracks, Meter, Wave, Cassette, Bubble, `useHoldPick`, `nearest`, and `Poster`, moved here from MixtapeCards).
- Changed:
  - `mixtape/MixtapeCards.tsx`
  - `mixtape/MixtapeEdition.tsx`: the hold point lives in a ref-backed source, so a finger move re-renders only the picked chart
  - `mixtape/mixtapeUi.tsx` (Mx `hold` and `playing`)
  - `lib/endCredits.ts` (`hourLabel` exported)
- Tests: `__tests__/mixtapeCharts.test.tsx` (new), plus additions to `endCreditsShells`, `mixtapeEdition`.
- Commits: 2b3cd9e..988ed25, local only.

**Verification.**
- `npm run typecheck` is clean. `npx jest --maxWorkers=3` passes 84 suites / 522 tests.
- Fail→pass shown for:
  - the hold's first point;
  - the deck styling and the edge bubbles;
  - the hold ending on a card change (the old shell fails it).
- Reviews: each task's diff was reviewed, plus a whole-branch review on the most capable model. Its three findings were fixed:
  - chart numbers were unreachable by screen readers;
  - a mouse hold never ended on web;
  - every move re-rendered the edition.
- Web export in the browser pane (temporary QA route, deleted and not committed):
  - Original at 390×844, B-Side at 360×640, Remix at 430×932, with sample, long-title and worst-case data;
  - all cards fit above the deck;
  - no undefined/NaN/null text;
  - pause holds the card across 8 s;
  - hold shows the right bubble, and edge bubbles stay on screen;
  - the heading sat 10 px above the charts and was moved down.

**Not verified / known.**
- **Web:** any slide ends the hold, so on web a hold shows only the first item. This is a side effect of the web-only fix that stops a mouse hold sticking. On phones the hold follows the finger (covered by tests, not seen on a device).
- **Finale:** tapping its left third did not go back in the web export. That code was not touched by this change; probably pre-existing, unconfirmed.
- **Real phones:** haptics, VoiceOver/TalkBack reading the long chart sentences, the largest font size, real posters, and frame rate while holding.

## 2026-12-18 — Aurora: "Light as data" redesign (no device build)

**What changed.** The user found Aurora's cards too plain: a small label, one big word, a few text lines. Aurora (2032) now draws each card's numbers in light. Spec: `docs/superpowers/specs/2026-12-17-aurora-light-as-data-design.md`. Plan: `docs/superpowers/plans/2026-12-17-aurora-light-as-data.md`. Mockup: `docs/prototypes/2026-12-17-aurora-directions.html` (direction A).
- Hours: the number counts up, then one glowing bar per month, with the peak month called out ("Oct glowed brightest: 58 h").
- #1 show: a soft halo in the poster tint.
- Top 5: a fan of up to 3 posters, plus a ranked list with a bar of light per show, sized by hours (episodes when there are no minutes).
- Films: a ranked list with poster thumbs.
- Big screen: bars for trips by month.
- Taste: concentric genre rings, with "% of your top genres".
- Rhythm: 24 hour bars plus streak, active days and biggest month.
- Sky: the four lights are now tall, tilted ellipses that overlap like curtains.
- Unchanged: intro, type, finale, share image, ScrollShell, `creditCards()`.
- Any card whose data is missing or all zero falls back to its old content.
- Each chart is one screen-reader element with a sentence label.
- Under Reduce Motion, charts show their final state.
- Below 740 pt window height, ranked titles keep to one line and the fan shrinks. Without this, five two-line titles overflowed a 360×640 phone.

**Files.**
- New: `client-mobile/components/endCredits/aurora/auroraCharts.tsx` (Ribbon, LightBar, CountUp, Ranked, Rings, monthHours, rankRows, genreShares, peakIndex) and `__tests__/auroraCharts.test.tsx`.
- Changed: `aurora/AuroraCards.tsx`, `aurora/auroraUi.tsx` (Light w/h, Sky shapes), `__tests__/auroraEdition.test.tsx`. The Aurora suite's time limit is now 15 s: walking all cards takes ~2 s alone and a busy parallel run passed the 5 s default.

**Verification.**
- `npm run typecheck` is clean. `npx jest` passes 83 suites / 491 tests.
- New tests fail→pass: one active day is singular, and the short screen keeps titles to one line.
- Web export in the browser pane (temporary QA route, deleted, not committed) at 390×844, 360×640 and 430×932, across Northern, Dusk, Prism and worst-case data:
  - every card ends above the dots gutter; for example the top 5 at 360×640 ends at 564 of 640;
  - no undefined/NaN text;
  - the cut-off hour labels ("1…", "6…") were found and fixed.

**Not verified.**
- Frame rate on this pass: the pane was hidden and the browser throttled it.
- Anything on a real phone: the Android glow look, VoiceOver/TalkBack reading the chart labels, the largest font size, and real poster images (sample data has none).

## 2026-12-12 — End Credits editions: smoothness, scrolling and overlap pass (no device build)

- What: ran all 6 editions × 3 looks as an optimised web export and fixed what it showed.
  - **Terrain lag:** the contour map was traced on the UI thread every frame (about 50–150 ms in an interpreter benchmark on a PC, against a 16 ms budget). It is now one SkSL shader on the GPU (`lib/terrain/shader.ts`); `lib/terrain/fields.ts` is plain data (`LANDS`) and `contours.ts` is removed. Uniforms are vectors/matrices only: the native Skia bridge rejects uniform arrays.
  - **Roll Credits:** the roll runs on the UI thread once per frame (was a 50 ms JS timer). A fling no longer snaps back, and it gives way when the list moves without a drag (status-bar tap).
  - **PagerShell:** a swipe that interrupts the one before it mounts the next card at once instead of showing a blank.
  - **Overlaps:** Mixtape blobs/sunburst stay between headline and stack (`decorBand`); Terrain landmarks scale to short phones (`yScale`) and pins keep their number visible; Late Night date no longer hits the channel number, and its finale buttons are no longer dimmed; Box Office bulbs are laid out from the sign's inner box; Aurora Dusk's sun moved up and its glass is darker.
  - **Cut-off text:** long titles shrink or take two lines in every edition; "1 show" / "1 active day" wording.
- Files: `client-mobile/lib/terrain/*`, `client-mobile/components/endCredits/{shells,terrain,mixtape,rollcredits,marquee,channel,aurora}/*`, matching tests in `client-mobile/__tests__/` (new `terrainShader.test.ts` compiles the shader in Skia).
- Verified: `npm run typecheck` clean; `npx jest` 82 suites / 476 tests. In the browser on a PC: 60 fps idle and while changing cards in all six, roll steady at 45 pt/s; layouts looked at 360×640, 375×667, 390×844 and 430×932 (not every look at every size), normal and worst-case data.
- Unverified (needs a phone): real frame rate (a weak GPU with the Terrain shader above all), finger feel and haptics, VoiceOver/TalkBack, largest font, Android blur, share image capture. The Terrain 60 fps gate before release still stands; its knob is now the shader, not cell size/levels.

## 2026-12-11 — End Credits editions built (6 editions × 3 looks, season-only)

- What: built the yearly End Credits editions from the approved spec/plan: pure year schedule (`editionFor`/`lookFor`, first edition 2027), season lock (the current year unlocks 1 Dec; finished years replay any time; Year in Review shows "Your {year} End Credits arrive Dec 1"), preview override (dev or `EXPO_PUBLIC_END_CREDITS_PREVIEW=1`, set only in the EAS `preview` profile), shared shells (tap story / pager x+y / scroll roll+parallax) with one accessible element per card, next/prev actions, Reduce Motion and screen-reader rules, ±1 mount window and loops that stop when unfocused/backgrounded. Editions: Terrain 2027 (Skia contour fly-over with readable month hours, profile, keys, tiles), Mixtape 2028, Roll Credits 2029, Box Office 2030 (evenly spaced marquee bulbs), Late Night 2031 (burst lockout, no flash > 3/s), Aurora 2032. Personal tint from the #1 poster (`backend/core/poster_color.py`), computed only on End Credits requests (`?accent=1`, edition years only); Year in Review and old app builds get an unchanged response. Season-only network/memory: locked years fetch nothing, the review cache is released on close out of season and cleared when the season ends, editions/fonts/Skia load lazily only when End Credits opens. Fonts bundled (OFL): Archivo Black, Cormorant Garamond 500/500i, Bebas Neue, VT323. App version 1.0.0 → 1.1.0 (Skia is native: store build, not OTA).
- Files: `client-mobile/lib/endCredits.ts`, `lib/endCreditsPreview.ts`, `lib/endCreditsA11y.ts`, `lib/endCreditsTint.ts`, `lib/useEditionFont.ts`, `lib/useEndCredits.ts`, `lib/terrain/*`, `components/endCredits/**` (EditionPlayer, EditionChrome, shells/, terrain/, mixtape/, rollcredits/, marquee/, channel/, aurora/), `app/end-credits.tsx`, `app/year-review.tsx`, `fixtures/endCreditsSample.ts`, `store/watchStore.ts` (`accent_color?`), `assets/fonts/*`, `app.json`, `eas.json`, `package.json` (Skia); `backend/core/poster_color.py`, `year_review.py`, `analytics_views.py`, serializer; tests under `client-mobile/__tests__/` and `backend/core/tests/`; `docs/qa/2026-12-11-end-credits-device-checklist.md`.
- Verified: `npm run typecheck` clean; `npx jest` 82 suites / 473 tests; backend pytest 338 passed (baseline 328, 0 failures); per-task Sonnet reviews + a whole-branch Opus review, all findings fixed or parked with rulings in the build ledger.
- Unverified (needs a device — see the checklist): Terrain 60 fps gate on a mid-range Android and an iPhone (step-down knobs are named constants), every look on device, VoiceOver/TalkBack, largest font, Skia capture in share, BlurView on Android, ScrollShell auto-roll smoothness (20 Hz JS interval — move to the UI thread before 2029).
- Release blocker: Terrain ships only in a store build of 1.1.0 before 2027-12-01; the 60 fps gate must pass first.
- Known simplifications vs the mockup (user to judge on device): Terrain Heat look draws heat-coloured lines + glow instead of a raster fill; Mixtape outlined text/halftone/count-up; Roll leader/grain/scratches; Box Office split-flap flip/ticket tear; Late Night typing/scanlines; Aurora scroll hue shift/odometer.

## 2026-12-11 — End Credits editions: spec, audited mockup, build plan (no app code yet)

- What: designed 6 yearly End Credits editions (Terrain 2027, Mixtape, Roll Credits, Box Office, Late Night, Aurora) × 3 looks, picked by a pure year schedule. Audited all 18 looks for overlap, clipping, small/faint text, indicators on content, keyboard and screen-reader access; fixed every real issue in the mockup. User approved the spec and Skia (`@shopify/react-native-skia`, Terrain only; not installed yet).
- Files: `docs/prototypes/2026-12-11-end-credits-editions.html`, `docs/superpowers/specs/2026-12-11-end-credits-editions-design.md`, `docs/superpowers/plans/2026-12-11-end-credits-editions.md`.
- Verified: automated layout audit across every card of every look in the browser (only false positives left: tight display numbers, clipped hidden guide rows, the tearing ticket stub); keyboard nav, labels and live announcements checked; no console errors.
- Unverified: nothing built in the app; Terrain 60 fps is a gate in plan Task 4 and needs a device run.

## 2026-12-05 — Hero bleed: one masked blur band (no lines), Discover wash 340

1. **Horizontal lines at the photo's bottom edge (Discover hero, show, movie, season, list, Theater, End Credits).** The progressive blur was 12 strips of the blurred copy, each with one flat opacity and a 1 px overlap; every strip edge showed as a line. Now one `BlurBand` (`components/ArtworkWash.tsx`): the same blurred w300 layer faded in by a 17-stop gradient mask (`t^curve`, transparent at the top, opaque at the photo edge, where the wash layer below continues with no seam). `HeroCarousel` uses it too (1 view per slide instead of 12). `STRIPS` removed.
2. **New dependency (approved 2026-12-05):** `@react-native-masked-view/masked-view` 0.3.2 via `npx expo install` (Expo SDK 54 supported). Native module: needs a new dev/store build, not OTA. Android draws the static mask once per layout on a hardware layer. On web the library renders only the mask element, so web uses a CSS `maskImage` with the same stops.
3. **Discover wash ends like the title pages.** `DARK_WASH.wash` 220 → 340, `LIGHT_WASH.wash` 240 → 340 (same as the title screens' `washHeight`), so the colour fades out behind For You instead of ending under it. Only `HeroCarousel` reads `wash.wash`.
- **Tests:** `artworkWash.test.tsx` (2 blurred layers instead of 13; new smooth-mask test: 0 → 1, every step rising, none > 12%; both fail on the old strips), `heroCarousel.test.tsx` marginBottom −340. `npm run typecheck` clean, jest 65 suites / 301 tests.
- **Unverified:** Android rendering of `MaskedView` under the new architecture (needs the new build on a device). Web verification needs a signed-in session.
- Mockups: `docs/prototypes/2026-12-05-hero-bleed-lines.html`, `docs/prototypes/2026-12-05-hero-lines-routes.html`.

## 2026-12-05 — Upcoming group expand, Discover scroll, For You edge bars

1. **Upcoming group card would not expand (regression from 4153e62).** The episode list was wrapped in `AutoHeight`, which locks to the first measured height (0 while collapsed) and never grew on device; chevron turned, list stayed hidden. Wrapper removed from `components/UpcomingGroupCard.tsx` (rows keep their staggered entrance). `AutoHeight` is still used by `RatingReviewCard`.
2. **Discover scroll lag.** The hero's pinned wash (`pageScrollY` → `pinnedStyle` in `components/HeroCarousel.tsx`) moved and dimmed the stack of blurred layers on every scroll frame. Removed; the wash now scrolls with the page like other rows. `pageScrollY` / `scrollY` prop plumbing removed from `app/(tabs)/discover.tsx`.
3. **Black bars under For You.** `EdgeFade` painted page-black side fades over the hero's colour wash. `HorizontalMediaList` gets `edgeFade` (default true, unchanged elsewhere); Discover's For You passes `false`.
- **Tests:** `__tests__/horizontalMediaListEdgeFade.test.tsx` (new; "drops them" failed before the fix), `heroCarousel.test.tsx` pinned-wash test replaced with "no scroll-linked dim or drift". `npm run typecheck` clean, jest 65 suites / 300 tests.
- **Unverified:** all three on a real Android device (no device here). The exact reason `AutoHeight` never grew inside the FlashList cell was not pinned down; the fix restores the pre-4153e62 render.
- **3b (hero bleed lines):** done in the entry above (masked-view chosen).

## 2026-12-05 — Final audit: backend scale (N+1), #11a/#11d/#11f, streak time zone

1. **N+1 `is_watched` (#11f, scale).** Four endpoints ran one `EXISTS` per row: Movies watchlist (unpaginated, ~170 queries for 170 movies), Watch History (per page), season episodes, show detail (every episode). `CachedEpisodeSerializer`/`MovieCacheSerializer.get_is_watched` now read `watched_episode_ids` / `watched_movie_ids` from serializer context when a view supplies it (fallback query unchanged). `MovieWatchlistView` passes the set it already built; `WatchHistoryView` derives it from the page (every row is a WatchState); `ShowDetailView`/`SeasonEpisodesView` load it in one query. Query count no longer grows with rows (`core/tests/test_is_watched_queries.py`, 4 tests, all failed first).
2. **OTP guess race (#11f, security).** Attempts were a read-modify-write on the OTP entry, so parallel guesses each saw `attempts=0`. Each guess now takes a number from an atomic `cache.incr` counter (`otp:...:attempts`) before the code is checked; the counter is never deleted on lockout (a new code resets it). Test reproduces stale parallel reads (`test_verify_otp_parallel_guesses_cannot_exceed_max_attempts`).
3. **Bulk toggle input (#11f).** `episode_ids` with a non-integer 500'd and size was unbounded; now 400 unless ≤ 5,000 integers (`core/tests/test_bulk_toggle_input.py`).
4. **#11d admin login limit.** `/admin/login/` POSTs lock a username for 15 min after 5 failures (case-folded, local throttling cache, no new dependency). Per username, not per IP, because the client IP is spoofable until #11a is configured (`core/tests/test_admin_login_throttle.py`).
5. **#11a proxy throttling.** `REST_FRAMEWORK["NUM_PROXIES"]` now comes from env `DRF_NUM_PROXIES`; unset keeps today's behaviour. **Action for you:** check one real request's `REMOTE_ADDR` / `X-Forwarded-For` on Render, then set `DRF_NUM_PROXIES` (likely 1). A wrong value can bucket many users behind one proxy IP.
6. **Streak counts the viewer's day.** New `core/request_zone.py`: `RequestTimeZoneMiddleware` reads the optional `X-Timezone` header into a contextvar; the WatchState signal computes the streak day in that zone. No header (older builds, Celery imports, admin recalculation) keeps UTC. The app sends `X-Timezone: deviceTimeZone()` on every request (`lib/api.ts`), and CORS allows the header for the web build. No migration (`core/tests/test_streak_timezone.py`, 4 tests).
7. **Client:** `EpisodeRow` still image gets `recyclingKey` + `cachePolicy` (a recycled season row briefly showed the previous episode's still).
- **Re-checked, not bugs:** review note length (model `max_length=2000` is enforced by DRF's ModelSerializer). Leak sweep, image sizes (w185/w342 in lists, no `original`), FlashList/blur usage: fine.
- **Still open from #11f (not re-confirmed this pass):** import SoftTimeLimitExceeded handling, duplicate import jobs, Redis delete storm on show removal, Redis TLS `CERT_NONE`, analytics stale after bulk mark/import, 500s on other bad ids/years. Android release minification (ProGuard/resource shrinking) is off; enabling needs `expo-build-properties` and a device check.
- **Verified:** backend pytest 328 passed (`--create-db`), `npm run typecheck` clean, jest 64 suites / 298 tests.

## 2026-12-05 — Persisted watchlist split across rows (Android 2 MB read limit)

**Problem:** the whole watchlist, every episode included, persisted as one AsyncStorage row (~3 MB for ~200 shows). Android's SQLite-backed AsyncStorage can't read back a row over ~2 MB (CursorWindow), so `getItem` threw, the store hydrated to empty defaults, and a cold start waited on the network (20–50 s when the free Render dyno is asleep). The widget's fallback reader and the layout-preference seed read the same row and failed the same way.

**Fix (user chose "split across keys"), all in `client-mobile/lib/persistStorage.ts`, shared by the watch, discover, lists and social stores:**
- `writePersisted(name, json)`: values up to `CHUNK_CHARS` (400k chars, under 2 MB even at 3-byte UTF-8) keep today's plain single-row `setItem`, unchanged and still synchronous. Larger values go to `${name}::chunk::${gen}:${i}` rows plus a short marker `__chunked__:${gen}:${count}` in the main row, all in one `multiSet`, so the marker never points at a half-written generation. Older generations are removed afterwards. `gen` is monotonic per process, so an older write's cleanup can't delete a newer one.
- `readPersistedString(name)`: reads plain rows (including ones written by older builds) unchanged; for a marker it reads each chunk with its own `getItem` and joins them. A missing chunk throws, and the store falls back to defaults with a warning (same as before).
- `removeItem` (logout / `clearStorage`) also deletes the chunk rows. Shrinking back under one chunk deletes the old chunks.
- `widgets/android/WidgetProvider.tsx` and `store/preferencesStore.ts` (legacy layout seed) now read through `readPersistedString`.
- **Not backward-compatible on downgrade:** a build older than this can't read a chunked blob (it falls back to defaults and refetches, as it already did for the oversized row).
- **Tests:** `__tests__/persistStorage.test.ts` +6 (round trip with every row ≤ chunk size, shrink cleanup, newest generation only, legacy read, removeItem, missing chunk → null; all failed first). `__tests__/widgetProvider.test.tsx` +1 (chunked fallback; confirmed failing against the old raw read).
- **Verified:** `npm run typecheck` clean; jest 64 suites / 297 tests pass. Backend untouched.
- **Unverified on a device:** cold start with a big library on Android (the saved watchlist should now show immediately), and the widget's fallback with no snapshot.

## 2026-12-05 — Perf batch: catch-up lookup, Upcoming instants, heatmap memo

From audit P4 #18 (`docs/audit/2026-12-04-remaining-fixes.md`), each item re-read against the code first.
1. **Catch-up re-check was O(ids × every cached episode).** `filterStillUnwatched` (`lib/useCatchupCascade.ts`) called `isEpisodeWatched` per id, and each call linear-scanned all buckets/entries/episodes. New `filterUnwatchedEpisodeIds(buckets, ids)` in `store/watchStore.ts` builds one first-match `Map` (same bucket/entry order as `findEntryAndEpisode`). `isEpisodeWatched` had no other caller and was removed.
2. **Upcoming re-resolved air instants far too often.** `buildUpcomingItems` sorted with `resolveAirInstant` twice per comparison (~2n·log n Date builds) on every watchlist change; it now resolves each item once. Home (`app/(tabs)/index.tsx`) memoizes `upcomingInstants` per watchlist change and reuses them in the countdown tick-rate loop (which ran every tick) and in the release-refetch timer.
3. **Heatmap "Full history" rebuilt its grid every render.** `buildDenseYearDays` returned a new array each render, so `buildGrid`'s memo always missed. `effectiveData` is now memoized (`components/WatchHeatmap.tsx`).
- **Checked and skipped:** show page `watchlistEntry` (an O(shows) `find` with a stable result) and the SeasonCard memo (≤ ~20 cards, inline callbacks): too small to be worth the churn. Upcoming rows still re-render each second inside the <1 h window (needed for the countdown).
- **Files:** `client-mobile/store/watchStore.ts`, `client-mobile/lib/useCatchupCascade.ts`, `client-mobile/lib/upcoming.ts`, `client-mobile/app/(tabs)/index.tsx`, `client-mobile/components/WatchHeatmap.tsx`. Test: `__tests__/perfLookups.test.ts` (new: first-match lookup, and an ordering pin that passed before the sort change and after).
- **Verified:** `npm run typecheck` clean; jest 64 suites / 290 tests pass. Backend untouched.
- **Open, needs a decision:** the persisted watchlist (~3 MB for ~200 shows) exceeds Android's ~2 MB per-row read limit, so the cache fails to load on cold start.

## 2026-12-05 — Audit P2 items 9–14 and P3 items 15–17

From `docs/audit/2026-12-04-remaining-fixes.md`.

**P2: wrong data or risky UX**
- **#9 Spoilers:** hidden spoiler text is no longer read by screen readers; a recycled comment/reply row hides its spoiler again.
- **#10 One-taps (part):** deleting a review that has a note now asks first. Tapping outside the catch-up prompt, or Android back, now means *cancel* (new `onDismiss` / `useCatchupCascade.dismiss`), not "Just this one". Season screen reverts its early tick; show page releases the season circle. On Home the tapped episode was already saved at tap time and stays watched.
- **#11 b, c, e:** catch-up check rejects a non-number season (400) and caps it at 100; `is_private: "false"` is read as false (create with a string was a 500); stats resync includes rewatch minutes, and every watch-time subtraction is floored at 0 (was a Postgres check-constraint 500).
- **#12 Error vs empty:** My Lists hub (plus a create-failure toast), season screen, Year in Review, Community, My Reviews, Theater and Discover now show an error with retry instead of "nothing here".
- **#13 Time zone:** statistics, monthly summary and movie stats bucket days in the viewer's zone (client sends `timezone`; older builds stay UTC; one cache entry per user holds all zones so signal busts still clear it). Monthly recap's always-zero "Finished" stat removed; Year in Review's current year is read on render.
- **#14 Races:** show search and people search drop stale answers; movie ticks ignore re-taps and roll back only their own movie; remove-show and catch-up preference roll back only that show; episode ticks wait for the rewatch detail when a rewatch is active; the shared analytics loading/error flag drops only when the last request ends.

**P3: accessibility, motion, polish**
- **#15:** `PressableScale` defaults to the button role; icon-only buttons are labelled; episode ticks report checked; tabs report selected; small targets enlarged with `hitSlop`; badge popup is modal for screen readers and closes on Android back; star rating is adjustable in half steps.
- **#16 Reduce Motion:** only the time-watched counter needed a fix. The other three places the audit named use Reanimated 4.1.7, which follows the system setting by default.
- **#17:** one toast at a time on the show page; toast timer restarts on a new message; tapping the share preview no longer closes the sheet; add-to-list sheet closes on Android back; comment post errors in plain words; trailer button reports a failed open; release years read from the date string; boot `?next=` only accepts `/onboarding`; tapping a new-episode push opens the show; crash screen has "Go home".

- **Files:** backend `core/analytics_views.py`, `lists_views.py`, `views.py`, `profile_views.py`, `rewatch_views.py`; client screens under `app/`, `components/`, `store/watchStore.ts`, `store/socialStore.ts`, `lib/useCatchupCascade.ts`, `lib/notifications.ts`. Tests added with each item.
- **Verified:** `npm run typecheck` clean; jest 63 suites / 288 tests pass on two full runs (the first run printed a "worker failed to exit gracefully" warning, the second did not); pytest 314 passed.
- **Not covered by a test:** show page one-toast-at-a-time, release-year string reading, tap-target sizes, labels on most icon buttons.
- **Unverified on a device:** all of it. Not tried with VoiceOver/TalkBack. Push-tap opening cannot be checked until pushes arrive.
- **Still open:** #10 undo for season unmark (needs a decision); #11 a (proxy throttle count), d (admin login limit) and f; streak counter still counts UTC days (needs the zone stored server-side); #18 performance; #8 unique email skipped at user's request.

## 2026-12-05 — Tab bar pill froze mid-slide; End Credits loops ran off-screen

1. **Tab bar pill stuttered on every switch** (user screen recording, frame-by-frame at 74 fps): the pill moved ~14 px, froze ~130 ms, then jumped to the new tab in the same frame the new screen appeared. Cause: on Android, React committing the new tab screen pauses Reanimated's own shadow-tree commits (`ReanimatedCommitHook` → `pauseReanimatedCommits` until mount), and attaching the screen also busies the UI thread, so a slide that overlaps the swap cannot render.
   - Fix in `components/LiquidTabBar.tsx`: the pill now starts on press-in (`Gesture.Tap().onBegin`, UI thread, 240 ms strong ease-out `bezier(0.23,1,0.32,1)`), slides back on cancel/long-press (`onFinalize`), and the navigation is held until 140 ms after press-in (`navDelay`), when the pill is ~95% there. Typical tap holds ~100 ms, so content arrives ~40 ms later than before. Reduced motion, accessibility taps and web navigate at once. A newer tab press cancels a pending one.
   - Rejected: Reanimated's `ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS` static flag. Its documented side effect (RN `Pressable` inside a Reanimated-transformed view can drop `onPress`) is too risky with this app's many animated sheets/cards, and it needs a native rebuild.
2. **End Credits banner animated forever off-screen.** It is on both the Shows and Profile tabs and in season now: 4 drift columns + shine = 5 infinite `withRepeat` loops per banner, never cancelled, still committing every frame on blurred tabs and under pushed screens (and competing with tab-switch commits). `DriftColumn`/`Shine` now run only while `useScreenActive()` (focused + foreground) and motion is allowed, and cancel on cleanup. `EndCreditsStory` `Halo` also cancels its loop on unmount.
- **Files:** `client-mobile/components/LiquidTabBar.tsx`, `client-mobile/components/EndCreditsBanner.tsx`, `client-mobile/components/EndCreditsStory.tsx`. Tests: `__tests__/tabBarNavDelay.test.ts` (new, 5), `__tests__/posterWallPause.test.tsx` (new, 2; failed first).
- **Verified:** `npm run typecheck` clean; jest 63 suites / 288 tests pass. Backend untouched; pytest 313 passed, 1 failed (`test_discover_filter_genre_and_anime_compose`, IntegrityError) — passes alone with `--create-db` and with its whole file, so it is an order-dependent pre-existing flake, not this change.
- **Leak sweep (client):** every `setInterval`, effect `setTimeout` and listener is cleaned up; no bare zustand hooks. Only module-level listener is the intentional reduce-motion singleton in `lib/motion.ts`.
- **Unverified on a device:** tab switch feel. Judge in a release build (`npx expo run:android --variant release`), not a dev build. No native rebuild needed for this change.
- **Still open (perf, from `docs/audit/2026-12-04-remaining-fixes.md` P4 #18):** slim persisted watchlist (>2 MB), Upcoming rows re-rendering every second, show page memo, heatmap rebuild, catch-up O(n²).

## 2026-12-05 — Watch History paging (#7) and login/refresh race (#14)

1. **#7 Watch History only ever showed 20 items.** Re-checked: `fetchHistory(page)` already appended for page > 1 (the audit was wrong on that part); the Home history `FlashList` simply never asked for page 2.
   - New `watchStore.fetchNextHistoryPage()`: loads `current_page + 1`, skipped while loading or on the last page. Wired to the history list's `onEndReached` (threshold 0.5) in `app/(tabs)/index.tsx`.
   - Appended pages skip rows already in the list (a watch added after page 1 shifts the server pages by one, which would repeat a row and duplicate a FlashList key).
   - Existing `historyFetchSeq` / mutation guards unchanged: a page-1 refetch during a page-2 load still wins.
2. **#14 (part): a token refresh could restore the old session or log out the new one.** `performRefresh` in `lib/api.ts` now captures `tokenCacheVersion` before the refresh POST. If a login or logout bumped it meanwhile, the result is dropped as a transient failure: no `setTokens` (old session coming back) and no `clearTokens` on a 401 (new session logged out). The old request fails; the session-expiry handler does not fire.
- **Files:** `client-mobile/store/watchStore.ts`, `client-mobile/app/(tabs)/index.tsx`, `client-mobile/lib/api.ts`. Tests: `__tests__/watchStore.test.ts` (+3), `__tests__/apiTokenCache.test.ts` (+2).
- **Verified:** new tests failed first, then passed. `npm run typecheck` clean; jest 244/244 on two full runs. Backend untouched (last pytest 308 passed).
- **Unverified on a device:** scrolling a long history; the login-during-refresh timing.
- **Skipped on purpose:** #8 unique email (user said skip).

## 2026-12-05 — Small P1 batch: week 53, follow state, Google sign-out, episode region, trend chip

Audit P1 items 1, 3, 4, 5 and 6 (`docs/audit/2026-12-04-remaining-fixes.md`).

1. **#1 Weekly stats split ISO week 53 (28 Dec 2026 – 3 Jan 2027).** `AnalyticsStatisticsView` grouped by calendar year + ISO week; now `watched_at__iso_year` + `watched_at__week` in the query, its sort and the `_rewatch_period_counts` call. Backend only. Statistics cache TTL is 300 s, so old payloads age out on their own.
2. **#3 Follow button could unfollow while showing "Following".** `socialStore.toggleFollow(username, isFollowing?)`: the button's visible state wins, the old cache guess is the fallback. After the server answers (the endpoint flips), every row is set to the server's `following` value. `FollowButton` passes its `isFollowing` prop (only caller).
3. **#4 Google stayed signed in after logout.** New `signOutGoogle()` in `lib/socialAuth.ts` (errors swallowed: not signed in, or web). `resetAccountStores()` calls it first, so logout (`settings.tsx`) and session expiry (`_layout.tsx`) both get it.
4. **#5 Episode page showed US providers.** `app/episode/[id].tsx` now sends `region` from `useDiscoverStore`, as `show/[id].tsx` does.
5. **#6 Trend chip compared Dec with Nov.** Logic moved to `lib/hoursTrend.ts`: this month (local date) vs last month by key; no chip in January (last year's payload isn't loaded) or when last month had 0 hours. `app/analytics.tsx` uses it.
6. **Test hygiene.** `seasonTick` and `ratingReviewCard` tests left a 600 ms persist timer running past teardown, which made a random other suite fail on full runs (seen before this batch too). Both now `afterEach(() => flushPersist())`, as `watchStore.test.ts` does.
- **Files:** `backend/core/analytics_views.py`, `client-mobile/{store/socialStore.ts, components/FollowButton.tsx, lib/socialAuth.ts, lib/sessionReset.ts, app/episode/[id].tsx, lib/hoursTrend.ts (new), app/analytics.tsx}`. Tests: `backend/core/tests/test_analytics_views.py` (+1), `__tests__/{followToggle.test.ts, hoursTrend.test.ts, episodeProvidersRegion.test.tsx}` (new), `__tests__/sessionReset.test.ts` (+2), `__tests__/{seasonTick,ratingReviewCard}.test.tsx` (flush only).
- **Older app builds:** #1 is server-side; the other fixes ship with the next app build. `toggleFollow`'s new argument is optional.
- **Verified:** every new test failed first, then passed. pytest 308 passed; `npm run typecheck` clean; jest 239/239 on two full runs.
- **Unverified on a device:** the Google account picker after logout (#4), and the follow rows in a real followers list (#3).

## 2026-12-05 — Comments saved with no text; edits could move a comment

1. **Every comment and reply was saved with an empty body (found in triage, not in the audit).**
   - Cause: `CommentSerializer.body` was a `SerializerMethodField`, which is read-only, so DRF dropped `body` from every POST and PATCH. Creates returned 201 with `''`; edits changed nothing. This has been the case since the first commit.
   - Fix: `body` is now the model's own writable field (`TextField(max_length=2000)`, so it's required, non-blank and at most 2000 characters on create). `to_representation` still swaps in "[This comment was deleted]" for deleted comments.
   - Comments already saved in production are empty and can't be recovered.
2. **Audit P1 #2: a comment edit could move it to another show or thread.**
   - Fix: `CommentSerializer.update()` drops `show`, `episode` and `parent`, so an edit only changes `body` and `is_spoiler`.
- **Files:** `backend/core/comment_serializers.py`, `backend/core/models.py` (docstring reference), new `backend/core/tests/test_comment_write.py` (6 tests).
- **Callers checked:** all 4 comment views; client payloads (`show/[id]/comments.tsx`, `CommentCard.tsx`, `ReplyCard.tsx`) already send `body`, so older app builds work unchanged. No caches involved.
- **Verified:** the new tests failed first (5 of 6; the placeholder test guards existing behaviour) and pass now. pytest 307 passed (301 baseline + 6 new), `npm run typecheck` clean; jest 229/230, where the one failure is the uncommitted `__tests__/loginLogo.test.tsx`, unrelated.
- **Unverified:** not tried on a device.

## 2026-12-04 — Native splash hand-off (halo)

Cold start now goes from the native splash into the app with no size jump and no spinner, with a short halo motion on capable phones. Spec: `docs/superpowers/specs/2026-12-04-splash-halo-handoff-design.md`. Mockups: `docs/splash-handoff/`, `docs/prototypes/2026-12-04-splash-motion-options.html`.

1. **Native splash logo was the wrong size.**
   - Cause: `app.json` used the legacy top-level `splash` key, so Expo fell back to legacy sizing: iOS drew the logo full screen (393 pt on an iPhone 15), Android 12+ drew it at 200 dp and cropped the glow to the 192 dp icon circle.
   - Fix: `expo-splash-screen` plugin entry, `glix-logo.png` at `imageWidth: 156` on `#000000` (156 = the logo size the JS splash uses). Needs a new native build.
2. **Spinner (grey for light-theme users) between the splash and Home.**
   - Cause: `_layout.tsx` hid the native splash as soon as the font loaded. If the auth check was still running, the boot spinner showed on the theme background.
   - Fix: the native splash is now hidden only once fonts and the auth check are both done.
3. **Hard cut into the app.**
   - Fix: new `components/ColdStartHandoff.tsx`, mounted by `_layout.tsx` over the freshly mounted Stack. It draws the native splash's exact frame, hides the native splash on its first layout, then animates:
     - full tier (signed in, capable phone): the lime halo blooms behind the logo (200 ms), then rises off the top edge where Home's HaloGlow sits while the logo recedes and the overlay fades (560 ms, First Light's exit values). About 760 ms.
     - lite tier: a 250 ms cross-fade; the halo is never mounted. Used under Reduce Motion, on low-spec phones (`isLowEndDevice` in `lib/motion.ts`: under 3 GB RAM, 2.5 GB on iOS, or Android below API 28), and when signed out (login has no HaloGlow).
   - Taps pass through (`pointerEvents="none"`). A 4 s watchdog ends it if `hideAsync` or an animation callback never arrives.
- First Light (`AnimatedSplash`, shown only after login/register) is unchanged.
- Files: `app.json`, `app/_layout.tsx`, `components/ColdStartHandoff.tsx` (new), `lib/motion.ts`, `__tests__/coldStartHandoff.test.tsx` (new).
- Verification: 10 new tests (low-spec rule, hide only after first layout, all three lite triggers, failed hide, hung hide ends at 4 s and not before) failed before the code existed and pass now. `npm run typecheck` clean. Full jest: 228 of 229; the one failure is the pre-existing flaky timer leak below, and every suite passes on its own. Web preview: the overlay's first frame matches the native frame; measured motion: bloom, rise to −517 px at 1.7×, gone at 811 ms. With the preview tab hidden (browser throttling), the watchdog cleared it at 4 s.
- Not verified: anything on a device. The native size and the Android 12 icon need a dev or EAS build; the feel needs a release build on the slowest Android. Old binaries that get this JS through `eas update` keep the old native splash, so their size jump stays until the next build.
- New finding 🟡: `lib/persistStorage.ts`'s debounce timer (line 72) fires after Jest has torn a test down, failing a random suite in parallel runs (seen: googleSignInButton, watchStore, easeIn, releaseProviderTile). Not fixed here.

## 2026-12-04 — Audit top 12 fixes

Fixes for the 12 highest-ranked findings of today's full audit (`full-audit-2026-12-04.md` in the session notes). Each one got a test that failed on the old code first.

1. **Season circle could unmark a whole season.**
   - Cause: on the show page, the season card counts progress by air date, but the tap re-checked using the exact air time. On the day a new episode airs, before it airs, the card read "5 of 6" with an empty circle, and the tap saw every aired episode watched and unmarked them all.
   - Fix: the card's own state now decides mark vs unmark (`lib/seasonToggle.ts`: `planSeasonToggle`, `isSeasonFullyWatched`, shared with `SeasonCard`). A tap never does the opposite of its label.
2. **A failed review load could wipe a saved note.**
   - Cause: any failed GET was treated as "no review", so the next star tap posted `note: ''` over the real note.
   - Fix: only a 404 means "no review". Any other failure shows "Couldn't load your review." with Retry, and no stars (`RatingReviewCard`).
3. **Logout left the previous account's data.**
   - Fix: a new `lib/sessionReset.ts` `resetAccountStores()` clears the widgets, then resets watch, discover, social and lists stores in memory (`getInitialState`) and on disk.
   - It is used by Settings → Log Out and by the session-expired handler in `_layout.tsx`, which used to clear nothing.
   - Kept on purpose: the device-wide theme and preferences stores, and the per-account highlight store.
4. **List screen showed the previous list.**
   - Cause: until a list loaded (or for good if offline), it showed the last opened list's name and posters, and X on one of them added it to the new list.
   - Fix: the screen's selector only returns this list's detail.
5. **Removing from a list moved the hub count the wrong way (5 became 6).**
   - Fix: `toggleListItem` takes an optional `isInList`. The list screen passes `true`. The add-to-list sheet still uses the membership cache.
6. **An older watchlist load could undo add, remove or the catch-up setting.**
   - Fix: these now bump `watchMutationVersion`, so an in-flight `fetchWatchlist` discards itself, the same way episode ticks already did.
7. **Token refresh could lock up for good.**
   - Causes: the refresh-token read had no try or timeout, the refresh POST had no timeout, and `isRefreshing` was not released in a `finally`.
   - Fix:
     - A keychain error or hang (2 s) now counts as a transient failure.
     - The POST times out at 30 s.
     - The flag and queue are always released.
8. **Pushes kept going to the old account.**
   - Backend: registering a device token clears it from any other account (`NotificationPreferenceView.patch`). Logout accepts an optional `push_token` and clears it only if it matches this account's (`LogoutView`).
   - Client: logout sends the last registered token (`getLastPushToken()` in `lib/notifications.ts`).
   - Older builds: they get the registration de-dupe, and their logout is unchanged.
9. **A password reset didn't end other sessions.**
   - Fix: `confirm_reset` now blacklists every outstanding refresh token for the user. Access tokens still run out on their short lifetime.
10. **Failed ticks showed no error.**
    - The reconciliation refetch after a failed tick or bulk mark no longer wipes the error it is reconciling. This also keeps the "N episode(s) haven't aired" message.
    - `bulkToggleWatchState` now resolves `false` on failure. The season, episode and show pages roll back their own copy and show the error.
11. **iOS "System" appearance never went dark.**
    - `app.json` `userInterfaceStyle` changed from `light` to `automatic`.
    - Android is unchanged: the setting needs `expo-system-ui` there, which isn't installed, and Android already follows the system.
    - This needs a new native build; an OTA update won't apply it.
12. **Statistics bar labels were cut to 5 characters ("Week ", "Dec 0").** Labels now show in full on two short lines ("Week" / "49").

- **Files:**
  - Client:
    - `client-mobile/lib/seasonToggle.ts` (new)
    - `client-mobile/lib/sessionReset.ts` (new)
    - `client-mobile/lib/api.ts`
    - `client-mobile/lib/notifications.ts`
    - `client-mobile/components/SeasonCard.tsx`
    - `client-mobile/components/RatingReviewCard.tsx`
    - `client-mobile/app/show/[id].tsx`
    - `client-mobile/app/show/[id]/season/[season].tsx`
    - `client-mobile/app/episode/[id].tsx`
    - `client-mobile/app/lists/[id].tsx`
    - `client-mobile/app/settings.tsx`
    - `client-mobile/app/_layout.tsx`
    - `client-mobile/app/statistics.tsx`
    - `client-mobile/app.json`
    - `client-mobile/store/watchStore.ts`
    - `client-mobile/store/listsStore.ts`
  - Backend:
    - `backend/core/auth_views.py`
    - `backend/core/views.py`
    - `backend/core/password_reset.py`
  - Tests:
    - New: `seasonToggle`, `sessionReset`, `listDetailScreen`, `statisticsScreen`
    - Extended: `ratingReviewCard`, `watchStore`, `apiTokenCache`
    - Backend: `test_push_token.py` (new, 3 tests); `test_password_reset.py` (+1)
- **Verification:**
  - `npm run typecheck`: clean.
  - `npx jest`: 44 suites / 220 pass (was 38 / 202).
  - pytest: 301 pass (was 297; +3 `test_push_token.py`, +1 password reset).
  - The session-reset test was mutation-checked: it fails if the watch store is left out.
  - The existing "no review yet" test now mocks a real 404 instead of a bare Error.
- **Not verified / known:**
  - Nothing was run on a device.
  - Timing races were traced in code only:
    - a request already in flight at logout could still write account A's profile after the reset;
    - an older list-detail fetch landing late can replace the newer one in the store (the screen now shows it as loading or empty instead of the wrong list).
  - Discarding a stale fetch (fix 6) can also drop a history fetch that started at the same moment, until the next focus.
  - The season and episode rollback is covered by the store contract test, not a screen test.
  - The existing ratingReviewCard suite prints a debounced-write error after teardown. That predates these changes.
  - No commit (shared working tree).
- **Next:** the remaining audit items are ranked with fixes in `docs/audit/2026-12-04-remaining-fixes.md`. The full audit with evidence is in `docs/audit/2026-12-04-full-audit.md`. Start a fresh chat from there.

## 2026-12-04 — Google sign-in button in the Sign In shape

- **What:** the "Sign in with Google" button on login and register is now a custom button in the Sign In shape (full width, 52 tall, radius 14) instead of Google's native `GoogleSigninButton`, which drew its own square corners and inset on Android and never matched. Colours follow Google's branding guidelines, not the app accent (user chose option A of three): dark theme `#131314` fill, `#8E918F` 1px stroke, `#E3E3E3` text; light theme white, `#747775`, `#1F1F1F`; standard four-colour G drawn with react-native-svg. Lime was rejected: it would duplicate Sign In as a second main action and Google's guidelines forbid recolouring.
- **States:** press uses `PressableScale` (respects Reduce Motion); while Google sign-in runs the spinner shows inside the same button; while another sign-in or the form is busy it dims to 0.6 and is disabled. Accessible name "Sign in with Google", role button, busy/disabled state.
- **Unchanged:** `signInWithGoogle()` flow and the native Google sign-in module, the Apple button, the divider. JS-only, so it ships with `eas update`.
- **Files:** `client-mobile/components/SocialSignInButtons.tsx`, `client-mobile/__tests__/googleSignInButton.test.tsx` (new, 2).
- **Verification:** new tests failed on the old component (no button named "Sign in with Google") and pass now. `npm run typecheck` clean; `npx jest` 40 suites / 205 pass.
- **Not verified / known:** not yet seen on a device in either theme. Label uses the system font (Roboto on Android, SF on iOS) at 16/600 to match Sign In; Google's kit suggests Roboto Medium 14. No commit (shared working tree).

## 2026-12-04 — Round clean logo on login and native splash

- **What:** the login screen and the native splash now show the same round, tile-less orbit logo as the preloader (`assets/glix-logo.png`), replacing the rounded-square black-tile artwork. On the login screen's light theme the rings sit on a 72 pt black disc, so the white glass rings stay visible on `#EDEEEA` (the user chose this). Dark theme shows the rings bare on black, like the preloader.
- **Not changed:** app icon (`icon.png`), Android adaptive icon and favicon keep the tile, because the OS crops app icons into its own shape. `Glix.png` (the source art the icons were resized from) and `splash-icon.png` stay on disk, unused by code.
- **Files:** `client-mobile/app/login.tsx` (logo wrapped in a round `View`, 60 pt image inside), `client-mobile/app.json` (`splash.image` → `./assets/glix-logo.png`), `client-mobile/__tests__/loginLogo.test.tsx` (new, 1).
- **Verification:** new test failed on the old login screen and passes now. `npm run typecheck` clean; `npx jest` 39 suites / 203 pass.
- **Not verified / known:**
  - The native splash change only appears after a new EAS build. `eas update` ships the login change but not the splash.
  - On the legacy `splash` config the image draws at 200 dp, so on the native splash the rings look slightly larger than the preloader's 156 pt logo. Not yet seen on a device.
  - Login logo not yet checked on a device in either theme.
  - No commit (shared working tree).

## 2026-12-04 — Platform logos on the release rail

- **What:** each card on Discover's "New on Streaming" / "New Digital Releases" rail shows the platform(s) it streams on as a 26 pt logo tile in the poster's top-right corner (direction A of three, picked by the user from `docs/prototypes/2026-12-04-release-platform-logos.html`). Two tiles at most, then a `+N` pill; a platform with no logo shows a name pill; no platform data shows nothing (card unchanged).
- **Backend:** `recent_release_items` adds `providers: [{provider_id, provider_name, logo_path}]` to each capped item, from the existing `get_watch_providers` / `get_movie_watch_providers` (per-title 12 h cache, live TMDB fetch on miss, 8-thread pool; user chose live fetch). Only platforms matching the selected platform filter and access types are kept, in flatrate → free → ads → rent → buy order. Any fetch error gives that item `[]`; the rail never fails for it. Rail cache key `release_rail:v2` → `v3`. The field is optional, so older app builds ignore it.
- **Client:** `DiscoverMediaItem.providers?` / `MediaItem.providers?`; `HorizontalMediaList` draws `ProviderCorner` only when an item has providers (only release items do, so For You, trending, genre and analytics rails are unchanged). Fixed colours in both themes (it sits on the photo, like the rating badge). The corner is hidden from screen readers; the card label becomes "Arcane, on Netflix" / "…on Crunchyroll and 2 more". The source row under the rail adds a "Streaming data: JustWatch" link (TMDB terms).
- **Files:** `backend/core/release_sources.py`, `backend/core/tests/test_release_sources.py` (+4), `client-mobile/store/discoverStore.ts`, `client-mobile/components/HorizontalMediaList.tsx`, `client-mobile/app/(tabs)/discover.tsx`, `client-mobile/__tests__/releaseProviderTile.test.tsx` (new, 4). Spec `docs/superpowers/specs/2026-12-04-release-platform-logos-design.md`, plan `docs/superpowers/plans/2026-12-04-release-platform-logos.md`.
- **Verification:** new tests watched failing first (backend `KeyError: 'providers'`/v2 key; client 3 of 4). `npm run typecheck` clean; `npx jest` 38 suites / 202 pass (was 37 / 198); pytest 297 pass (was 293). `test_discover_prewarm` failed once in a baseline run that ran alongside jest and passed alone and in the final full run: timing-sensitive, unrelated.
- **Not verified / known:**
  - Not seen on a device in dark/light; cold-rail latency against live TMDB not measured (up to 40 provider calls, 8 at a time, once per 30-min rail cache).
  - Minor, left as is: when every platform lacks a logo and there are several, the pill shows only the first name (no `+N`); the screen-reader label still gives the full count.
  - No commit (shared working tree).

## 2026-12-04 — Watch heatmap days follow the viewer's time zone

- **Problem (two parts):**
  - The backend grouped heatmap activity by UTC day. Late-night watching therefore landed on the wrong day for anyone outside UTC. In Kolkata, 00:00–05:30 counted as the day before; in the US, evenings counted as the next day.
  - The client parsed `YYYY-MM-DD` as UTC midnight and then read `getDay()`/`getMonth()` in local time. West of UTC (the Americas), every cell sat one weekday row off, and month labels could show the previous month.
- **Diagnosis note:** the first guess (`isoDate` using UTC) was wrong. The cursor is UTC on purpose and matched the backend. It was re-checked against the code before any change was made.
- **Fix (backend):**
  - `GET /analytics/heatmap/` (dense and `?range=all`) and `GET /analytics/streak/` now take `?timezone=<IANA>`, the same parameter Year Review already uses.
  - The views run the existing helpers under `timezone.override(zone)`, so every `watched_at__date` bucket and "today" is the viewer's day. The helpers now use `timezone.localdate()`.
  - A missing, unknown or malformed zone (including over-long names, which raise `OSError`) falls back to UTC, so older app builds get exactly the old response and bad input never causes a 500.
  - The all-time cache key now includes the zone (`analytics_heatmap_all:{user}:{zone}`). Old keys expire on their 900 s TTL; nothing else read or busted them.
- **Fix (client):**
  - The store sends `timezone: deviceTimeZone()` (new helper in `lib/dateFormat.ts`) on `fetchHeatmap`, `fetchHeatmapAll` and `fetchStreak`.
  - `WatchHeatmap` reads weekday and month with the UTC getters.
  - The full-year fill ends on the device's local today (`todayLocalIso`) instead of comparing against the UTC instant.
  - The grid builder (`buildGrid`) and `buildDenseYearDays` are now exported for tests.
- **Files:** `backend/core/analytics_views.py`, `backend/core/cache_keys.py`, `backend/core/tests/test_analytics_views.py` (+4 tests), `client-mobile/components/WatchHeatmap.tsx`, `client-mobile/lib/dateFormat.ts`, `client-mobile/store/watchStore.ts`, `client-mobile/__tests__/watchHeatmap.test.ts` (new, 5 tests).
- **Tests:**
  - Backend: a 22:00 UTC watch lands on day D in UTC and on D+1 for Kolkata; the window ends on Kolkata's today; a bad zone falls back to UTC; the all-time view never serves a cached UTC payload to another zone; the streak strip uses the zone.
  - Client: New York, UTC and Kolkata offsets are emulated through the Date getters, because jest can't switch the process time zone per test. Sunday 1 March 2026 lands in the first row with a "Mar" label in all three zones, and the full year ends on the local today in a New York evening and just after midnight in Kolkata.
  - Mutation check: the client test fails against both old behaviours (local getters, and a UTC "today").
- **Rules:** a new "check twice, then a third time" rule for bug fixes was added to `CLAUDE.md` §1 and `WATCHTRACKER_AI_PLAYBOOK/AI_RULES.md` (user request).
- **Verification:** `npm run typecheck` clean; `npx jest` 37 suites / 198 pass (was 36 / 193); pytest 293 pass (was 289).
- **Not verified / left as is:**
  - Not tested on a device.
  - Existing gap, not changed: `AnalyticsYearReviewView` doesn't catch `OSError`, so an over-long `?timezone=` still returns a 500 there instead of a 400.
  - Zone resolution in the production Docker image (`python:3.12-slim`) was not tested. Year Review already depends on it, and an unresolvable zone falls back to UTC.
  - The streak *counter* (`WatchStreak`, updated in `signals._update_watch_streak`) still counts UTC days. Making it local needs the user's zone stored on the server; that is a separate change.

## 2026-12-04 — Dead-code cleanup

- **What:** repo-wide dead-code sweep (client-mobile + backend), then removed only items with zero references anywhere, confirmed by two independent searches (scripted scan + separate grep pass) and `git log -S` history. User approved the list before deletion.
- **Removed (5):**
  - `client-mobile/app/(tabs)/index.tsx` — `styles.headerTitle` (never used, also unused at HEAD; file never passes `styles` to children).
  - `client-mobile/store/discoverStore.ts` — `setSortOrder`, `setSelectedLanguage`, `setAnimeOnly` (wrappers left behind when the filter sheet moved to `applyFilters` in 0b83a6d).
  - `client-mobile/store/watchStore.ts` — `logInteraction` (never called; `app/episode/[id].tsx` posts `/episode/interaction/` itself) and `clearUnlockedBadges` (never called; the badge modal uses `popUnlockedBadge`).
  - `backend/core/services.py` — `TMDBService.get_show_status` (never called).
- **Already clean:** no unimported files, no unused assets, no unused imports/locals (tsconfig `noUnusedLocals` + flake8 F401/F841).
- **Kept on purpose ("unsure"):**
  - `listsStore.renameList` — no caller, but a ready action for the real `PATCH /lists/<id>/` rename and the lists area has uncommitted in-progress work.
  - `discoverStore` write-only fields `forYouError`, `isLoadingForYou`, `isLoadingGenreCovers`, `isLoadingReleases` — not read or persisted, but they are the hooks for the missing loading/error UI.
  - Small exact duplicates (`timeAgo`, `formatRuntime`, `plural`, `shortDate`, `widgetUri`, `pad`) — all copies live; merging is a refactor, not a deletion.
  - Near-duplicates with different behaviour: `extractErrorMessage` in login/forgot-password vs `lib/errors`, `formatRuntime` in `movie/[id]`, `timeAgo` in ActivityRow.
  - `/analytics/mvp-characters/` (no caller; kept per earlier AUDIT decision; removing endpoints can break old app builds) and `/moderation/reports/*` (staff API).
  - Convention-wired code: admin classes, signal receivers, Celery `worker_ready` hook, settings, `plugins/withExcludeLegacySupportLibs.js` (app.json).
- **Possible bug found (not changed):** `components/WatchHeatmap.tsx` `isoDate` uses `toISOString()` (UTC date), unlike `lib/theater.ts` (local date) — late-night activity may land on the wrong day for non-UTC users.
- **Verification:** baseline before removal — `npm run typecheck` clean, `npx jest` 36 suites / 193 pass, pytest 289 pass. After — typecheck clean, jest 36 / 193 pass, pytest 289 pass.
- **Not verified:** on a device (no behaviour change expected; removed code had no callers).

## 2026-12-03 — Karpathy reminder hook

- **What:** new project file `.claude/settings.json` with one `UserPromptSubmit` command hook. On every prompt it injects one line telling Claude to load the `karpathy-guidelines` skill first and open the reply with the `Karpathy: … → verify: …` line (CLAUDE.md §1). Requested from the Year Wrap session.
- **Files:** `.claude/settings.json` (new). No app code touched.
- **Verified:** the settings file parses; the stored command runs under bash and prints the reminder (exit 0).
- **Unverified:** that it fires in a live session. UserPromptSubmit cannot be triggered mid-turn; it should apply from the next prompt, or from a new session if the settings watcher did not pick the new file up.

## 2026-12-03 — Instant episode tick on the season screen

- **Problem:** on `app/show/[id]/season/[season].tsx`, ticking an episode showed a spinner in the circle until three things finished one after another: the catch-up check (`POST /watch-state/catchup-check/`), the toggle (`POST /watch-state/toggle/`) and an awaited full watchlist refetch. On a slow connection that read as lag.
- **Fix:** the tick shows the moment you tap. Every outcome of the catch-up check (nothing to catch up, Confirm, Just this one, Never for this show) ends with the tapped episode watched, so the check and the request now run behind the tick. The spinner is gone from this path; unticking was already optimistic and now has no spinner either.
- A tap on the same episode while its request is on the wire is ignored (an `inFlightIds` ref, released as soon as the toggle POST lands rather than after the watchlist refetch). The server endpoint flips state, so an overlapping tap could otherwise send it the wrong way.
- If the request fails, the tick reverts and the error shows (unchanged). Rewatch-mode taps still show the spinner (separate path, not touched).
- Test: new `__tests__/seasonTick.test.tsx`. It renders the season screen, taps a tick, and checks that the tick is watched before the server answers and that a re-tap mid-request sends nothing. After the check answers, exactly one toggle is sent. The test fails against the old logic ("Unable to find … watched").
- Verification: `npm run typecheck` clean; `npx jest` 36 suites / 193 tests pass. Two of five full runs had a different unrelated suite fail (`seriesWatchCalculator`, then `warmup`); both pass alone and on the other runs, so this looks like load timing, not this change.
- Not verified on a phone (no device here).

## 2026-12-03 — Header blur tiered per phone, heart pop on likes

- **Header blur that fits the phone** (`lib/blurTier.ts`, `components/ProgressiveBlur.tsx`; used by the floating title bar on `app/show/[id].tsx` and `app/movie/[id].tsx`, replacing their GlassBlur/BlurView + flat tint and the show page's hairline). Each launch picks a tier:
  - `full` (iPhone, web): one live blur behind the bar.
  - `single` (Android 12+ with ≥ 5.5 GB usable RAM and year class ≥ 2020 or unknown): one real blur via expo-blur `dimezisBlurView` (RenderEffect on the GPU), mounted only while the bar is showing.
  - `fade` (older / low-RAM Android, unknown hardware, or Reduce Transparency on): no blur, the screen colour.
  - Every tier adds a 36 px tint tail under the bar, so content melts into the header instead of hitting a hard edge.
- Tried and dropped: 4 then 8 stacked thin blur bands for a true blur ramp. Each strip samples only its own pixels, so zoomed screenshots showed streaks and hard lines. A smooth blur ramp needs `@react-native-masked-view/masked-view` (one blur + gradient mask); it is not in package.json and needs sign-off.
- `AccessibilityInfo.isReduceTransparencyEnabled` doesn't exist on react-native-web; it is guarded (it crashed the header on web before the guard).
- **Heart pop** (`components/LikeButton.tsx`, comments and replies): when a comment becomes liked, the heart squashes, springs past full size and settles, with a small spark (`SparkBurst`, accentInk). Unliking just settles. Under Reduce Motion there is no pop or spark. The heart now stays visible while the request runs (the button is still disabled) instead of being swapped for a spinner; both callers update optimistically, so the spinner was hiding the change.
- Tests: `__tests__/premiumMotion.test.ts` +4 (`pickBlurTier`: iOS/web full, strong Android single, budget/old/unknown Android fade, Reduce Transparency always fade).
- Verification: `npm run typecheck` clean; `npx jest` 35 suites / 192 tests pass. Headless Chrome at 3× zoom, temporary route with posters scrolling under a header, each tier forced via a temporary override (route and override removed): all three tiers in dark and light, plus the heart frames (outline, squash + spark, pop, settled).
- Not verified: on real devices (the `single` tier's dimezis blur and its frame rate on an Android 12+ phone; the `fade` path on a real budget phone; iOS UIVisualEffectView look); the Android bar switches from the screen colour to blur partway through its fade-in (at the existing interactive threshold), which should be checked on a device.
- Dev note: Metro on this machine kept serving a stale web bundle after edits; restart the dev server before trusting a re-shot.

## 2026-12-03 — Premium motion pass: 15 picks from the UI library scout

Built from `docs/research/2026-12-03-ui-library-scout.md` / `docs/prototypes/2026-12-03-ui-picks.html`. No new packages; StyleSheet + theme tokens, lucide, lime + red only. Every effect animates transform/opacity (or an SVG dash offset) on the UI thread and is still or instant under Reduce Motion.

- **Theme circle reveal** (`components/ThemeReveal.tsx`, host in `app/_layout.tsx`, used by Settings > Appearance and the Dark-mode "Try it"): a solid circle in the new theme's background grows from the tap point, the theme switches while the screen is fully covered, then the circle fades. No screenshot/view-shot, so it stays cheap on low-end Android. Instant when Reduce Motion is on or the resolved theme doesn't change.
- **Dynamic Island toast** (`components/Snackbar.tsx`): black pill under the status bar that springs open from a capsule, optional poster thumb (`thumb` prop, wired on show/movie pages) or a lime check. Same in both themes. `bottomOffset` prop removed (Shows/Profile callers updated). All Snackbars now sit at the top.
- **Quick Peek** (`components/QuickPeek.tsx`, host in `_layout`): long-press a library poster/row (ShowRow, MovieRow, ShowPosterCard, MoviePosterCard) for a card with art, badge, progress, Mark watched, Open, Add to list. Steps aside on filters where long-press already toggles the neon highlight.
- **Highlighter draw-in** (`components/Highlight.tsx`): lime sweep behind the light-theme review verdict and End Credits' "Marked".
- **Rolling digits** (`components/CountUp.tsx`): odometer columns, staggered; 100+ shows as a whole number (columns can't shrink-to-fit). Used by Year Review and End Credits.
- **Spoiler unscramble** (`lib/scramble.ts`, `components/ScrambleText.tsx`): tapping a hidden episode overview decrypts it (EpisodeRow). Screen readers get the real text.
- **Border beam** (`components/BorderBeam.tsx`): lime light travelling round today's collapsed Upcoming group.
- **Edge fade** (`components/EdgeFade.tsx`): Discover rails fade into the background at both edges.
- **Smooth heights** (`components/AutoHeight.tsx`): Upcoming group expand and the review note/quote swap spring to their new height instead of jumping.
- **Rotating search placeholder** (`app/search.tsx`): cycles "Try "Severance"" through the Discover feed's trending shows; plain "Search shows" before the feed loads or under Reduce Motion.
- **Lime spark on tick** (`components/SparkBurst.tsx`): 8 rays burst when an episode flips to watched (EpisodeRow); never on mount/recycle.
- **One-time "New" tips** (`components/IntroTip.tsx`, `preferencesStore.seenTips` / `markTipSeen`): first one is "Share it as a story" under a saved review; closes on X or on first Share. Hidden until prefs rehydrate so it never flashes back.
- **Folder-style lists** (`app/lists/index.tsx`): the 2×2 cropped collage became up to 3 whole posters fanned like a folder, opening wider while the card is pressed (same 64px footprint, so no posters lost).
- **Tilt + glare badge** (`components/TiltBadge.tsx` in `BadgeUnlockModal`): drag the medallion to tilt it in 3D with a moving glare; idle sway; springs back.
- **Animated tab icons** (`components/LiquidTabBar.tsx`): on selection the TV hops, the film reel turns, the compass swings (existing), the person pops.
- Skipped on purpose: progressive header blur (expo-blur on Android is the costly path the cheap-phone requirement rules out; edge fade covers the rails). Heart pop on LikeButton not done (not in the list).
- Tests: new `__tests__/premiumMotion.test.ts` (5: scrambleFrame, coverRadius, formatCount, seenTips). `cardInteractions.test.tsx` mocks QuickPeek; `ratingReviewCard.test.tsx` lucide mock adds `X`; `yearReviewScreen.test.tsx` theme mock spreads the real module.
- Verification: `npm run typecheck` clean; `npx jest` 35 suites / 188 tests pass. Web screenshots (headless Chrome, temporary sample-data route, deleted) in dark + light: gallery (odometer, highlight, spark, beam, edge fade, accordion, tip), island opening/open, Quick Peek, My Lists rest + pressed fan, search placeholder cycling, badge tilt + glare, theme reveal mid-sweep.
- Not verified: frame rate on a real low-end Android; native haptics; tab icon motion on screen (tabs need a signed-in session); tilt gesture on a real touch screen (web used mouse drag). Border beam is faint on the light theme (lime on near-white) — by design, may want `accentInk` there.

## 2026-12-03 — Premium reviews, story share (Poster / Card / Ticket) and Dark-mode hint

- **Review card** (`components/RatingReviewCard.tsx`): "YOUR REVIEW" eyebrow, a verdict word for every half-star (`lib/reviewShare.ts` `verdict`, 4.5 = "Loved it"), 36px stars, a soft lime corner glow, the saved note shown as a tappable quote ("Edit · only you can see this"), "Reviewed {date}" from the review's `updated_at`, and a **Share review** button. Light theme: ink stars, lime highlighter behind the verdict, white card with a smaller glow. Save/delete/half-star logic unchanged.
- **Story share** (`components/ReviewShareImage.tsx`, `components/ReviewShareSheet.tsx`): 360×640 view captured at 1080×1920 (view-shot + expo-sharing, same as End Credits). Three styles the user switches between in the sheet: **Poster** (poster on its blurred art, stars, verdict, quote, @user on GLIX), **Card** (glass review card on the art), **Ticket** (cinema ticket stub, "FROM MY SEAT"/"FROM MY COUCH"). "Include my review text" toggle; long notes cut at a word boundary (`fitNote`). Always the dark palette. Movie and show screens pass title/year/poster/backdrop via the new optional `share` prop.
- **Settings > Appearance** (`app/settings.tsx`): when not in Dark, a small "Glix is made for the dark — True black, glowing artwork. Best in Dark. · Try it" card that switches to Dark; in Dark, one line "You're seeing Glix the way it was designed."
- Mockup: `docs/prototypes/2026-12-02-review-share.html` (+ .png). Spec: `docs/superpowers/specs/2026-12-03-review-share-design.md`.
- Tests: `__tests__/reviewShare.test.ts` (7), `__tests__/ratingReviewCard.test.tsx` (2: saved review → verdict/quote/date → sheet → Ticket → share called; unrated → "How was it?", no Share).
- Verification: `npm run typecheck` clean; `npx jest` 34 suites / 183 tests pass. Web screenshots (temporary sample-data route, deleted) of the card dark + light, the sheet in both themes, all three images and both Settings states. No backend change.
- Not verified: the actual capture + Instagram share on a real phone; the web Switch thumb shows the browser's default teal (native uses the black `thumbColor`).

## 2026-12-02 — End Credits: light theme refinement

- `components/EndCreditsStory.tsx`, light theme only (dark unchanged, re-checked):
  - Hero words (year on the intro, hours, favourite genre, watcher type) sit on a lime highlighter block in black type (`Marked`, the Share button's lime/onAccent pairing); lime-ink text on paper read as muddy olive.
  - Bars (series/movie split, genre bars, highlighted month, top-show ranks) in ink (`textPrimary`); other months at 14% ink instead of the near-invisible `trackRing`.
  - Blurred washes lifted toward paper (50% page-colour scrim) so they read as a tint, not a grey smudge; intro poster wall stays vivid up top and fades to paper only behind the text (gradient instead of a flat 45% overlay).
  - #1 show halo is a lime glow (50% `accentFill`) instead of an olive-grey disc; dimmed tease lines settle at 50% instead of 40%.
- Verified: typecheck clean, client Jest 174/174; all 10 cards re-rendered light and dark in headless Chrome on a temporary sample-data route (deleted afterwards): `docs/prototypes/2026-12-02-end-credits-light.jpg`. Not verified on a device.

## 2026-12-02 — End Credits: full-screen story share image

- New `components/EndCreditsShareImage.tsx`: a 9:16 "movie poster" of the year, laid out at 360×640 and captured at 1080×1920 so it fills a story edge to edge (Spotify / Apple Replay style; the earlier near-square card floated on the story app's own gradient — compare `docs/prototypes/2026-12-02-end-credits-story-share.html`). Blurred #1-title art, a collage of the #1 poster with up to 4 more fanned behind, huge year, "N HOURS OF STORIES", episodes / films / day-streak strip, watcher type, and a film-poster billing block ("STARRING … ALSO FEATURING … GENRE … PRIME TIME … FAVOURITE DAY") signed GLIX. Always the dark palette, so a shared year looks the same in either theme.
- `components/EndCreditsStory.tsx`: the finale card now shows that exact image scaled to fit (what you see is what you share); Share captures it at 3× (`captureRef` width/height). The old in-story share card and its styles were removed.
- Verified: typecheck clean, client Jest 174/174; rendered in headless Chrome on a temporary sample-data route (deleted afterwards): `docs/prototypes/2026-12-02-end-credits-share-image.jpg` (image + finale). Not verified: the captured PNG on a device and how a story app crops it.

## 2026-12-02 — End Credits: year-end story recap

- New **End Credits**, a Spotify Wrapped / Apple Replay style story of the user's year, picked from `docs/prototypes/2026-12-02-year-wrapped.html` (option A · Stories). Spec: `docs/superpowers/specs/2026-12-02-end-credits-design.md`; research notes in the side-session notes folder.
  - `app/end-credits.tsx` (route `?year=`, full-screen modal, fade) loads the year and plays `components/EndCreditsStory.tsx`: up to 10 full-screen cards over the year's own blurred artwork (`ArtworkWash`): intro (drifting poster wall), hours count-up, #1 show (tease → reveal with halo), top 5 shows, movies (poster fan, top rated, comfort rewatch), big screen (theater visits), taste (genre + growing bars), rhythm (month bars, streak, favourite day, biggest day, prime time), watcher type, finale share card (Share via view-shot / Full breakdown → Year in Review). Tap right/left, hold to pause, 6.5 s auto-advance (off on the last card and with a screen reader), light haptic per card. Reduce Motion: no entrances/drift, numbers land instantly.
  - Season (`lib/endCredits.ts::endCreditsYear`): 1 Dec – 15 Jan, from the device date every time, no fixed year. December = this year (live: refetches after any watch via `analyticsDirtyAt`); 1–15 Jan = last year; otherwise gone. Re-checked when the app returns to the foreground (`lib/useEndCredits.ts`).
  - Entry points: `components/EndCreditsBanner.tsx` — Shows tab card (closable per year: `preferencesStore.endCreditsHiddenYear` / `hideEndCredits`), Profile card that replaces the Year in Review row in season; both hidden when the year has no watches. Year in Review gets "Play your {year} End Credits" and accepts `?year=`.
  - Logic in `lib/endCredits.ts`: `endCreditsYear`, `primeTime`, `daysAndHours`, `watcherType` (Night Owl / Comfort Rewatcher / Cinephile / Binge Voyager / Completionist / Explorer / Steady Viewer, first rule that fits, plus 3 facts), `creditCards` (drops cards with nothing to show).
  - End Credits data is cached per year outside watchStore's single `yearReview` slot, so the Shows/Profile banners never overwrite the year Year in Review is browsing.
- Backend: `core/year_review.py` adds `backdrop_path` per title and `hour_counts` (24 local-hour buckets) from the same `values()` pass, no new queries; `YearReviewSerializer.hour_counts`.
- Tests: `__tests__/endCredits.test.ts` (5: window edges, prime time, days/hours, archetypes, card skipping), `test_year_review.py` +1 (backdrops, Kolkata hour buckets, API field); `yearReviewScreen.test.tsx` mocks updated (`useLocalSearchParams`, `Play`). Backend pytest 289 passed; client Jest 174/174; typecheck clean.
- Verified in headless Chrome at 390×844 on a temporary sample-data route (deleted afterwards), dark and light: Shows banner, Profile card, all 10 cards (`docs/prototypes/2026-12-02-end-credits-dark.jpg` / `-light.jpg`). Not verified: a real account's data (web can't sign in), sharing the PNG and haptics on a device, Android/iOS motion performance.

## 2026-12-02 — My Anime icon: torii gate

- New `components/ToriiIcon.tsx`: a minimal torii gate drawn to lucide's spec (24 viewBox, round caps/joins; takes `color`, `size`, `strokeWidth`) via `react-native-svg`, since lucide has no torii. Replaces `Sparkles` everywhere it stood for anime: the Profile "My Anime" row (`app/(tabs)/profile.tsx`), and the My Anime screen's header and empty state (`app/profile/anime.tsx`). `Sparkles` had no other users in those files, so its imports were removed.
- Verified: typecheck clean, client Jest 169/169; side-by-side render with the My Shows / My Movies icons at 18 and 36 px in `docs/prototypes/2026-12-02-anime-icon.html`. Not yet checked on a device.

## 2026-12-02 — Plan your watch: smarter planner, new card

- Rebuilt the show page's "Plan your watch" card (`components/SeriesWatchCalculator.tsx`, same props) to the combined design picked from `docs/prototypes/2026-12-02-watch-plan.html` (options A/B/C) and `docs/prototypes/2026-12-02-watch-plan-v2.html` (final). Spec: `docs/superpowers/specs/2026-12-02-watch-planner-design.md`; plan: `docs/superpowers/plans/2026-12-02-watch-planner.md`.
  - Closed card shows the answer: "{Season 2} · done by {date}".
  - Open: the answer (finish date; "N episodes · about X min each · total"; "Watching 1h every day"; when episodes haven't aired yet, an out-now/to-air bar and "N out now — caught up by {date}; the rest arrive as they air; the last one airs {date}"), then **What to watch** as radio rows each showing its own finish date (Up next, Everything left, Whole series / rewatch, One season with season chips: ✓ watched, dot = airing), then **Your pace** (one −/+ stepper, 15 min steps, 15 min–8 h, and 7 day buttons; at least one day stays on). Notes only when some runtimes are estimated or episodes have no air date.
- Logic (`lib/watchPlan.ts`): `seriesWorkload`/`planSeries` (only used by this card) replaced by `watchChoices`, `planWatch`, `seasonSummaries`. Plans day by day: each watch day spends the pace on episodes in order (an episode can run over into the next day), but only on episodes airing by the end of that day (`resolveAirInstant`: exact time, broadcast slot, air date), so an airing season can't finish before its finale. Specials (season 0) and undated episodes are left out; uncached seasons (`total_episodes − cached`) count as aired at the average runtime, as before. Rows that would repeat are hidden (Up next when nothing is unwatched, Everything left when it equals Up next, One season when there's one season); One season defaults to the season after Up next. Plans over 30 years away show "Years away".
- Pace is remembered for every show: `store/preferencesStore.ts` gains `watchPace` + `setWatchPace` (default 1h, every day). The old free-text minutes field and "Weekdays only" switch are gone.
- Tests: `watchPlan.test.ts` rewritten (7: release-bound finish + caught-up date, broadcast slot same day, specials/undated/estimated/uncached, hide + default rules, chosen days and spanning, invalid pace and 30-year cap, season chips), `seriesWatchCalculator.test.tsx` rewritten (3), `preferencesStore.test.ts` +1. All new tests failed first. Client Jest 169/169, typecheck clean.
- Verified in the web preview on a temporary sample-data route (deleted afterwards), dark and light: closed summary, choices with dates, airing season with the release note and bar, season chips, stepper. Not verified: the real show page with live data (the web build can't sign in) and anything on a device. Not covered: per-episode rewatch progress (not in the watchlist payload), seasons whose episodes aren't cached yet only count via `total_episodes`.

## 2026-12-01 — Air-time mark gate on season, episode and show pages

- Follow-up to the Upcoming fix: every remaining **mark-watched** control now uses `hasAiredAt` (real air instant: exact TVmaze time, then the show's broadcast slot, then local midnight of air_date) instead of the date-only `hasAired`.
  - `components/EpisodeRow.tsx` (season list toggle): new optional `airsTime`/`airsTimezone` props; uses `episode.air_datetime` + the slot.
  - `app/show/[id]/season/[season].tsx`: the aired list (drives the progress ring, "Mark all" and catch-up) and each `EpisodeRow` get the show's slot; `ShowSummary` type declares `airs_time`/`airs_timezone` (already in the `/shows/<id>/` response).
  - `app/episode/[id].tsx`: the watch button's lock and the mark handler; `EpisodeDetail`/`EpisodeShowSummary` types declare `air_datetime` and the slot.
  - `app/show/[id].tsx`: the season bulk-mark from the show page.
- Backend: `EpisodeDetailView` (`core/search_views.py`) now includes `airs_time`/`airs_timezone` in its `show` summary (additive; older clients ignore it). Server mark gate unchanged (date-based, deliberately lenient).
- Deliberately unchanged: the show page's season-card progress counts (`seasonProgress`) stay date-based to match the server's `aired_episode_count`, so a season card can't read complete while the show progress doesn't. Movies stay date-only (no air times).
- Tests: new `__tests__/episodeRow.test.tsx` (locked before the exact instant even when dated today; broadcast-slot fallback; unlocked once aired; watched always un-watchable) and `core/tests/test_episode_detail.py` (slot in the episode payload). Both failed first. Client Jest 162/162, typecheck clean.  Backend pytest 288/288. Not yet checked on a device.

## 2026-12-01 — Fix: unreleased episodes markable in Upcoming; scrambled Watch List on open

- **Upcoming showed a mark-watched circle on episodes airing tomorrow** (e.g. Stick S02E06, Bad Monkey S02E01 under "TOMORROW"). Root cause: the gate used `hasAired(item.airDate)` — TMDB's bare network-local calendar date — while the row's header and countdown use the real air instant (`resolveAirInstant`). A US evening episode is dated "today" in the US but airs tomorrow morning in India, so the date-only check passed hours early. Fix: new `hasAiredAt(airDate, airDateTime, airsTime, airsTimezone, now)` in `lib/dateFormat.ts` (same instant order as `resolveAirInstant`: exact TVmaze time, then broadcast slot, then local midnight of air_date — so date-only items behave exactly as before). Used for the Upcoming list row and grid checkmark (`app/(tabs)/index.tsx`), the grouped card's per-episode and Mark all controls (`components/UpcomingGroupCard.tsx`), and the Watch List row's `isAired` (same data). Server gate (`core/dates.py`) intentionally unchanged: it is date-based and deliberately never stricter than any client, so the client being stricter is the safe direction. Not changed: season list, episode page and show page gates still use `hasAired(air_date)` (they don't have the broadcast slot to hand).
- **Watch List cards opened scrambled** (large gaps between cards, some shifted ~35 px sideways), only right after opening the app. Root cause (strong evidence, not reproduced on a device): the first-load row wave (`EaseIn`, added 2026-11-18) used a Reanimated layout animation (`entering={FadeInUp…}`) on views inside FlashList cells. FlashList positions and recycles those cells itself, and Reanimated's layout-animation system also drives their frames; on a cold start the two conflicted. It was the only layout animation inside FlashList cells in the app (Watch List, Upcoming and History rows). Fix: `components/EaseIn.tsx`, the same staggered fade-and-rise (first 8 rows, 45 ms step, 280 ms) driven by a plain opacity/translateY style that never touches layout; decided once at mount, skipped under Reduce Motion. The local `EaseIn` and the now-unused imports were removed from `index.tsx`.
- Tests: `dateFormat.test.ts` (+3: exact instant, broadcast slot, date-only fallback), `upcomingGroupCard.test.tsx` (+1: no mark controls before the instant), new `easeIn.test.tsx` (no layout-animation props; hidden start for rows 0–7 only; in place when inactive or Reduce Motion). All failed before the fixes. Client Jest 159/159, typecheck clean. Needs a device check for the scrambled-list fix.

## 2026-12-01 — Ambient wash on 5 title screens

- New `components/ArtworkWash.tsx`: the wash recipe (w300 blurred art, 40 px edge overscan, 12-strip blur band over a photo's bottom edge, eased fade to the page colour, light-theme pastel + sheen) as one shared component. `HeroCarousel` now imports its constants, `WashStyle`/`DARK_WASH`/`LIGHT_WASH` and `BlurLayer` from it instead of keeping copies (behaviour unchanged; its 5 tests pass). Two shapes: under a photo (`artHeight` > 0, rendered after the photo and before the content) or poster-only (`artHeight` 0, starts at the top with a page-colour floor, 30% dark / 45% light, so header text stays readable).
- Applied (picked 5 of 7 mocked up in `docs/prototypes/2026-12-01-wash-elsewhere.html`; Year in Review and public profile deliberately kept on the lime brand glow):
  - `app/movie/[id].tsx`: wash under the 300 px backdrop (340 px). The old bottom gradient to hardcoded `#000` (wrong in light) now only shows when a movie has no backdrop, and fades to the page colour.
  - `app/show/[id].tsx`: wash under the 220 px backdrop (340 px). Its flat 35% black overlay became a top-only scrim (icons stay legible) so the photo meets the wash without a darkened step. The blurred tint on the progress card is unchanged.
  - `app/show/[id]/season/[season].tsx`: poster-only wash from the show's backdrop (falls back to poster) behind the header and episode list; `ShowSummary` type now declares the `backdrop_path`/`poster_path` the endpoint already returns.
  - `app/lists/[id].tsx`: wash from the list's first poster; HaloGlow when the list has no artwork.
  - `app/lists/theater.tsx`: wash from the latest visit's poster; HaloGlow before anything is logged.
- Tests: new `__tests__/artworkWash.test.tsx` (no art renders nothing; under a photo = 13 blurred layers from one w300 image, all overscanned; poster-only = 1 layer with the page-colour floor in both themes). Client Jest 152/152, typecheck clean.
- Verified in the web preview against the local API: movie detail (dark and light; Oppenheimer's gold carries under poster, title, actions; sticky title bar still works), list detail (Top Gun's tone behind the header) and Theater watches (latest visit's amber). Not verified: show detail and season pages (the offline local backend has no cached show to open), and anything on a device. The web build shows faint lines at the blur-band strip edges, as on Discover's web preview; the native build composites them smoothly.

## 2026-12-01 — Discover header: no white strip on scroll (light)

- `app/(tabs)/discover.tsx`, `DiscoverSearchHeader`: the full-width header backdrop (GlassBlur + `glassFill` + hairline, fading in over the first 80 px of scroll) now renders in the dark theme only. In light its fill is `glassFill` at 88% paper, which showed as an opaque white strip behind the search bar and Shows/Movies toggle once you scrolled. Light now keeps only the floating pills (search, filter, segment), each with its own glass (GlassBlur + `heroGlassFill`). Dark is unchanged. No token changes.
- Verified: typecheck clean, client Jest 149/149, scrolled light header checked in the web preview (posters show through, pills stay frosted). Not yet checked on a device (note: Android's BlurView doesn't blur here, so on Android the pills are their translucent fill only, as before).

## 2026-12-01 — Discover hero: wash edges fixed (light)

- Bug (reported from the light theme): the ambient wash showed pale, milky bands down both sides of the screen below and at the bottom of the photo. Cause: both blurred layers (the photo-edge band strips and the wash behind For You) were exactly screen-wide (`styles.layer` left/right 0). A 20 px blur fades to transparent over ~2× its radius at the image's own edges, so the page colour showed through at the sides. On black it was nearly invisible; on the light paper it read as grey bands.
- Fix: `components/HeroCarousel.tsx`, `styles.layer` now runs `EDGE = BLUR × 2` (40 px) past each side. The parents already clip (`styles.clip`, `clipAll`), so nothing extra is drawn, and band and wash stay aligned because they share the style. Both themes benefit.
- Test: new `heroCarousel.test.tsx` case asserts every blurred image overscans by ≥40 px on both sides in both themes (failed before the fix, passes after); file 5/5.
- Verified in the web preview (light, Dune/Oppenheimer): colour now runs evenly to both screen edges with no pale side bands. Client Jest 149/149. Not yet checked on a device.

## 2026-12-01 — Discover hero: pinned ambient wash on scroll

- Picked option 2 "Pinned ambient (Apple TV)" from `docs/prototypes/2026-12-01-hero-scroll.html`. `HeroCarousel` takes an optional `pageScrollY` (Discover passes its existing `scrollY`, through `DiscoverFeedBody`). Over the first 520 px of page scroll the wash eases (smoothstep) into the page colour (black / paper) while drifting up at 30% of scroll speed, so the film's colour lingers behind the next rows and fades out instead of sliding off with them.
- Cost: one `useAnimatedStyle` (opacity + translateY) on the existing wash wrapper, UI thread, reusing Discover's scroll handler; no new layer, listener or re-render. Reduce Motion keeps the dim and drops the drift. Overscroll (pull-to-refresh) is clamped to 0.
- Test: `heroCarousel.test.tsx` 4/4 (new: full at 0, 50% at 260 px with 182 px counter-translate, gone by 800). Also fixed two un-awaited `unmount()` calls in that file that overlapped `act()` in the next test.
- Verified live in the web preview by reading the wash layer's style while scrolling: 100% at 0 px, 84% at 130, 50% at 260, 14% at 400, 0% from 520; translateY = 0.7 × scroll. Client: typecheck clean, Jest 148/148. Not yet checked on a device.

## 2026-12-01 — Discover hero: ambient wash in light theme (V2)

- `components/HeroCarousel.tsx`: the light theme now uses the same ambient wash as dark (picked "L1b · Tinted wash, refined" from `docs/prototypes/2026-12-01-hero-light.html`), replacing the 2026-11-18 "lifted card" (rounded-bottom card, artwork glow, black scrim over the photo, 48 px dot strip). One code path for both themes, tuned per theme by a `WashStyle` (`DARK_WASH` / `LIGHT_WASH`).
- Light values: 170 px photo fade (12 strips), colour continues 240 px below the photo and eases through a pastel tint into the paper over 8 stops; caption scrim peaks at 28% behind the text and fades to clear at the photo's edge (black never meets paper, so no grey band); a faint white sheen (0 → 14% → 0) mid-wash keeps the pastel luminous. Dots sit on the View Details row in both themes (lime active, white rest). For You title sits 24 px below the photo in both themes (light: marginBottom −240).
- Removed now-unused light-only code: `EXT`, `LIGHT_RADIUS`, `cardLight`, `gradient` style, the glow layer, and the `bg`/`isDark`/`extra` slide props. Skipped from the mockup: softer poster shadows, because For You posters have no shadow in the app.
- Fixes from the preview: the wash layer was not clipped, so the bottom 60 px of the blurred image (kept tall to hide the blur's dark edge) spilled below the fade as a dark band behind the For You captions, in both themes; the wash container now clips (`clipAll`). The light fade also starts slower (0 → 6% → 20%…) and the sheen peaks lower (50%), removing a step at the photo edge. Scroll-transition options for where the wash meets the page are mocked up in `docs/prototypes/2026-12-01-hero-scroll.html` (not built).
- Verified: typecheck clean, `heroCarousel.test.tsx` 3/3 (light now expects the −240 overlap), checked in the web preview. Not yet checked on a device.

## 2026-12-01 — Discover hero: ambient wash (dark)

- `components/HeroCarousel.tsx`, dark theme only: replaced the 48 px dot strip and heavy bottom scrim with an "ambient wash" (Apple TV / Spotify / Netflix pattern, option A of the browser mockup `docs/prototypes/2026-12-01-hero-bleed.html`). The photo's bottom 150 px fades into a blurred copy of the same artwork (12 strips of rising opacity, ~12 px each so no visible steps). The blurred artwork then continues 220 px (`WASH`) below the photo and eases to the page black over 8 stops (no banding on OLED). The hero pulls the next section up with `marginBottom: -WASH`, so the For You title now sits 24 px below the photo (was 72 px) and its first row sits inside the film's colour.
- The wash lives behind the pager (`AmbientWash`, one per slide ±1) and crossfades by swipe position, so the colour morphs between films instead of sliding with the page. It shares source, blur and geometry with the slide's band, so at rest there is no seam. The caption scrim now covers only the text area and ends exactly where the wash fade starts. Dots moved onto the View Details row (right side).
- Light theme unchanged in this pass (light options mocked up in `docs/prototypes/2026-12-01-hero-light.html`, awaiting a pick). Discover is the only `HeroCarousel` caller.
- Verified: typecheck clean, `heroCarousel.test.tsx` 3/3 (new test: dark pulls the next section up by 220 px, light does not), checked in the web preview with real TMDB artwork. Not yet checked on a device.

## 2026-12-01 — Theater watches and copy to list

- New built-in **Theater watches** log (model `TheaterVisit`, migration `0020_theater_visit`): one row per cinema trip, so repeat visits count. Date (`watched_on`) and format are both optional and can be added later. Format = one screen (`imax`, `pxl`, `4dx`, `dolby`, `screenx`) plus an independent `is_3d`, so IMAX 3D / PXL 3D / 4DX 3D / plain 3D all work. An undated visit belongs to the year it was logged. Logging a visit marks the movie watched (same locked-profile F() runtime update and watchlist entry as `MovieWatchStateToggleView`; never double-counts); removing a visit never un-watches. Unreleased movies are rejected, same rule as marking watched.
- API (`core/theater_views.py`, routed in `lists_urls.py`): `GET /theater/?year=2026|all` → `{year, available_years, visits, stats}` (languages, genres, screens, 12-month rhythm, favourite weekday, release-day visits, repeats, undated count); `GET /theater/?movie=<tmdb_id>`; `POST /theater/`; `PATCH/DELETE /theater/<id>/`. Not paginated (own cinema trips, tens per year; stats need every row): one indexed query with `select_related` + `only()`, stats in one Python pass. `POST /lists/items/copy/` copies up to 500 items into many lists in one request (existing items skipped) and, with `to_theater`, logs one undated visit per movie not logged yet.
- Client: `lib/theater.ts` (screen list, labels, Intl-free date labels, FlashList row builder), `components/TheaterVisitForm.tsx` (Today / Yesterday / Pick a date with an inline month calendar / Add later; screen chips + 3D toggle; no new package), `TheaterVisitSheet.tsx` (edit date/format later, open movie, remove), `CopyToListSheet.tsx`, `BigScreenYearCard.tsx`. New route `app/lists/theater.tsx` (year pills, stats, month-grouped poster diary with typed FlashList rows, tap a poster to edit). Entry points: pinned card at the top of My Lists (All/Movies), Add to list sheet on a movie (Log / Again), "Your big screen year" card in Year in Review. `listsStore` holds theater state; only the current year's snapshot is persisted, so the pinned card paints instantly.
- List detail: select mode (long-press a poster, or the new Copy button in the header) with All/None, then "Copy N to…" into other lists, a new list, or Theater watches. This is how an existing "Movies 2026" list moves into Theater watches.
- Preview pass (Expo web + local API, demo account): every new screen and flow checked end to end. Fixed from it: the calendar showed today's ring on a hidden next-month cell, and always drew 6 week rows (empty rows now dropped); the copy toast now says how many movies were already in Theater watches. Screenshots: `docs/screenshots/2026-12-01-theater-watches/`. Web preview notes: `expo-secure-store` has no web support and zustand's ESM build needs `unstable_transformImportMeta`, so the app does not run on web as-is (pre-existing, unchanged). `.claude/launch.json` now pins `EXPO_PUBLIC_API_URL` to the local API and adds a `glix-api` server on port 8001.
- Verified: backend 287/287 (new `core/tests/test_theater_views.py`, 10 tests), client typecheck clean, new `__tests__/theater.test.ts`. Design spec: `docs/superpowers/specs/2026-12-01-theater-watches-design.md` (note `.gitignore` ignores `*.md`; `git add -f` to commit it). Needs `migrate` on deploy. Not yet checked on a device.

## 2026-11-17 — Halo memory cut and list row memoisation

- `HaloGlow` blooms are now drawn at 1/4 resolution and scaled back up (`RES` constant), so their SVG bitmaps are about 16x smaller. On a soft glow this isn't visible; set `RES = 2` if banding ever shows. Removed `renderToHardwareTextureAndroid` / `shouldRasterizeIOS`: transform and opacity are already compositor properties, so those flags only kept a second copy of each bitmap in memory.
- `HistoryRow`, `ActivityRow` and `UserRow` (FlashList cells on Shows history, Community feed and user search) are now `React.memo`, so a parent re-render skips rows whose props haven't changed. Their props are primitives or stable callbacks.
- Audit notes (no change needed): the hot lists already use FlashList with scoped Zustand selectors, list images use expo-image with `memory-disk` cache and recycling keys, and the backend caps detail-page cast/crew (top 25/25 for shows; 25 cast + 15 key crew for movies). The remaining `FlatList`s (achievements, lists index, MVP sheet) and `ScrollView` maps hold small, bounded data. Skipped: stripping `console.log` in release and Android R8/resource shrinking, because both need a new build dependency (stack lock); there are only 7 logs, all on rare paths.

## 2026-11-17 — Living light header halo

- `components/HaloGlow.tsx` is no longer static. The lime centre slowly breathes (it swells about 8% from the top edge and dims a little over 7 s), while the green and gold side tints drift in opposite directions over 11 s and 13 s. Because the three loops are out of phase, the pattern never visibly repeats. The `subtle` variant moves at 60% of the `hero` range.
- Performance: each bloom is a static SVG inside an `Animated.View`. Only transform and opacity are animated, on the UI thread through Reanimated (already installed), and each layer is cached as a GPU texture (`renderToHardwareTextureAndroid` / `shouldRasterizeIOS`), so no SVG is redrawn per frame. The loops pause while the screen is unfocused or the app is in the background (`lib/useScreenActive`), and they don't run at all when the OS reduce-motion setting is on. No new package.
- The glow layer extends 40 px past the top, left and right edges, so drifting never exposes a hard edge, and every bloom still fades to zero before list content at the far end of its drift. Same props; all 18 call sites are unchanged. This was picked from a mockup of 3 options (Living light, Aurora sweep, Heartbeat pulse). Still to check on a device.

## 2026-11-06 — Fast watch tick on show rows

- Show list rows (`components/ShowRow.tsx`) showed no tick when an episode was marked. The episode is saved at tap time and the row moves straight to the next episode, and the recycling reset cleared the circle before anything could show. Rows now play a ~0.33 s tick flash: the fill floods in over 80 ms, the tick snaps in with a small overshoot, holds for 120 ms, then clears over 130 ms. A `flashUntil` ref stops the reset from cutting it short. If the row stays on the now-watched episode (a filtered view), it settles filled.
- The flash never blocks the next tap, so a run of episodes can be marked back to back. For comparison, the movie row confirms in ~0.4 s and collapses by ~0.76 s. Reduced motion skips the flash. Un-watching is unchanged.
- Added a `cardInteractions` test: three taps in a row each save immediately while the row advances mid-flash.

## 2026-11-06 — First Light launch animation

- Rebuilt `components/AnimatedSplash.tsx` (used by `app/loading.tsx`, same props). It now opens on the app icon, the same artwork as the native splash (`assets/splash-icon.png`), so there's no cut from the native splash to a different mark. A lime halo (same three-tone light as HaloGlow) blooms behind it. A glass shine sweeps across the icon, clipped to its rounded square. The GLIX letters rise in and catch the light left to right.
- While loading, the halo breathes and the shine repeats every ~3.5 s, so Render cold starts (20–50 s) still feel alive. On exit the icon and wordmark recede and the halo rises off the top edge into the hub tabs' HaloGlow. Reduced motion gets a static composition with short fades. The 1.4 s minimum display time is unchanged.
- JS-only (Reanimated, react-native-svg, expo-linear-gradient, expo-image are all already in the binary), so it ships with `eas update` and needs no new build, as long as `version` in `app.json` (the `runtimeVersion` policy) is unchanged. Lottie/Rive were skipped because each adds a native module and would force an EAS build. Changing the native splash image itself still needs a build.
- Follow-up: the animation shows only the orbit logo, without the app icon's black rounded-square tile. `assets/glix-logo.png` (512px, transparent) is cut from `splash-icon.png`: black turns transparent by brightness, a feathered circle mask removes the tile edge, and colors are un-premultiplied so the glow stays lime. The glint is now a white-tinted copy of the logo (expo-image `tintColor`) seen through three nested moving clip windows, so light lands only on the rings. The native splash still shows the full tile icon until a new EAS build changes `splash.image`.
- Follow-up: the halo used to show through the transparent glass logo, so the rings read poorly. A soft black core (radial SVG, solid to 80% of the radius) now sits behind the logo and keeps its interior black like the app icon. The round 460 px halo stays centred on the logo, so the light reads as an even aura around the rings. A brief under-glow-only version was tried and dropped because the light only showed under the logo.
- Added `__tests__/animatedSplash.test.tsx` (wordmark and status line render; exit fires only after `ready`). Not yet checked on a device: the icon's on-screen size versus the Android 12+ system splash is unverified.

## 2026-11-06 — Premium header halo

- Added `components/HaloGlow.tsx`: a static header glow in the brand lime that sits behind the header. The light source is just above the screen edge, so header text never lands on the brightest part. It layers three soft SVG radial blooms (lime centre, a faint green lean left, a warm gold lean right; the two side tints are used only inside this glow). A dark band behind the status bar keeps system icons legible (dark theme only). The light theme uses a softer wash. No animation and no new package (`react-native-svg` + `expo-linear-gradient`, both already installed).
- Two strengths keep the hierarchy clear. `hero` is on the large-title tab roots: Shows, Movies, Profile. `subtle` is on pushed back-arrow screens: Lists (index and detail), Settings, Statistics, Analytics, Achievements (including its error state), Year in Review, Community, User profile, and Profile Shows/Movies/Anime/Reviews.
- Left without the glow on purpose: Discover and the show/movie/episode detail screens, where poster or backdrop art fills the top, and the focused flows (login, register, forgot password, onboarding, loading, search).
- Verified: `tsc --noEmit` is clean (needs `node --stack-size=16000`; the default stack overflows on this project). Jest: 128/129 passed on the full run; `seriesWatchCalculator` timed out under load and passes on its own. Not yet checked on a device.

## 2026-10-10 — Watch Next, widgets, release filters and yearly recap

- Removed watched-finale fallbacks; successful catch-up of uncached predecessors reconciles authoritative watchlist/history. Android widget snapshots now support the native CommonJS module, use a small independent durable cache, paint before network work and survive unresolved hydration. Root lifecycle auth guards update after login/logout.
- Compact top tabs retain 48dp targets, access filters use one picker, and the calculator has provider spacing. New releases combines with platform/genre/country/access. Release rails merge two TMDB pages with exact cached TVmaze evidence, query-specific backups and an optional region-limited Watchmode supplement.
- Analytics separates series/movie time, includes movie repeat time, refreshes movie activity, adds backlog/pace insights, and guards partial season coverage. Year in Review now includes both media types, repeats, timezone-correct yearly streaks, monthly chapters, ratings, a full virtualized yearly library and a branded share card.
- Fixed cold-token rotation/logout races and deferred OTA timer cleanup. Removed an orphaned chart, an unused tab type and unused Python imports; strengthened the ineffective TMDB proxy test. No migration, package update or separate deployment. Research, root causes, source limits and verification are in [REFINEMENTS_2026-10-10.md](REFINEMENTS_2026-10-10.md). Native launcher/hardware checks remain necessary.


## 2026-10-03 — Watch flow, discovery, and profile refinements

- Watched cached episodes now suppress stale TMDB upcoming summaries. Computed watchlist statuses match their buckets; duplicate taps, stale fetches, and failed concurrent updates are reconciled. History totals update even when the affected episode is outside the loaded page. Queued release notifications exclude users who already watched every announced episode.
- Watch Next advances in the same show row and retains queue order. Navigation uses a 200 ms UI-thread indicator. Countdown and hero timers pause offscreen/background; hero autoplay has a pause control and respects reduced motion, rotation, and larger text.
- Discover supports combined media type, genre, platform, country, language, sort, and streaming/rental/purchase access. Filters apply together, provider pickers are searchable, and detail pages show the same region with explicit access labels. Movie rails use recent regional digital release dates; TV rails describe recent episodes, not dates when a title joined an OTT catalogue.
- Added a series watch calculator with known/estimated runtimes, remaining/whole-series modes, daily time budgets, weekdays, and completion-date estimates. Future release dates can extend the estimate.
- Added Classics cast portraits from highly rated films and series, 24 new illustrated avatars, searchable character/title labels, selection previews, and explicit confirmation. TMDB portraits remain credited actors' headshots. Shared controls gained larger touch targets; notification writes restore the prior setting on failure.
- Removed compiler-proven unused declarations and enabled TypeScript unused-local/parameter checks. Existing user/episode and user/watch-time indexes cover the changed queries; no schema migration, app dependency, or production deployment was added.
- Verification: client strict typecheck, Jest 88/88 (14 suites), and Expo production web export pass. Backend full suite passed 259/259 before the final recommendation/release-label changes; the final changed-path run passed 52/52, and the current suite collects 261 tests. Django checks pass with no pending migrations. Browser automation could not initialize (missing runtime assets). Native smoothness, visual appearance, and haptics still require device verification; peak performance has not been benchmarked on hardware.


**Last verified:** 2026-10-03

Glix is a premium TV and movie tracking app built as a Django/DRF backend and an Expo React Native mobile client. This file describes what currently exists. For visual rules and the complete screen-by-screen product guide, see [DESIGN.md](DESIGN.md). Historical implementation details remain in [PROJECT_STATUS.md](PROJECT_STATUS.md) and [AUDIT.md](AUDIT.md).

## Current Stack

| Area | Current implementation |
|---|---|
| Mobile | Expo SDK 54, React 19, React Native 0.81, TypeScript |
| Navigation | Expo Router 6, file-based routes under `client-mobile/app/` |
| State | Six Zustand stores, split by domain |
| UI | React Native, FlashList 2, Reanimated, expo-image, glass/theme primitives |
| Backend | Django 6, Django REST Framework, SimpleJWT |
| Data | PostgreSQL, Redis, Celery/Celery Beat |
| External media | TMDB v3 through `TMDBService`; TVmaze for air-time enrichment |
| Auth storage | JWT tokens in Expo SecureStore; app state in AsyncStorage where appropriate |
| Admin | django-unfold |
| Hosting shape | Dockerized backend; Render deployment supports gunicorn, Celery worker, and Celery Beat in the current single-service setup |

## Repository Map

```text
watchtracker/
├── CONTEXT.md                 current architecture and product reference
├── DESIGN.md                  visual system, UX, screens, and feature guide
├── ROADMAP.md                 phase checklist and remaining work
├── PROJECT_STATUS.md          detailed implementation history and verification
├── AUDIT.md                   audit findings, fixes, and verification records
├── DEPLOYMENT_READY.md        deployment checklist and production blockers
├── backend/
│   ├── config/                Django settings, URL root, WSGI/ASGI, Celery
│   └── core/                  models, serializers, views, services, tasks, tests
├── client-mobile/
│   ├── app/                   Expo Router screens and layouts
│   ├── components/            shared visual and domain components
│   ├── lib/                   API, theme, dates, persistence, notifications, widgets
│   ├── store/                 six Zustand stores
│   ├── widgets/               Android and iOS home-screen widgets
│   └── __tests__/              client unit and store tests
└── WATCHTRACKER_AI_PLAYBOOK/  agent operating rules
```

## Mobile Screens

There are 32 `.tsx` route files under `client-mobile/app/`, including two layout files. There are 30 route files excluding layouts and 29 active user-facing route surfaces because `(tabs)/upcoming.tsx` is a retired redirect stub kept for compatibility.

### Layouts

- `app/_layout.tsx`: root providers, auth boot, splash, error boundary, notifications, modals, and Stack registration.
- `app/(tabs)/_layout.tsx`: bottom tab navigation and liquid tab bar.

### Entry and account

- `login.tsx`: email/password, Google, Apple, forgot-password entry.
- `register.tsx`: account creation and social sign-up.
- `forgot-password.tsx`: email OTP request, verify, and password reset.
- `loading.tsx`: authenticated bootstrap, backend warm-up, prefetch, animated splash hand-off.
- `onboarding.tsx`: first-use quick-add flow.
- `tour.tsx`: new-user tour and button guide on practice screens (`?mode=steps`, `?mode=guide`).

### Main tabs

- `(tabs)/index.tsx`: Shows Hub with Watch List, Upcoming, Watch History, list/grid/calendar layouts, catch-up, anime split, and completion feedback.
- `(tabs)/movies.tsx`: Movies Hub with two main tabs, Watch next and Watched (most recent first), and list/grid layouts.
- `(tabs)/discover.tsx`: Discover Hub with hero carousel, Series/Movies feeds, filters, search, pagination, and For You.
- `(tabs)/profile.tsx`: Profile Hub with profile, watch-time, social, media, reviews, lists, and settings links.
- `(tabs)/upcoming.tsx`: retired redirect route; not an independent active screen.

### Media routes

- `show/[id].tsx`: show detail, watchlist, favorite, trailer, provider, review, comment, list, and rewatch actions.
- `show/[id]/season/[season].tsx`: season episodes, progress, bulk actions, catch-up, and rewatch mode.
- `show/[id]/comments.tsx`: show comments, replies, likes, and reports.
- `episode/[id].tsx`: episode detail, credits, interaction, and watch action.
- `movie/[id].tsx`: movie detail, watch state, trailer, provider, review, list, and rewatch actions.

### Profile, social, and analytics routes

- `profile/shows.tsx`, `profile/movies.tsx`, `profile/anime.tsx`: personal media surfaces with filters and layout controls.
- `profile/reviews.tsx`: personal reviews.
- `community.tsx`: Discussions, review activity, and People.
- `user/[username].tsx`: public profile.
- `user/[username]/connections.tsx`: followers/following.
- `analytics.tsx`: TV/Movie analytics dashboard.
- `statistics.tsx`: redirects to `analytics.tsx`, which holds both since 2026-12-28.
- `achievements.tsx`: badge progress.
- `year-review.tsx`: yearly recap and share image.
- `settings.tsx`: theme, default layout, profile editing, notifications, data, logout.

### Lists

- `lists/index.tsx`: user-created list hub with the pinned Theater watches card.
- `lists/[id].tsx`: list detail, item management, and select mode to copy items to other lists or Theater watches.
- `lists/theater.tsx`: Theater watches log with yearly stats and a month-grouped poster diary.

The full navigation and feature explanation is in [DESIGN.md](DESIGN.md#navigation-map).

## Client Architecture

### Zustand stores

The client no longer has one global store. It has six domain stores:

| Store | Responsibility |
|---|---|
| `store/watchStore.ts` | Show/movie watchlists, episodes, history, profile, analytics fetches, catch-up, completion, import state |
| `store/discoverStore.ts` | Discover feeds, genres, filters, search results, pagination, For You |
| `store/listsStore.ts` | Custom list CRUD, detail, membership, copy, Theater watches |
| `store/socialStore.ts` | Community, follows, profiles, connections, activity |
| `store/preferencesStore.ts` | Default layout and per-screen overrides |
| `store/themeStore.ts` | System/Light/Dark preference |

### Shared client modules

- `lib/api.ts`: shared Axios instance, JWT attachment, refresh/retry behavior, transient failure handling.
- `lib/theme.ts`: adaptive color tokens and theme resolution.
- `lib/dateFormat.ts`: aired dates, air instants, time zones, release labels, local air-time formatting.
- `lib/upcoming.ts`: Upcoming selection, overdue recency bounds, grouping, and next-episode logic.
- `lib/persistStorage.ts`: debounced, hydration-aware AsyncStorage adapter.
- `lib/warmup.ts`: backend health probe and cold-start messaging.
- `lib/notifications.ts`: Expo push registration and foreground behavior.
- `lib/widgetPayload.ts`: shared widget payload construction.
- `lib/migration.ts`: TV Time import/export helpers and progress polling.
- `lib/anime.ts`: Anime and Animation classification helpers.
- `lib/useCatchupCascade.ts`: catch-up check and modal orchestration.
- `lib/motion.ts`: shared motion constants and reduced-motion handling.

### Shared UI

The component library includes poster/row cards, FlashList rails, glass surfaces, blur layers, tabs/segments, filter sheets, list sheets, rating/review cards, charts, progress rings, error states, snackbars, avatar tools, animations, completion/badge feedback, and widget renderers. Reuse existing components before creating a new variant.

## Backend Architecture

### URL modules

`backend/core/urls.py` owns health, auth, tracking, profile, movie, import, discovery, search, and TMDB proxy routes. It includes these feature modules:

- `comment_urls.py`: comments, replies, likes, reports, moderation.
- `review_urls.py`: show/movie reviews.
- `analytics_urls.py`: dashboard, statistics, genres, MVP characters, providers, completion, movies, heatmap, streak, year review, monthly summary, achievements.
- `lists_urls.py`: custom lists, membership, copy, and Theater watches (`theater_views.py`).
- `recommendations_urls.py`: personalized For You.
- `social_urls.py`: people, follows, profiles, connections, activity.
- `rewatch_urls.py`: show rounds, episode rewatch state, movie rewatch events.

All API routes are mounted under `/api/v1/` by `backend/config/urls.py`.

### Database models

`backend/core/models.py` currently defines 25 models:

**Identity:** `UserProfile`, `SocialAccount`.

**Cached media:** `CachedShow`, `CachedEpisode`, `MovieCache`.

**First-watch tracking:** `Watchlist`, `WatchState`, `MovieWatchlist`, `MovieWatchState`.

**Community/social:** `Follow`, `Comment`, `CommentLike`, `CommentReport`, `EpisodeInteraction`.

**Profile and notifications:** `WatchStreak`, `NotificationPreference`.

**Rewatch:** `ShowRewatch`, `RewatchEpisodeState`, `MovieRewatch`.

**Lists/reviews/import:** `CustomList`, `CustomListItem`, `TheaterVisit`, `ShowReview`, `MovieReview`, `ImportJob`.

### Service and task boundaries

- `core/services.py` is the only TMDB client. It owns caching, retries, timeouts, external-id lookup, detail data, credits, providers, videos, and recommendations.
- `core/airtime.py` enriches shows and episodes with TVmaze schedule/airstamp data.
- `core/views.py` owns core watchlist, watch state, discovery, movie, health, and import status flows.
- `core/search_views.py` owns search and media detail proxy flows.
- `core/tasks.py` owns Celery imports, cache refresh, air-time sync, stalled-import recovery, badges, streaks, and notifications.
- `core/signals.py` creates profiles and invalidates caches or recalculates dependent state after writes.
- `core/push_notifications.py` sends Expo push messages and removes dead tokens.
- `core/admin.py` exposes the admin tools and profile/watch-time recovery actions.

## Feature Summary

- JWT auth, email/password, Google, Apple, OTP password reset.
- Shows, episodes, movies, watchlists, favorites, archive state, undo, catch-up, bulk marking, history, calendar grouping.
- Unreleased-content gates enforced server-side.
- Anime/My Anime split and Animation filter.
- Exact or best-available local release time from TVmaze and fallback sources.
- Discover feed, search, genre/language filters, infinite pagination, For You, detail recommendations, providers, trailers.
- Private half-star reviews and notes, watched-to-review gate, comments, replies, likes, reports.
- Follow graph, private profiles, public profiles, connections, people search, review activity feed.
- User-created cross-media lists, copy between lists, and a built-in Theater watches log with yearly stats.
- Show rewatch rounds and movie rewatch events.
- TV and movie analytics, full-history heatmap, streaks, achievements, Year in Review, share image.
- TV Time import with Celery chunking, resume, progress, idempotency, and stalled-job recovery.
- Upcoming groups same-day episodes of one show (season drops) into one expandable card with Mark all watched.
- Android/iOS Upcoming widgets with offline snapshots and logout privacy state.
- Push notifications for new episodes and weekly digest.
- Discover hero "ambient wash" in both themes: artwork colour continues below the photo (to black in dark, through a pastel tint to paper in light) and For You sits inside it.
- Premium motion: spring selection indicators (`SNAP_SPRING`), rolling Upcoming countdowns, first-load list ease-in, season-complete ring pulse, show-page parallax + sticky title bar, refresh-reactive halo, tab-bar edge fade, shimmer skeletons, Year in Review count-up.
- Adaptive light/dark theme, glass UI, animated splash, reduced-motion support, error boundary, accessibility labels on audited controls.

## Data Flow

1. Expo Router loads a screen.
2. The screen reads one or more domain stores and the resolved theme.
3. Requests go through `lib/api.ts`; no screen creates a separate Axios client.
4. The API attaches JWT credentials and refreshes only when the server reports an expired token.
5. Store actions use optimistic updates where useful, preserve rollback snapshots, and reconcile server responses.
6. Django scopes user data to the authenticated user and serializes the client contract.
7. TMDB data is fetched only through `TMDBService`, cached locally, and persisted in PostgreSQL.
8. Celery handles slow or scheduled work so imports, air-time enrichment, notifications, and cache refresh do not block normal requests.
9. Cache invalidation uses signals for normal writes and explicit invalidation for bulk operations that bypass save signals.

## Current Verification and Blockers

As of 2026-10-03, client Jest passes 88/88 across 14 suites, strict `npm run typecheck` passes with unused-local/parameter checks enabled, and the Expo production web export succeeds. The backend full suite passed 259/259 before the final recommendation/release-label changes, followed by 52/52 passing changed-path tests; the current suite collects 261 tests. Django system checks pass and no model migrations are pending. Use `npm run typecheck` in `client-mobile/`; bare `npx tsc --noEmit` can hit the known Windows V8 stack-size crash.

Device/deployment checks still require real environments: native widget appearance, real push delivery, production OAuth configuration, complete light/dark visual review, and Render cold-start timing after deployment.

Before a production EAS build, replace the `EXPO_PUBLIC_API_URL` placeholder in `client-mobile/eas.json` with the real deployed API URL. Do not ship the localhost fallback.

As of 2026-11-18: season-drop refresh fix (worker-boot `sync_active_shows` + 1 h release-window season TTL) and grouped Upcoming card; backend 277/277, client typecheck clean. Needs a Render deploy and a device check. Halo motion v2 (larger breathe, sway and drift ranges) same day. Discover hero now bleeds the artwork's colours below it (dark) or ends as a rounded card with a cast colour glow (light). Root `CLAUDE.md` makes the `karpathy-guidelines` skill the primary working style.

## Documentation Rules

When code changes, update this file, `ROADMAP.md`, `PROJECT_STATUS.md`, and `AUDIT.md` with a concise current-state entry. Historical phase entries should remain intact, but current facts belong near the top of the relevant document. When docs conflict with source, source wins and the docs should be corrected.
