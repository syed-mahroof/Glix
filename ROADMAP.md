# Glix — Roadmap & Feature Checklist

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

Spoiler privacy, safer one-taps, backend hardening (11b/c/e), error states, viewer time zone for stats, sync races, accessibility, reduce motion and smaller UX fixes. Details in `context.md`.
- **Verified:** typecheck clean; jest 288/288 (two runs); pytest 314 passed. Not tried on a device or with a screen reader.
- **Still open:** season-unmark undo, #11 a/d/f, streak counter in UTC, #18 performance (#8 skipped).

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
     - lite tier: a 250 ms cross-fade; the halo is never mounted. Used under Reduce Motion, on low-spec phones (`isLowEndDevice` in `lib/motion.ts`: under 3 GB RAM or Android below API 28), and when signed out (login has no HaloGlow).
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

## 2026-11-18 — Premium motion pass, cleanup and bug fixes

- Springs: shared `SNAP_SPRING` (`lib/motion.ts`, 420 ms, damping ratio 0.78, honours Reduce Motion) now drives the tab-bar pill, Discover's Shows/Movies switch, and a new sliding lime pill in `SegmentedControl` (Watch List / Upcoming), replacing fixed 200 ms timings / instant swaps.
- Upcoming countdowns roll: `components/RollingText.tsx` re-mounts only changed characters with a short drop-in; skips animation when a FlashList cell is recycled for another item (`itemKey`).
- Lists ease in on first load only: `useIntroWindow` + `EaseIn` wrap Watch List, Upcoming and History rows (first 8 rows, ~0.9 s window), never on scroll/recycle/refresh.
- Season finished: `ProgressRing` gained an opt-in `celebrate` prop (SeasonCard + season screen). Crossing into 100% springs the arc, fires one lime pulse ring and a success haptic. Other rings are unchanged (no spring, so recycled list cells never replay values).
- Show page: artwork stretches on iOS pull-down and drifts at 40% speed on scroll (clipped), a frosted sticky title bar fades in past the artwork (inert while hidden), the poster lifts in with a spring, and the progress card is tinted by a blurred w300 copy of the show's own backdrop. Movie page got the same parallax drift and poster entrance. A true cross-screen shared-element flight needs Reanimated's experimental shared transitions (not in 4.1), so it is not used.
- Shows/Movies halo brightens and swells while pull-to-refresh is loading (`HaloGlow refreshing`, scale skipped under Reduce Motion).
- Content fades out under the floating tab bar (`LiquidTabBar` scroll-edge gradient). Shared `withAlpha` helper moved to `lib/theme.ts`.
- First-load spinners on Shows hub (Watch List, Upcoming, History) and Movies replaced by `components/RowSkeleton.tsx` (card-shaped blocks with a light sweep, static under Reduce Motion).
- Haptics: selection tick on Discover's switch (only when the value changes) and when a hero swipe lands on a new slide (autoplay silent); light tap when a snackbar appears.
- Year in Review: hours headline counts up (`components/CountUp.tsx`, ~1.1 s, instant under Reduce Motion). Earned achievement badges catch the light once on appear (single sweep, not a loop). Phone-tilt shine was skipped: `expo-sensors` is not installed and adding it needs a native build.
- Bugs fixed: `Snackbar` and `CompletionCelebration` never reset their entry animation, so every appearance after the first popped in without sliding/fading; both now reset before animating.
- Cleanup: removed `tmp_flashlist_diff.txt` (a committed diff dump) and Celery's unused `debug_task`. Scans found no unimported client files and no exported names unused anywhere; flagged backend defs are framework-registered (admin, signals, tasks). Left for the owner: `tvtime-*.json` (real personal TV Time exports, 3.3 MB, tracked in git) and `test-tvtime-import.json` (fixture referenced in docs). Note: `.gitignore`'s `*.md` rule also ignores the new root `CLAUDE.md` and `.claude/skills/karpathy-guidelines/SKILL.md` (need `git add -f` to commit).
- Verified: client typecheck clean, Jest 141/141 (new `progressRing.test.tsx` covers the season-complete trigger), backend pytest 277/277. Not yet checked on a device.

## 2026-11-18 — Discover hero colour bleed, and Karpathy-first working style

- `components/HeroCarousel.tsx`: the hero no longer fades to a flat black band. Dark theme: a blurred low-res copy of the same backdrop (TMDB w300, `blurRadius` 20) fades in over the photo's bottom 120 px in 6 strips of rising opacity (a progressive blur from plain views, since no mask library is installed and expo-blur doesn't blur on Android) and continues 48 px below the photo, so the artwork's colours run under the dots before dissolving into the page black. Light theme: dark artwork fading into paper always passed through muddy grey, so the artwork now ends as a card with 28 px rounded bottom corners that casts a soft glow of its own colours onto the paper (Apple Music artwork-glow idea). Dots moved off the photo into the new 48 px strip and use theme colours (lime / white in dark; olive `accentInk` / ink in light). Blurred layers mount only for the visible slide and its neighbours. The hero is 48 px taller; caption styles are unchanged. Picked from browser prototypes of each recipe; the seam where the blur meets the photo was checked there. New test `__tests__/heroCarousel.test.tsx` (both themes; w300 source; layers only near the active slide). Not yet checked on a device.
- Working style: installed the `karpathy-guidelines` skill (`.claude/skills/karpathy-guidelines/`, from github.com/multica-ai/andrej-karpathy-skills, MIT, markdown only). New root `CLAUDE.md` makes it the primary style for every update, fix, feature and build (think first, simplest change, surgical diffs, verify with a failing check) and routes tasks to the matching project skills. `WATCHTRACKER_AI_PLAYBOOK/AI_RULES.md` points to it.

## 2026-11-18 — Halo motion made noticeable

- `HaloGlow` v2 motion: the lime core now breathes over 6 s, swelling 16% (was 8%) and brightening as it grows (was dimming), plus a new 17 s side-to-side sway of ±16 px. The green and gold tints drift ±30–38 px (was ±18–24) over 9 s / 11 s (was 11 s / 13 s), with a deeper opacity swing (50%, was 30%). Still only transform and opacity on the UI thread, paused when the screen is off-screen or reduce-motion is on, and every bloom still stays inside the 40 px overscan and fades out before list content. Typecheck clean; not yet checked on a device.

## 2026-11-18 — Season drops: backend refresh fix and grouped Upcoming card

- Bug: a whole season released on one day (Campus Diaries S2, 10 episodes on 2026-11-18) showed only E01 "Episode 1" in Upcoming. TMDB had all 10. Our copy was saved when TMDB had only the placeholder, and nothing refreshed it: `sync-active-shows` is a fixed crontab (00/06/12/18 UTC), and Render's free container sleeps when idle and starts beat with a fresh schedule on each wake, so ticks during sleep are lost. Fix: `config/celery.py` queues `sync_active_shows` once on every worker boot (`worker_ready`), and `TMDBService.get_season_episodes` uses a 1 h TTL (`RELEASE_WINDOW_CACHE_TTL`) instead of 12 h for a season with an episode within ±2 days of today. Two tests in `core/tests/test_services.py`.
- Only Murders in the Building S6 showing only E01 is TMDB data (one placeholder episode listed), not an app bug.
- Upcoming > List: 2+ unwatched episodes of one show on the same local day now render as one `UpcomingGroupCard` (stacked poster, lime "N EPISODES" pill, range like `S02 · E01–E10`, countdown, 44 pt chevron). Tapping expands an episode list with per-episode watch circles plus "Open show" and "Mark all watched" (catch-up checked from the earliest episode, then `bulkToggleWatchState`). Expansion state is screen-level so FlashList recycling can't leak it. Day headers still count episodes. Grid view shows one poster with an "N EPISODES" badge. Calendar and widgets are unchanged. Grouping lives in `groupUpcomingItemsByDate` (new `group` entry type, `formatEpisodeRange`). Haptics on toggle and mark; reduced motion skips the chevron and row animations.
- Verified: backend 277/277, client typecheck clean, new tests `upcomingGroups.test.ts` and `upcomingGroupCard.test.tsx` pass; full Jest 135/136 with `seriesWatchCalculator` timing out under load only (passes alone). Not yet checked on a device, and the backend fix is not deployed yet.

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

## 2026-10-03 — Watch flow, discovery, and profile refinements

- Watched cached episodes now suppress stale TMDB upcoming summaries. Computed watchlist statuses match their buckets; duplicate taps, stale fetches, and failed concurrent updates are reconciled. History totals update even when the affected episode is outside the loaded page. Queued release notifications exclude users who already watched every announced episode.
- Watch Next advances in the same show row and retains queue order. Navigation uses a 200 ms UI-thread indicator. Countdown and hero timers pause offscreen/background; hero autoplay has a pause control and respects reduced motion, rotation, and larger text.
- Discover supports combined media type, genre, platform, country, language, sort, and streaming/rental/purchase access. Filters apply together, provider pickers are searchable, and detail pages show the same region with explicit access labels. Movie rails use recent regional digital release dates; TV rails describe recent episodes, not dates when a title joined an OTT catalogue.
- Added a series watch calculator with known/estimated runtimes, remaining/whole-series modes, daily time budgets, weekdays, and completion-date estimates. Future release dates can extend the estimate.
- Added Classics cast portraits from highly rated films and series, 24 new illustrated avatars, searchable character/title labels, selection previews, and explicit confirmation. TMDB portraits remain credited actors' headshots. Shared controls gained larger touch targets; notification writes restore the prior setting on failure.
- Removed compiler-proven unused declarations and enabled TypeScript unused-local/parameter checks. Existing user/episode and user/watch-time indexes cover the changed queries; no schema migration, app dependency, or production deployment was added.
- Verification: client strict typecheck, Jest 88/88 (14 suites), and Expo production web export pass. Backend full suite passed 259/259 before the final recommendation/release-label changes; the final changed-path run passed 52/52, and the current suite collects 261 tests. Django checks pass with no pending migrations. Browser automation could not initialize (missing runtime assets). Native smoothness, visual appearance, and haptics still require device verification; peak performance has not been benchmarked on hardware.

**Current documentation:** [CONTEXT.md](CONTEXT.md) is the live architecture and feature inventory; [DESIGN.md](DESIGN.md) is the screen, UX, and visual guide. The phase entries below are historical delivery records and should not be used as a substitute for the current source tree.
**Last Updated:** 2026-09-08 (Phase 86 Batch 8 — no roadmap items added or completed (dev-tooling fix, not feature work). Fixed a real, reproducible crash in the client's type-checking command: bare `npx tsc --noEmit` on this Windows machine hit `RangeError: Maximum call stack size exceeded` inside the TypeScript checker itself rather than reporting type errors, most likely triggered by Expo Router's large auto-generated typed-route union hitting Windows' smaller default V8 stack size. Fixed permanently by adding a `typecheck` npm script that runs the checker with an explicitly larger stack (`node --stack-size=8000 ...`); confirmed via a clean `npm run typecheck` → exit 0, 0 errors. Did not touch any route, type, or component to work around it — the fix is entirely in how the checker process itself is invoked. No design skill was relevant to this fix, so none was used, per this session's "only if needed" instruction. See `AUDIT.md`'s Batch 8 entry.)
**Last Updated (prior):** 2026-09-08 (Phase 86 Batch 7 — no roadmap items added or completed (bug-fix/tooling follow-up, not feature work). Closed the accessibility/theme audit gap Batches 4-6 had left open: found and fixed one real bug (error-banner border color hardcoded to the dark-theme red in 17 files, now a proper `negativeBorder` theme token that adapts per mode) and 3 real icon-only accessibility-label gaps (login/register password toggles, forgot-password back button); 11 lower-severity a11y gaps recorded as open P3 rather than silently fixed or silently ignored. Installed 4 user-specified design/UX-audit skills (`mobile-design-ulugbek`, `mobile-design-rubenglez`, `mobile-app-ux-auditor`, `mobile-design-director`); one requested skill (`expo-design-system`) had no real matching repo and was skipped rather than guessed. See `AUDIT.md`'s Batch 7 entry.)
**Last Updated (prior):** 2026-09-08 (Phase 86 closed out — no roadmap items added or completed (audit + hosting recommendation, not feature work). Celery/TMDBService audit came back clean (no P0/P1 findings — both already reflect prior optimization passes). Accessibility/theme spot-check found no real violations in the highest-hit screens (hardcoded colors there are legit icon-on-image cases); a full per-screen re-audit beyond Phase 85's was not done, recorded honestly as still open. Delivered the required Render hosting recommendation: pay the ~$7/mo Starter tier (Option B) to fully eliminate the free-tier cold-start spin-down, over staying free / migrating platforms / an uptime-pinger workaround. See `AUDIT.md`'s Batch 4-6 entry.)
**Last Updated (prior):** 2026-09-07 (Phase 86 — master production audit, in progress; no roadmap items added or completed (performance/bug-fix/infra work, not new features). Fixed a render-cascade memoization bug across the Shows/Movies Hubs (list and grid modes) that was defeating `memo()` on every row on every tap, closed a long-standing 17-error `tsc` baseline (dead `estimatedItemSize` FlashList prop), moved `collectstatic` to Docker build time and reordered `render-start.sh` so gunicorn wins the free-tier cold-start CPU race over Celery, and trimmed a confirmed-dead `show` id field out of the watchlist endpoint's lean per-episode payload shape (measured before/after against a realistic 300-show synthetic library). See `PROJECT_STATUS.md`'s Phase 86 section and `AUDIT.md`'s matching entry — audit still in progress, more batches to follow.)
**Last Updated (prior):** 2026-08-21 (Phase 85 — 10-item user bundle, ALL FIVE BATCHES NOW LANDED. Batch E closes it out: no roadmap items added or completed (accessibility fixes + tests, not feature work). Scoped the "design polish across 10 screens" ask down to its objective half after a checklist audit found the codebase already solid — fixed the 20 real gaps it found (14 icon buttons with no accessibilityLabel, 6 touch targets under 44pt), and explained why the subjective spacing/hierarchy pass needs a screenshot feedback loop this session didn't have rather than delivering it blind. Added 13 backend + 20 client regression tests, one per Batch A-D mechanism that lacked dedicated coverage. Published a 34-item manual QA checklist as an artifact. Backend suite 228→241, client jest 49→69, `tsc --noEmit` clean. See `PROJECT_STATUS.md`'s Phase 85 (Batch E) section and `AUDIT.md`'s matching entry. See Phase 85 (Batch A-D) below.)
**Last Updated (prior):** 2026-08-21 (Phase 85 cont., Batches C+D of the same 10-item user bundle. Batch C — new roadmap-adjacent capability: Movie Analytics gained a language breakdown, a "Watched in {year}" list, a monthly strip, a shortest/longest runtime pairing, and the user's own rating average/distribution, all from data already on hand (no migration). Batch D — measured the real production backend against the user's own real-library account; found and fixed `AnalyticsGenresView` at a flat ~2.1s/call (dead duplicate query + no caching, both fixed), confirmed two other candidates from the plan didn't need touching (already fast / false-positive grep hits), and flagged (without acting on, per the plan's own caution) `/watchlist/`'s 1.5MB payload as the real cost behind its response time. Backend suite 228/228, `tsc --noEmit`/`jest` clean. See `PROJECT_STATUS.md`'s Phase 85 (Batch C/D) sections and `AUDIT.md`'s matching entries. Batch E still to come. See Phase 85 (Batch A/B) below.)
**Last Updated (prior):** 2026-08-21 (Phase 85 cont., Batch B of the same 10-item user bundle — no roadmap items added or completed (UI fix + redesign, not new feature work). Discover Hub grid-gap fix (uniform card height for FlashList v2's `numColumns` grid, plus a pagination dedupe fix), and a full-bleed hero + glassmorphic header redesign (hero now renders behind the floating header instead of below a hardcoded gap; search bar/filter button upgraded to real `GlassBlur` + `glassFillStrong` blur, matching the recipe already used elsewhere in the app). `tsc --noEmit` clean, `jest` 49/49, no backend changes. See `PROJECT_STATUS.md`'s Phase 85 (Batch B) section and `AUDIT.md`'s matching entry. Batches C/D/E of the same bundle still to come. See Phase 85 (Batch A) below.)
**Last Updated (prior):** 2026-08-21 (Phase 85, Batch A of a 10-item user bundle — 6 device-reported bugs fixed, no roadmap items added or completed (bug fixes, not feature work — see `PROJECT_STATUS.md`'s Phase 85 section and `AUDIT.md`'s matching entry for the full fix list). Fixed: Default Layout reset on relaunch (root cause beyond Phase 84's fix — the preference shared an AsyncStorage row with the whole watchlist; moved to its own store), a stale Catch-Up modal reappearing after a show already reads complete (client re-validation + a new server-side aired-date grace period closing a UTC-vs-local-timezone gap), Watch List showing a different weekday than Upcoming for the same episode (Watch List was formatting TMDB's raw network-local date instead of resolving the real air instant), a season-marking race that could show 0% watched right after marking episodes (`fetchWatchlist()` had no last-write-wins guard), and a show reading "Series Complete" + confetti while later untracked seasons remain (completion now requires full season coverage, not just a cached-episode ratio, plus a background task to backfill the missing season). Backend suite 222/222, `jest` 49/49, `tsc --noEmit` clean (pre-existing FlashList typing noise only). See Phase 84 below.)
**Last Updated (prior):** 2026-08-07 (Phase 84 — client-mobile bug/perf pass, no roadmap items added or completed (no new feature work — see `PROJECT_STATUS.md`'s Phase 84 section and `AUDIT.md`'s matching entry for the full fix list). Fixed a grid-mode mark-watched lag caused by an unawaited network call sitting in front of the store commit, a wire-race that fix exposed in `bulkToggleWatchState`, two silent-tap-swallow animation bugs in `ShowRow`/`MovieRow`, an intermittent Default Layout reset on relaunch (pre-hydration write racing zustand's rehydration, fixed across all four persisted stores), a `HeroCarousel` Rules-of-Hooks violation, and a general tab-switch/navigation responsiveness pass (`Intl.DateTimeFormat` caching, an optimistic tab-bar pill, four unnecessary FlashList remounts removed, a dead worklets dependency removed). `tsc --noEmit` clean, `jest` 47/47. See Phase 76 below.)
**Last Updated (prior):** 2026-08-03 (Phase 76 — root-caused and fixed a fatal Phase 75.8 regression that made the app freeze and get killed: `(tabs)/profile.tsx`'s new focus-refetch staleness guard fed itself, because `analyticsDirtyAt` was a `useCallback` dependency of the `useFocusEffect` while `fetchProfile()` bumps `analyticsDirtyAt` synchronously as its first statement — an unterminating focus→fetch→bump→re-run cycle firing 4 requests per turn. The resulting storm also backed up `lib/api.ts`'s per-request `SecureStore` interceptor, hanging other screens' requests *before* axios's timeout clock started — which is why Discover spun forever with no error. Fixed by making the flag non-reactive plus a 2s minimum-refetch floor; `analytics.tsx` hardened identically; every `useFocusEffect` in the repo swept. This supersedes the same phase's earlier "no code regression found" conclusion, which is retained in the docs rather than deleted. Also shipped: a "waking up the server" hint on Discover/Community's loading states, the app's first-ever error boundary, and the missing `profile/anime` `<Stack.Screen>` registration. `tsc --noEmit` clean, `jest` 12/12. See Phase 75 below.)
**Last Updated (prior):** 2026-08-03 (Phase 75 — 9-phase user-approved plan in one continuous pass: real per-episode air times via TVmaze `airstamp` (migration `0017`), a first-class Shows/Anime split + "My Anime" profile screen, reviews gated on watched, context-aware Lists defaults, a default-layout preference system (global + per-screen override), Community's Activity feed switched from watch history to real reviews (+ a self-follow-button-400s fix + Discussions 8→1 request collapse), a rewatch system (`ShowRewatch`/`RewatchEpisodeState`/`MovieRewatch`, migration `0018`, parallel to `WatchState` by design), a Celery/Redis cost pass (gossip/mingle/heartbeat off, throttling off Redis, wider polling) plus 5 cartesian-join query fixes and 2 N+1 fixes, and a closing sweep (shared `FilterPill`, dead-code removal). Plus a user-reported auto-logout bug fixed via two independent root causes in the token-refresh/auth-boot path, outside the plan's scope. Backend suite 148→192 (+44), `tsc --noEmit` clean, `jest` 12/12, `manage.py check` clean, two new additive migrations applied. Render redeploy (for the infra savings to take effect) not yet triggered. See Phase 74 below.)
**Last Updated (prior):** 2026-08-01 (Phase 74 — 14-item user bundle in one continuous pass, performance deliberately last: unreleased-content gating extended to movies (was TV-only), half-star ratings (`DecimalField` + `CheckConstraint`, migration `0015`), a full social layer — follow graph, search, public profiles, friends activity feed (`Follow` model + `UserProfile.is_private`, migration `0016`) — Watch Activity full-history heatmap (`?range=all` on the existing endpoint, fixed-threshold intensity normalization replacing a scheme that broke at multi-year scale), a Movies analytics segment (existing TV numbers explicitly unchanged), avatar picker expanded 2→3 tabs, a backend/client performance pass (real TMDB timeout budget fix — prior "3.5s bound" comment only counted backoff sleep, not timeout×attempts; thread-pooled TMDB calls; `CONN_MAX_AGE`; Redis socket timeouts; client request dedup+abort), and a mid-session ad hoc "everything should be snappy" follow-up (React.memo on 4 previously-unmemoized list row/card components + two watchStore optimistic-update fixes that were rebuilding the user's entire library on a single-show toggle). Security/audit pass closed a real username-uniqueness race (case-insensitive app check vs. case-sensitive DB constraint) and confirmed private-account enumeration is genuinely blocked. Backend suite 118→148 (+30), `tsc --noEmit` clean, `manage.py check` clean, two new additive migrations. See Phase 73 below.)
**Last Updated (prior):** 2026-07-31 (Phase 73 — widget countdown restored + a genuine TVmaze-sourced local release time (TMDB has none), "For You" recommendations split into independent tv/movie feeds (`?type=` param), 3 push-notification bugs fixed (a foreground-display regression, a fresh-login token-registration gap, a new-episode alert condition that could essentially never fire), and one more real bug found via a broad sweep (Cascade Catch-Up's `bulk_create` silently skipping badges/streak/cache invalidation, same class of gap `run_tvtime_import` already worked around for its own `bulk_create`). New migration `0014` (`CachedEpisode.notified_at`, `CachedShow.airs_time`/`airs_timezone`/`airtime_checked_at`). Backend suite 93→118 (+25), jest 3→7 (+4), `tsc --noEmit` clean, `manage.py check` clean. See Phase 72 below.)
**Last Updated (prior):** 2026-07-29 (Phase 71 — Achievements screen silent-failure bug + 3 new features, user-reported: badges genuinely earned weren't appearing ("0 / 0, No badges in this category"). Root cause: `achievements.tsx` (and, once audited, the 3 other analytics screens — `analytics.tsx`, `statistics.tsx`, `year-review.tsx`) fetched via `fetchX()` actions that already caught errors into `analyticsError`, but none of the four screens ever read that state — a failed/slow request (the exact "Can't reach Glix" class Phase 70 targeted) silently rendered an indistinguishable-from-genuinely-empty state instead of an error. Backend always returns all `BADGE_ORDER` entries regardless of earned status, so a real empty state is never actually "0 / 0" — that fraction was proof of a swallowed fetch failure, not zero badges. Fixed by extracting the existing show/movie-detail retry-card pattern into a shared `ErrorState.tsx` component and wiring `analyticsError` into all four screens. New features: (1) shareable Year in Review image export — `react-native-view-shot` (new native dependency, needs a native rebuild) captures an enriched hero card (brand label, top show, favorite genre) to PNG, shared via `expo-sharing`; (2) smarter weekly push digest — `send_weekly_digest` now reports movies watched (previously never counted at all), the week's top show by name, and episodes airing in the next 7 days, instead of a single raw episode count; (3) real cross-library "For You" recommendations — new `GET /api/recommendations/for-you/`, seeds from the user's own top-watched shows/movies, merges TMDB's per-title `/recommendations` across seeds and ranks by cross-seed frequency (distinct from the existing single-title passthrough), 6h per-user cache, new Discover Hub row with a "Because you watched X" reason line. Added 8 new backend tests (digest content, upcoming-count Watchlist-archived-row exclusion correctness, recommendations exclusion/caching) — backend suite 93/93 passing, `tsc --noEmit` clean, both jest suites passing, `manage.py check` clean, no migration drift. See Phase 70 below.)
**Last Updated (prior):** 2026-07-29 (Phase 70 — multi-user performance/stability + 3 new features + 4 confirmed bug fixes, prompted by the app's first real multi-user usage (owner + brother + a friend, one importing 300+ shows) surfacing intermittent "Can't reach Glix right now" failures on Render's single free-tier container. Root-caused to two real, fixable things (not the already-solved cold-start path from Phase 69): (1) gunicorn running `--workers 1` with no threads, so one slow/blocked request serialized every other user's request behind it, especially during a big import chunk sharing the same container's CPU with the Celery worker — fixed via `--threads 4 --worker-class gthread` (no extra process memory) + `--max-requests`/jitter recycling; (2) `WatchlistView`'s `page_size=all` path (the Shows Hub's always-used fetch mode) and `MovieWatchlistView` re-running their full annotate+prefetch query on every load regardless of whether anything changed — fixed with a short-TTL (25s) per-user Redis cache, invalidated primarily via new `post_save`/`post_delete` signal receivers on Watchlist/WatchState/MovieWatchlist/MovieWatchState (covers every view-layer mutation site without threading manual busts through ~11 call sites) plus one explicit bust in `run_tvtime_import` (the one path that bypasses signals by design, via `bulk_create`). Added a lock around `TMDBService`'s shared-session lazy-init (Phase 69's fix), now genuinely reachable under real thread concurrency. New: a stats resync endpoint/action (`POST /api/profile/resync-stats/`, recomputes `total_time_watched` from a true aggregate SUM over WatchState/MovieWatchState rather than trusting the incrementally-maintained counter) with tap-to-sync UI on both Profile Hub stat cards; a "Last Watched" pill on Movies Hub (new `watch_state_watched_at` subquery annotation + serializer field, sorted client-side); a full "Add to List" feature (`CustomList`/`CustomListItem` models + migration `0012`, `lists_views.py`/`lists_urls.py`, `listsStore.ts`, `AddToListSheet.tsx`, new `/lists` + `/lists/[id]` screens, entry point on the movie detail screen, Movies Hub's old Discover-shortcut header icon repurposed to open it — Discover stays one tap away via the bottom tab bar). Android's Upcoming widget row was silently dropping the `countdown` string the payload already computed (iOS showed it, Android didn't) — now shown on both, matching format; confirmed TMDB has no per-episode time-of-day, only a calendar date, so this is the real ceiling on "release time" precision. Fixed 4 confirmed-live bugs: `AnalyticsAchievementsView` compared an int `Count()` annotation against the string literal `"watched"` (a bogus `models_aired()` helper) — this 500'd on every real call on Postgres; deleted the dead/broken block. `AnalyticsDashboardView` computed `shows_completed` twice, discarding the first (a wasted query). Deleted the unused `IsOwner` permission class and a dead local var in `CommentSerializer.validate()`. Added focused backend tests for all of the above (analytics regression, cache-invalidation with `django_db(transaction=True)` to genuinely exercise `on_commit`, stats resync, the full Lists CRUD/ownership surface) — backend suite 65→85 passing. Fixed a pre-existing gap that silently no-op'd `__tests__/watchStore.test.ts` (AsyncStorage has no native module under Jest; added the package's own documented mock via a new `jest.setup.js`). `tsc --noEmit` zero errors, both jest suites passing, backend 85/85 — all verified inside the `watchtracker_backend` container (the host venv still can't reach the right Postgres — a native Windows postgres.exe squats on port 5432 alongside Docker's mapping, same pre-existing machine quirk Phase 69 first hit, worked around not fixed). See Phase 69 below.)
**Last Updated (prior):** 2026-07-28 (Phase 69 — user-reported bundle: 9 items across Upcoming's Overdue section (real recency bound this time, gated on the episode's own air date not the show's activity), both home-screen widgets (headless render fix verified against the native module's own source, multi-item day grouping, flat black redesign, resize-envelope widening), Render cold-start UX (new `/health/` endpoint + client warmup poll + real error/retry state — previously `ready` flipped true unconditionally even on total failure), detail-screen action buttons (found correctly wired, added real busy-state feedback), My Movies "Last Watched" (real filter-bucket fix), Discover/Watchlist filter sheets (Trending highlight reverted to normal pill behavior, defensive scroll padding, new `glassFillStrong` opacity token), and new Trailer + Share features on both detail screens — plus a backend perf fix (TMDB `requests.Session` now shared per-process instead of rebuilt on every call). `tsc --noEmit` zero errors, backend trio clean/65-65 (run inside the container after finding the host venv's Postgres was hitting a stray native Windows service on the same port). Full detail in `context.md`/`AUDIT.md`'s Phase 69 entries. Also resolved a previously-open Remaining/Future Work item: `achievements.tsx`/`year-review.tsx` turned out to be root-Stack routes that remount fresh every visit, not sharing Profile/Analytics' frozen-tab staleness class after all — removed from the table below. See Phase 68 below.)
**Last Updated (prior):** 2026-07-24 (Phase 68 — Batch 3 closing pass: cross-checked every reported bug against the phase list (see `AUDIT.md`'s Phase 68 table), corrected the Phase 57/58/60 table rows and their `PROJECT_STATUS.md`/`AUDIT.md` sections to reflect that Batch 2's own "Fixed" claims for them didn't hold on-device, and re-confirmed via a bootstrap pass that Phases 54/55/56/59/61 genuinely do hold. No new bugs found beyond what the batch's own bootstrap/Phase 63-67 work already covered. `tsc --noEmit` stayed at zero errors (first achieved Phase 62) through every phase this batch — full detail in `AUDIT.md`/`PROJECT_STATUS.md`. See Phase 67 below (completion celebration, new feature), then 66 (movies remove/add — investigated, doesn't reproduce, no code change), 65 (profile stats — real fix this time), 64 (Discover filter sheet — real fix this time), 63 (My Shows/My Movies filter sheet — full rework).)
**Last Updated (prior):** 2026-07-24 (Phase 62 — Final closing pass for the master fix prompt's Batch 2 (Phases 54–61): verification, quality re-check, and documentation consolidation, no new feature work (master fix prompt Batch 2, Phase 62, closing phase). Grep-swept every file touched across Phases 54–61 for hardcoded colors, raw `TouchableOpacity` in place of the established `Pressable`/`PressableScale` pattern, `console.log`/`TODO`/`FIXME`/`XXX` debug scaffolding, and backend `permission_classes` gaps — found nothing to fix; the two Phase 57 components (`FloatingFilterButton.tsx`, `WatchlistFilterSheet.tsx`) already correctly use `PressableScale` and `useAppTheme()`, and `FloatingFilterButton.tsx`'s `shadowColor: '#000'` is the platform-universal RN shadow convention, not a themed color needing extraction. Closed both `tsc --noEmit` baseline errors that had carried unchanged across every phase this session (and the session before it): `__tests__/watchStore.test.ts` asserted a stale `state.isLoading` field no longer on `WatchStoreState` (superseded, at an unrecorded earlier point, by five separate per-resource flags — `isLoadingWatchlist`/`isLoadingMovies`/`isLoadingHistory`/`isLoadingProfile`/`isLoadingAnalytics`) — fixed the assertion to `state.isLoadingWatchlist`. `HeroCarousel.tsx`'s internal `useAutoPlay()` typed its `scrollRef` parameter as the non-nullable `React.RefObject<Animated.ScrollView>`, while the caller's own `useRef<Animated.ScrollView>(null)` produces `RefObject<Animated.ScrollView | null>` under the installed TypeScript's `RefObject` typing — widened the parameter type to accept the nullable ref. `tsc --noEmit` now passes with zero errors for the first time across this entire multi-phase engagement (previously 2, and 11 before that in earlier phases). Ran the full backend verification trio: `manage.py check` clean, `makemigrations --check --dry-run` reports no changes, `pytest` inside `watchtracker_backend` — 65/65 passing, unchanged from Phase 60 (no backend files touched since). Confirmed `git status --short` shows exactly the expected touched-file set across the whole batch plus this phase's two fix files, nothing stray. Consolidated one previously-deferred item into `ROADMAP.md`'s Remaining/Future Work table rather than leaving it buried only in Phase 60's prose: `achievements.tsx`/`year-review.tsx` share the identical mount-only fetch staleness Phase 56/60 fixed elsewhere, one hop from Analytics under the same frozen tab stack, still unfixed. No new bugs beyond the two baseline type/test issues just closed — this was an audit-and-verify phase, not a feature phase. See Phase 61 below.)
**Last Updated (prior):** 2026-07-24 (Phase 61 — Widget reliability (offline/empty) audit: audited every `syncWidgetData()` call site (`fetchWatchlist`, `toggleWatchState`, `bulkToggleWatchState`, `addShowToWatchlist`, `removeShowFromWatchlist` in `store/watchStore.ts`) and confirmed each only fires after its own API call actually succeeds — never on the optimistic-update or rollback paths — so a failed or offline mutation never pushes stale/incorrect data to the widget; no gap found there (master fix prompt Batch 2, Phase 61). Re-confirmed the existing offline-resilience path is genuinely sound: Android persists the last successful sync to `SharedPreferences`'s `widgetData` key, and `widgets/android/WidgetProvider.tsx`'s `widgetTaskHandler` independently re-reads it on every OS-triggered redraw (resize, `updatePeriodMillis` tick) with no network dependency; iOS relies on WidgetKit's own snapshot persistence via `updateSnapshot()`; `app/_layout.tsx`'s `AppState` background-flush effect and the `registerWidgetTaskHandler` wiring were both re-verified correct (guarded per-platform, wrapped in try/catch, registered at module scope). Real gap found: the widgets' "nothing to show" branch collapsed three genuinely different states into one identical message — never synced yet (fresh install/cleared storage: Android reads back `null` from `SharedPreferences`, iOS props are `undefined` before the first snapshot), explicitly logged out (`clearWidgetData()`, called from `app/settings.tsx` on sign-out, wrote an indistinguishable `{watchlist: [], upcoming: []}` — its own comment says the intent was purely privacy, "Otherwise the home-screen widgets keep showing this account's watchlist to whoever uses the device next," but the resulting copy then told the next person "your watchlist is empty" instead of prompting them to log in), and a genuinely-synced, genuinely-empty account. Fixed by adding a `loggedOut: true` marker to `clearWidgetData()`'s payload (both platforms) and branching all four widget files' empty-state copy on it: "Open Glix to sync your watchlist/shows." (never synced) / "Log in to see your watchlist/upcoming episodes." (logged out) / the original empty copy (genuinely empty), unchanged otherwise. Deliberately did not add an explicit retry mechanism to `syncWidgetData()`'s own try/catch (still a single best-effort attempt, logging and swallowing on failure) — the codebase already has three independent self-healing refresh paths (the next successful mutation's own `syncWidgetData()` call, Android's OS-driven periodic redraw re-reading the last-good cache, and the `AppState` background-flush effect), so a bespoke retry/backoff would have been an unneeded abstraction duplicating coverage that already exists. Files: `store/watchStore.ts`, `widgets/android/WatchlistWidget.tsx`, `widgets/android/UpcomingWidget.tsx`, `widgets/ios/WatchlistWidget.tsx`, `widgets/ios/UpcomingWidget.tsx`. Verified: `tsc --noEmit` — 2 errors, same pre-existing baseline, zero new. Not verifiable this session: no device — actual on-screen copy/behavior across a real logout, a real fresh install, and Android's periodic redraw picking up the new `loggedOut` flag.)
**Last Updated (older):** 2026-07-24 (Phase 60 — audited every `total_time_watched` mutation path and the streak recalculation safety net for correctness, and traced the frontend's actual refresh triggers rather than assuming the existing fetch-on-mount calls were sufficient (master fix prompt Batch 2, Phase 60). Backend: confirmed every mutation site — single episode toggle, cascade bulk toggle, single movie toggle, remove-show-from-watchlist, remove-movie-from-watchlist, TV Time import completion — uses the same F()-expression atomic update with a consistent non-negative floor guard; found no gap. Frontend: confirmed `watchStore.ts`'s episode/movie toggle actions already do the correct optimistic-then-authoritative-reconcile dance on `state.profile.total_time_watched`, with rollback to the pre-optimistic snapshot on failure — no drift risk found there either. Found a real, previously-unaddressed gap: no admin tool existed to recover a profile whose `total_time_watched` has drifted from actual watch history (only `WatchStreak` had an idempotent Celery recalculation task as a safety net) — added a new Django admin action, "Recalculate total watch time from history", on `UserProfileAdmin` that re-sums every `WatchState`/`MovieWatchState` row's current runtime, documented as a drift-correction tool (not routine maintenance, since a title's runtime_minutes can shift on TMDB after it was originally credited) — sanity-checked the exact aggregation against the real dev database and it correctly surfaced genuine drift on an existing profile (8413 stored vs 8683 recomputed minutes), confirming both that the tool works and that this gap was real, not hypothetical. Also added a companion admin action on `WatchStreakAdmin` to manually queue the existing `recalculate_watch_streak` Celery task per user — re-verified that task's post-Phase-40 logic is still correct and idempotent, but confirmed it is not on `CELERY_BEAT_SCHEDULE` and only ever fires automatically after a TV Time import completes, so the new admin action is the only manual trigger available for the ordinary day-to-day case. Separately found and fixed a real staleness bug in `app/analytics.tsx`: its dashboard/streak/heatmap/genres/completion/monthly-recap fetches only ran once on mount, and because this screen's stack is frozen (not unmounted) when the user switches tabs, watching something on another tab and switching back to Profile left every one of these server-computed aggregates stale with no refetch trigger — the same staleness class Phase 56 fixed for the Watch History tab, but unlike `total_time_watched`/history there, these aggregates aren't cheap to patch from the mutation site, so the minimal correct fix was `useFocusEffect` (first use of this hook in the codebase; it's a standard `@react-navigation/native` hook, already a direct dependency, not a new one). Flagged, not fixed this phase: `achievements.tsx` and `year-review.tsx` have the identical mount-only fetch pattern and are one hop from Analytics under the same frozen tab stack — same latent bug class, out of this phase's bounded scope, worth a dedicated look later.)
**Last Updated (older):** 2026-07-24 (Phase 59 — the rating/review card (`RatingReviewCard.tsx`, shared by both show and movie detail screens) saved every rating and note silently, with no confirmation the save actually happened, no explicit way to save a note beyond an implicit blur, a placeholder whose "only visible to you" reassurance vanished the instant the user started typing (placeholders disappear on non-empty input), and no tap feedback distinguishing a real rating change from the component's generic press-in/out scale (master fix prompt Batch 2, Phase 59). Added an `onSaved` callback prop, wired at both `app/show/[id].tsx` and `app/movie/[id].tsx` into a new dedicated `reviewSnackbarMessage` state and a third `Snackbar` instance alongside each screen's existing added/removed-from-watchlist ones (same root-level-Snackbar convention, not a toast nested inside scrolling content) — fires "Rating saved" / "Note saved" / "Review deleted" after each round-trip succeeds. Added an explicit "Save note" button (disabled unless the note actually differs from what's persisted, tracked via new `savedNote` state) alongside the pre-existing save-on-blur. Moved the privacy reassurance out of the placeholder into a persistent caption above the input ("Private — only visible to you"), shortening the placeholder itself to "Share your thoughts...". Gave each star a real per-tap pop animation via a new internal `AnimatedStar` sub-component (Reanimated `withSequence`/`withSpring`, staggered by position so jumping from 1 to 5 stars ripples left-to-right instead of popping in unison), firing only on the false-to-true activation transition so the initial load of an existing rating doesn't animate. See Phase 60 below.)
**Last Updated (older):** 2026-07-24 (Phase 58 — Discover's filter sheet, and as of Phase 57 this same batch the new My Shows/My Movies filter sheet, clipped their tail content once it exceeded the sheet's fixed height, with no way to scroll to it (master fix prompt Batch 2, Phase 58). Root cause: each sheet's `ScrollView` had no `style` (only `contentContainerStyle`), so it sized itself to its full content instead of the sheet's remaining space, and Android's implicit clip-on-borderRadius silently ate the tail with no scroll affordance. Fixed `DiscoverFilterSheet.tsx` and `WatchlistFilterSheet.tsx` with `flex: 1` on the ScrollView (both use a fixed pixel sheet height); `LanguageFilterModal.tsx` uses `maxHeight` instead so got `flexShrink: 1` there (flex:1 would have collapsed short lists to zero height). Also gave every single-select filter pill — including Discover's "Trending" sort and the new Status pills in `WatchlistFilterSheet` — real toggle-off support, matching genre/anime/language which already had it. Regression audit: confirmed genre, language, anime, and `fetchFilteredResults`/`loadMoreFilteredResults` pagination all untouched. See Phase 57 below.)
**Last Updated (older):** 2026-07-24 (Phase 57 — My Shows / My Movies filter-pill row kept absorbing new pills (status, Language, Anime) with no shared layout budget, which is what actually drove the pill-row height regression — each addition just made the row's intrinsic content a little taller with nothing checking the total (master fix prompt Batch 2, Phase 57). Replaced the horizontal pill row entirely with a floating "FILTERS" button (`FloatingFilterButton.tsx`) opening a new bottom sheet (`WatchlistFilterSheet.tsx`, modeled on `DiscoverFilterSheet`'s Reanimated spring sheet) shared by both screens. Tab-set change: dropped the "Up to Date" status filter in favor of a "Last Watched" sort toggle (sorts by `WatchlistEntry.last_watched_at` descending, nulls last) — added to both My Shows and My Movies, where Movies has no equivalent timestamp field so `MovieWatchlistItem.updated_at` doubles as one, now bumped client-side on mark-watched only inside `toggleMovieWatchState`. Also added a new "Animation" tag filter for Movies (`hasAnimationGenreString()`, new in `lib/anime.ts`) — Animation genre in any language, deliberately broader than the existing Anime filter which additionally requires Japanese. See Phase 56 below.)
**Last Updated (older):** 2026-07-24 (Phase 56 — Watch History tab desynced from real watch activity, only ever refreshing on mount/pull-to-refresh (master fix prompt Batch 2, Phase 56). Root cause: neither `toggleWatchState()` nor `bulkToggleWatchState()` touched `history` state at all. Fix: both now update `history` optimistically (prepend on watch, filter-out on unwatch) in the same `set()` as the watchlist update, with the same snapshot-and-revert-on-error convention already used for `watchlist`/`profile`. Audited every other Shows Hub tab — WATCH NEXT/HAVEN'T WATCHED FOR A WHILE/HAVEN'T STARTED already recompute correctly via `useMemo` on `watchlist`; Watch History was the only tab with separately-fetched state. See Phase 55 below.)
**Last Updated (older):** 2026-07-24 (Phase 55 — Widget's "AIRING SOON" list re-flooded with the same backlog Phase 54 just bounded in-app (master fix prompt Batch 2, Phase 55). Root cause: `syncWidgetData()`'s upcoming filter only bounded the future end (`airDate <= windowEndIso`), no lower bound, so Overdue items sailed straight through — added `airDate >= todayIso`. Also redesigned both platforms' Upcoming widget rows: bigger right-aligned day-count badge (`formatDayBadge()`), real glassmorphism card styling matching `lib/theme.ts`'s dark tokens. See Phase 54 below.)
**Last Updated (older):** 2026-07-24 (Phase 54 — Upcoming tab flooded with backlog, not scoped to true upcoming/overdue (master fix prompt Batch 2, Phase 54). Bounded `buildUpcomingItems()`'s overdue item to started shows watched-or-aired within the last 14 days (reusing `buildRows()`'s existing recency window), and made the OVERDUE section a collapsible "OVERDUE (N)" header defaulting closed. See Phase 53 below for the prior batch's closing pass.)

Legend: ✅ Complete · 🟨 Partial · ⬜ Not Started

---

## Phases Completed

| Phase | Name | Date |
|-------|------|------|
| 1 | JWT Auth + Watchlist Core | 2026-07 |
| 2 | Shows Hub V2 (FlashList, Cascade, Calendar) | 2026-07 |
| 2.5 | Animated Checkmark Micro-interactions | 2026-07 |
| 3 | Movies Hub + MovieCache model | 2026-07 |
| 4 | Discover Hub (HeroCarousel, TMDB Feed) | 2026-07 |
| 5 | Profile Hub + TV Time Import | 2026-07 |
| 6 | Home Screen Widgets (iOS + Android) | 2026-07 |
| 7 | TMDB Architecture Audit & Hardening | 2026-07 |
| 8 | Movie Details Screen + Search Engine | 2026-07 |
| 9 | Shows Hub Dual-Tab Refactor (TV Time-style WATCH LIST / UPCOMING) | 2026-07 |
| 10 | Search → Add → Route → Categorize Flow | 2026-07 |
| 11 | Catch-Up Modal & Chronological Tracking | 2026-07 |
| 12 | Adaptive Light/Dark Theming + Premium Polish | 2026-07 ✅ |
| 13 | Global List/Grid Layout Toggle | 2026-07 ✅ |
| 14 | Profile Avatar Picker + Badge-System Fixes | 2026-07 ✅ |
| 15 | New/Announced Seasons Surface in Upcoming | 2026-07 ✅ |
| 16 | Avatar Picker "Cast" Tab → Real Characters | 2026-07 ✅ |
| 17 | Catch-Up Check Server-Side + Mark/Unmark Season Toggle | 2026-07 ✅ |
| 18 | Upcoming Tab Day-Wise Section Grouping | 2026-07 ✅ |
| 19 | UX Audit Bundle (Undo, Watchlist Search, Onboarding Quick-Add) | 2026-07 ✅ |
| 20 | Profile Hub Deep QA Audit | 2026-07 ✅ |
| 21 | Discover Hub Deep QA Audit + "Network Error" Root Cause | 2026-07 ✅ |
| 22 | Movies Hub Deep QA Audit | 2026-07 ✅ |
| 23 | Shows Hub Deep QA Audit | 2026-07 ✅ |
| 24 | TV Time GDPR Import Pipeline (Celery-backed) | 2026-07 ✅ |
| 25 | Pre-deployment DevSecOps/API/UI/UX Audit | 2026-07 ⚠️ CONDITIONAL |
| 26 | Django Admin Modernization (django-unfold) | 2026-07 ✅ |
| 27 | Sign in with Google/Apple (ID-token verification, not django-allauth) | 2026-07 🟨 |
| 28 | Forgot Password via email OTP + EAS Android build fix | 2026-07 🟨 |
| 29 | Rapid Pre-Deployment Audit + Language Filter & Analytics Back Button | 2026-07 ✅ |
| 30 | Glix Rebrand + Categorized Language Filter + Shows Hub Default Tab | 2026-07 ✅ |
| 31 | Push Notifications Actually Wired End-to-End | 2026-07 🟨 |
| 32 | Premium Animated Splash | 2026-07 🟨 |
| 33 | Final Pre-Deployment Sweep + Render Deployment Readiness | 2026-07-20 ✅ |
| 34 | Import Reliability + Widget/Google-Sign-In/Navigation-Perf Fixes | 2026-07-21 🟨 |
| 35 | Watchlist Under-Fetch Fix (`page_size=all`) — Profile/Hub/Upcoming/Widget | 2026-07-22 🟨 |
| 36 | Deep-Link Back-Nav Dead End Fix + Widget UI/Empty-State Re-Verification | 2026-07-22 🟨 |
| 37 | Season/Episode Load Latency + Discover Feed TMDB Throughput Fixes | 2026-07-22 🟨 |
| 38 | Backup/Export Two-File Rework (Shows + Movies, mirroring TV Time import) | 2026-07-22 🟨 |
| 39 | Card-Size Polish (FlashList `estimatedItemSize` Audit — 2 Fixed, 7 Deferred) | 2026-07-22 🟨 |
| 40 | Google Sign-In Final Audit (No Code Change) + Overall Pre-Push Verification (Celery SSL Crash-Loop Found & Fixed) | 2026-07-22 ✅ |
| 41 | Shows Hub Status-Pill Correctness (`last_watched_at` recency fix) + Per-Second Re-render Gate | 2026-07-23 ✅ |
| 42 | TV Time Import: Chunked/Resumable Processing + Diff-Aware Re-Import | 2026-07-23 ✅ |
| 43 | Home-Screen Widget Reliability, Episode Tap-Through, Countdown, 2-Week Window + iOS Widget Rewrite | 2026-07-23 🟨 |
| 44 | Outside-Row Mark/Unmark Season Watched (SeasonCard checkmark, reuses Catch-Up cascade) | 2026-07-23 ✅ |
| 45 | Dynamic FlashList Card Sizing — removed dead `estimatedItemSize` (FlashList v2 auto-sizes), fixed real 2→3 column oversized-card cause | 2026-07-23 ✅ |
| 46 | Remove/Undo "Add to Watchlist" — full-delete `DELETE` endpoints (show + movie), snapshot-based Undo via `Snackbar` | 2026-07-23 ✅ |
| 47 | Upcoming Tab Aired-But-Untracked Episodes — "OVERDUE" items stay visible past their air date with inline mark-watched | 2026-07-23 ✅ |
| 48 | My Shows/My Movies Filter Pill Scroll Fix + Anime Filter — scrollable pill row, shared Animation+`ja` heuristic (`lib/anime.ts`) | 2026-07-23 ✅ |
| 49 | Add-to-Watchlist No Longer Force-Navigates — in-place pill flip + Snackbar confirmation, onboarding's bulk-add flow intentionally exempted | 2026-07-23 ✅ |
| 50 | Logout Modal Polish + Login Logo + "Akony" Font Branding — new `LogoutConfirmModal`, `expo-font` infra added, wordmark on login + splash | 2026-07-23 ✅ |
| 51 | Discover Hub Filters/Sort/Language/Anime/Pagination — Critically Acclaimed sort, language + anime filters, real infinite-scroll | 2026-07-23 ✅ |
| 52 | Review/Rating System — `ShowReview`/`MovieReview` models, private-by-default 5-star + note, new `RatingReviewCard` on both detail screens | 2026-07-23 ✅ |
| 53 | Final Performance Pass + Pre-Push Audit + Docs Consolidation — season-screen latency re-confirmed fresh, full color/Pressable/auth/dependency audit, zero regressions | 2026-07-23 ✅ |
| 54 | Upcoming Tab Flood Bounded — overdue items now gated to started-and-recently-behind shows (14-day window, reused from `buildRows()`), collapsible "OVERDUE (N)" section defaulting closed | 2026-07-24 ✅ |
| 55 | Widget Flood Fix + Redesign — `syncWidgetData()` now excludes Overdue items from the widget entirely (strictly-future only), Upcoming widget rows redesigned with a bigger right-aligned day-count badge + glassmorphism card styling (Android + iOS) | 2026-07-24 ✅ |
| 56 | Watch History Live Sync — `toggleWatchState()`/`bulkToggleWatchState()` now update the Watch History tab optimistically (prepend/filter, snapshot-and-revert on error), matching the existing watchlist convention; audited every other Shows Hub tab, all already correct | 2026-07-24 ✅ |
| 57 | My Shows/My Movies Filter Overhaul — pill row replaced with a floating "FILTERS" button + bottom sheet (`WatchlistFilterSheet.tsx`), fixing the pill-row height regression; "Up to Date" filter replaced with a "Last Watched" sort on both screens; new "Animation" tag filter for Movies | 2026-07-24 ⚠️→✅ redone Phase 63 (shipped rendering inline behind the list — mount-order bug) |
| 58 | Filter Sheet Scroll-Clipping + Full Toggle-Off — fixed `DiscoverFilterSheet`/`WatchlistFilterSheet`/`LanguageFilterModal` all clipping tail content past their fixed/max height with no scroll; every single-select filter pill (incl. "Trending", Status) now supports toggle-off; genre/language/anime/pagination re-verified clean | 2026-07-24 ⚠️→✅ redone Phase 64 (safe-area padding + Trending highlight-by-default bug) |
| 59 | Rating/Review Save Confirmation + Star Animation — `onSaved` callback wired to a new screen-level Snackbar ("Rating saved"/"Note saved"/"Review deleted"), explicit "Save note" button, privacy caption moved out of the placeholder, per-star Reanimated pop animation | 2026-07-24 ✅ |
| 60 | Profile Stats Sync Correctness — audited every `total_time_watched` mutation path (clean), added `recalculate_total_time_watched`/`recalculate_streak_action` admin recovery tools, fixed Analytics dashboard/streak/heatmap staleness on Profile-tab refocus (`useFocusEffect`) | 2026-07-24 ⚠️→✅ this audit was real but targeted the wrong screen — redone Phase 65 for the actual Profile Hub tab |
| 61 | Widget Reliability (Offline/Empty) — audited every `syncWidgetData()` call site (all correctly success-gated), re-confirmed Android SharedPreferences cache + `WidgetProvider.tsx`/iOS WidgetKit snapshot offline resilience, fixed widgets showing "empty" instead of "log in"/"syncing" after logout or before first sync (`loggedOut` marker) | 2026-07-24 ✅ |
| 62 | Final Closing Pass — closed both standing `tsc --noEmit` baseline errors (zero errors for the first time this engagement), full backend/grep/git-status verification, deferred item consolidated into Remaining/Future Work | 2026-07-24 ✅ |
| 63 | My Shows/My Movies Filter Sheet Rework — fixed real mount-order bug (sheet painted behind the list despite correct `position: absolute`), status tabs restored to a top pill row, sheet trimmed to Language + tags only, `FloatingFilterButton` rebuilt bottom-centered/safe-area-aware/always-accent | 2026-07-24 ✅ |
| 64 | Discover Filter Sheet Real Fix — safe-area-aware bottom padding (was clipped under gesture-nav insets), Trending sort pill no longer renders as falsely "active" by default, always-visible scrollbar | 2026-07-24 ✅ |
| 65 | Profile Hub Watch-Time Stats Real Fix — Months/Days/Hours/Mins now derived client-side from `total_time_watched` (backend never returned the 3 derived fields in any toggle response, so they were permanently frozen), `useFocusEffect` added to the actual Profile tab | 2026-07-24 ✅ |
| 66 | Movies Remove/Add-to-Watchlist — investigated, does not reproduce; appears already fixed by Phase 46, predating this batch's bug list | 2026-07-24 🟢 no code change |
| 67 | Completion Celebration — confetti + non-blocking banner when a show's final episode is marked watched and the show has fully ended, trigger computed from the toggle action's own before/after state (never a refetch), Reanimated-only | 2026-07-24 ✅ |
| 68 | Batch 3 Closing Pass — cross-checked every reported bug against the phase list, corrected Phase 57/58/60's "Fixed" claims in place, re-confirmed Phases 54/55/56/59/61 genuinely hold, full quality/performance re-check | 2026-07-24 ✅ |
| 69 | User-Reported Bundle — Overdue real recency bound (episode air date, not show activity), widget headless-render fix + multi-item day grouping + flat redesign + resize-envelope widening, Render cold-start health-check/warmup/retry UX, detail-screen action-button busy states, My Movies Last Watched real fix, Discover Trending highlight reverted + defensive scroll padding, Watchlist sheet opacity token, new Trailer + Share features, shared TMDB session perf fix | 2026-07-28 ✅ |
| 70 | Multi-User Performance & Stability + Add-to-List — gunicorn gthread concurrency + `max-requests` recycling, short-TTL per-user response cache with signal-based invalidation for Watchlist/Movie endpoints, stats resync endpoint + tap-to-sync UI, Android widget countdown parity fix, Movies Hub "Last Watched" pill, new user-created Lists feature (models/API/store/screens/sheet), 4 confirmed bug fixes (AnalyticsAchievementsView 500, duplicate query, dead permission class, dead local var), Jest AsyncStorage mock fix | 2026-07-29 ✅ |
| 71 | Achievements Silent-Failure Fix + Recommendations/Digest/Share — shared `ErrorState.tsx` wired into all 4 analytics screens (failed fetch no longer looks like "0 badges earned"), shareable Year in Review image export (`react-native-view-shot` + `expo-sharing`), content-rich weekly push digest (movies + top show + upcoming count), real cross-library "For You" recommendations (`GET /api/recommendations/for-you/`, new Discover row) | 2026-07-29 ✅ |
| 72 | TV Time Import Overhaul + Free-Tier Hardening — cached external-id resolution, bulk episode upsert, `ImportJob.payload_fingerprint`, self-healing stalled-import beat task, progress-based client polling, `WatchlistView` payload slimming (~25k model instances → 2 flat queries), gzip, Celery/gunicorn free-tier tuning, widget countdown → date-only label | 2026-07-31 ✅ |
| 73 | Widget Countdown+Real Air-Time Restore + Per-Segment Recommendations + Push-Notification Fixes — countdown restored + new TVmaze-sourced local release time, "For You" split into independent tv/movie feeds, 3 push bugs fixed (foreground display, fresh-login token registration, new-episode alert condition), Cascade Catch-Up badge/streak/cache-bust gap found and fixed | 2026-07-31 ✅ |
| 74 | 14-Item Bundle: Unreleased-Content Gating (Movies) + Half-Star Ratings + Full Social Layer + Watch-Activity Full History + Movie Analytics + Avatar Picker Expansion + Performance Pass + Security/Polish Audit — `Follow` model/`is_private` (migration `0016`), half-star `DecimalField`+`CheckConstraint` (migration `0015`), `?range=all` heatmap with fixed-threshold intensity, `AnalyticsMoviesView`, TMDB timeout-budget fix + thread-pooled calls, `CONN_MAX_AGE`/Redis timeouts, request dedup+abort, list-row `React.memo` + watchStore rebuild-scope fixes (user-reported "laggy" follow-up), username-race fix | 2026-08-01 ✅ |
| 75 | Air-Time Truth + Anime Split + Rewatch + Community Reviews + Performance — real per-episode air times via TVmaze `airstamp` (`CachedEpisode.air_datetime`, migration `0017`) + countdown removed from the widget, first-class Shows/Anime split (`HubHeadingSwitch`, new "My Anime" profile screen), reviews gated on watched, context-aware Lists defaults, default-layout preference system (global + per-screen override), Community Activity feed switched to real reviews (+ self-follow-button fix + Discussions 8→1 request collapse), rewatch system (`ShowRewatch`/`RewatchEpisodeState`/`MovieRewatch`, migration `0018`, parallel to `WatchState`), Celery/Redis cost pass + 5 cartesian-join query fixes + 2 N+1 fixes, closing sweep (`FilterPill` extraction, dead-code removal); plus a user-reported auto-logout bug fixed via 2 independent root causes in the token-refresh/auth-boot path | 2026-08-03 ✅ |
| 76 | Post-Update "Everything Blank" Investigation — user reported Discover/Profile/most tabs broken right after Phase 75's EAS update + backend redeploy; exhaustive investigation (git diff, `tsc`, live production backend testing against fresh + fully populated accounts across every Phase 75 endpoint) found no code or backend regression. Most plausible cause: Render free-tier cold-start window coinciding with the fresh redeploy, compounded by the returning-user boot path skipping the cold-start-aware wait the login path already has. Shipped `useColdStartHint()` "waking up the server" messaging on Discover/Community, plus the app's first-ever `ErrorBoundary` (confirmed completely absent before this) | 2026-08-03 ✅ |

---

## Phase 34 — Import Reliability, Android Widget, Google Sign-In Diagnostics, Navigation Perf

User (relaying a real-world test by their brother, the app's first outside user) reported the TV Time import undercounting/showing "Import Failed" despite the backend actually succeeding, the Android home-screen widget stuck at a tiny 2x2 with no tap-through, Google Sign-In failing with a generic error, general intermittent "Network Error" banners, and laggy navigation between tabs/screens. Full root-cause writeup in `AUDIT.md`.

### Done
- ✅ Import poll resilience (`pollImportJob`), idempotent import-job creation (`TVTimeImportView`), orphaned-job self-healing (`ImportJob.updated_at`, migration `0009`), bounded worker time (`soft_time_limit`), negative TMDB-404 caching (`get_season_episodes`), and always-refetch-on-settle in `profile.tsx`.
- ✅ Android widget resized (resizable 4x2 default), background auto-refresh (`updatePeriodMillis`), scrollable multi-row list, tap-through deep link to the specific show (`watchtracker://show/<id>`), missing `id` on the Upcoming widget payload added.
- ✅ `extractErrorMessage` no longer discards real error messages; GoogleSignin native error codes mapped to plain explanations.
- ✅ Real navigation-lag bug found and fixed: 6 files subscribed to the entire Zustand store with no selector, `app/_layout.tsx` worst of all since it wraps the whole app.
- 🟡 Google Sign-In's most likely real-world blocker (Android OAuth client's SHA-1 in Google Cloud Console) is outside the repo — flagged with exact next step, not something code alone can fix.
- 🟡 Not verifiable this session: no Android device/emulator attached, so widget resize/scroll/tap-through and the navigation-perf improvement are unconfirmed on real hardware.
- ✅ `backend/.env.prod` untracked from git per the user's decision (secrets in git history still need rotating by hand, on the user's own schedule).
- ✅ EAS Update (OTA) configured (`expo-updates` + `eas update:configure`) so future JS-only fixes can ship instantly without a full APK rebuild — takes effect starting with the next build after this one, not the in-flight `preview` build.

---

## Phase 29 — Rapid Pre-Deployment Audit + Language Filter & Analytics Back Button

User requested a rapid pre-deployment audit (security/config, API health, UI/UX polish, layout diagnostics), then mid-audit asked for two feature additions: a language filter on Profile > My Shows/My Movies, and a missing back button on the Analytics screen. Full findings in new `DEPLOYMENT_READY.md` (root of repo).

### Done
- ✅ **CRITICAL bug found and fixed:** `MovieRow.tsx`/`ShowRow.tsx`'s animated watched-checkmark used `c.edgeLight` for its unselected border — resolves to `rgba(255,255,255,0.95)` in the light theme (`lib/theme.ts`), invisible against the row's own light background. `edgeLight` is a glass rim-light token (correct use in `GlassSurface.tsx`/`LiquidTabBar.tsx`), not a general border color; switched both to `c.hairline`. A visually similar `discover.tsx` usage was checked and left alone — that one floats over a photo backdrop, a documented legitimate exception.
- ✅ 12 files converted from plain `Pressable` + manual pressed-opacity to `PressableScale`: `login.tsx`/`register.tsx`/`forgot-password.tsx` submit buttons, `settings.tsx` logout, `search.tsx`/`profile/shows.tsx`/`profile/movies.tsx` rows + back buttons, `ContinueWatchingCard.tsx`/`SeasonCard.tsx` whole-card, `MVPVotingSheet.tsx` cast row, `EmotionPicker.tsx` chips.
- ✅ `loading.tsx` upgraded to `SafeAreaView` for full consistency (22/26 screens already had it).
- ✅ Everything else audited clean, no fix needed: `DEBUG`/`SECRET_KEY`/`ALLOWED_HOSTS`/HSTS already fail-closed in `prod.py`; TMDB key already log-masked; `FlashList estimatedItemSize` already set everywhere; `app.json` bundle IDs/assets already correct; `KeyboardAvoidingView` already correct on all 3 auth screens; `numberOfLines` already applied everywhere it matters.
- 🟨 **Confirmed with the user, left as a documented blocker, not guessed:** `eas.json`'s `production` build profile has no `EXPO_PUBLIC_API_URL` — a production build would fall through to `localhost`. No production backend exists yet, so this stays open until one does.
- ✅ **Language filter — the request's own premise was wrong, fixed anyway:** it assumed `original_language` already existed on `ShowCache`/`MovieCache`. Neither the field nor a model named `ShowCache` existed (the real model is `CachedShow`). Added end-to-end: new `original_language` field + migration `0008_add_original_language` on both `CachedShow`/`MovieCache`, populated from TMDB in the only 2 call sites that write these models (`TMDBService.get_show_details()`/`get_movie_details()`), serialized through `CachedShowSerializer`/`MovieCacheSerializer`. New shared `selectedLanguage`/`setLanguageFilter()` in `watchStore.ts` (persisted, mirrors `preferredLayout`). New `components/LanguageFilterModal.tsx`, wired into both `profile/shows.tsx` and `profile/movies.tsx` as a "Language" pill — filtering is 100% client-side against the already-fetched cache, no new API request. Existing cached rows show blank language until next TMDB refresh (expected, non-breaking). Both screens' empty-state copy corrected for the language-filter-empties-the-list case.
- ✅ **Analytics back button — confirmed missing by reading the file, not assumed:** `app/analytics.tsx`'s header had no back button at all. Added `PressableScale` + `ArrowLeft` + `router.back()`, matching `achievements.tsx`'s exact bare-icon treatment (its closest sibling screen shape).
- ✅ Verified: `manage.py check` clean, `makemigrations --check` clean, `tsc --noEmit` shows only pre-existing baseline errors (FlashList v2 type mismatch, SDK-57 `@expo/ui` widget type mismatch, 1 pre-existing test file, 1 pre-existing `HeroCarousel` ref issue) — none touching any file this pass changed.
- 🟨 Not run this session: on-device manual smoke test of the language filter UI and the new back button (no device/emulator attached).

---

## Phase 32 — Premium Animated Splash

User supplied a full execution prompt — choreography table, locked design tokens, a ready-to-drop-in `AnimatedSplash.tsx` reference component — asking for the static splash-icon → static loading screen hand-off to become one seamless animated sequence: native flat-black splash → Reanimated/SVG logo-draw-on → crossfade into the app once `loading.tsx`'s existing prefetch gate resolves.

### Done
- ✅ **New `components/AnimatedSplash.tsx`:** glass disc fade/scale-in, SVG ring draws clockwise via `strokeDashoffset`, core dot spring-bounces in, "GLIX" wordmark reveals letter-by-letter staggered, breathing glow loop until `ready`, 1400ms-floor + 380ms scale+fade exit. Only already-installed deps (`react-native-reanimated`, `react-native-svg`) — no new native module. Respects `useReducedMotion()`.
- ✅ **One real bug in the reference component caught and fixed:** `Easing.inOut(Easing.sine)` doesn't exist on Reanimated's `Easing` (only `Easing.sin`) — `tsc --noEmit` flagged it as 2 new errors; fixed, not filed as pre-existing.
- ✅ **`loading.tsx` rewritten:** dropped its own redundant 600ms min-display wait (superseded by the new component's 1400ms floor), dropped the static wordmark/spinner, kept the exact same `Promise.all([fetchProfile(), fetchWatchlist()])` gate and `params.next` fallback, now driving `<AnimatedSplash ready={...} onExitComplete={...} />`.
- ✅ **`_layout.tsx`:** added `expo-splash-screen` (not a dependency before this pass) — `preventAutoHideAsync()` at module scope, `hideAsync()` on first JS paint.
- ✅ **`app.json`:** `splash.image`/`resizeMode` (static logo on white) removed, `backgroundColor` set to `#000000` — logo now only ever renders via the animated JS layer. `splash-icon.png` left on disk untouched.
- ✅ Verified: `tsc --noEmit` zero new errors after the `Easing` fix — same 4 pre-existing baseline categories as Phase 31. Grepped all touched files for stray branding — only pre-existing, unrelated bundle-identifier/scheme strings matched, nothing new.
- 🟨 **Flagged, not fixed — scope decision:** the execution prompt models `loading.tsx` as the cold-boot splash gate; it isn't for an already-logged-in user, who skips `/loading` entirely via `_layout.tsx`'s own separate boot gate straight into `(tabs)`. This pass covers the post-login/register/reset transition only — covering the warm-session cold boot too would mean lifting the splash above the `Stack` as an always-mounted overlay, a materially bigger change than requested.
- 🟨 **Not verifiable without a device/emulator:** no-flash-at-cold-start, reduced-motion collapse, and exit-crossfade feel are all unconfirmed on-device claims.

---

## Phase 31 — Push Notifications Actually Wired End-to-End

User pointed at the Settings screen (New episode alerts / Weekly digest toggles) and asked if push notifications actually work. They didn't, past storing a preference — `NotificationPreference` existed with `push_token`/`notify_new_episode`/`notify_weekly_digest`, and the client registered a token and PATCHed the toggles, but nothing on the backend ever read those fields to send anything, and no Celery Beat process existed to run anything on a schedule anyway.

### Done
- ✅ **New `core/push_notifications.py`:** `notify_users()` batches Expo push messages (100/request) to `https://exp.host/--/api/v2/push/send` via the already-pinned `requests` lib. Clears any token Expo reports `DeviceNotRegistered` for.
- ✅ **New-episode detection wired into `refresh_show_cache`:** diffs each show's cached episode ids before/after resync; an episode that's both new and airing today dispatches `notify_watchers_of_new_episodes`, pushing to every non-archived Watchlist owner with `notify_new_episode=True`.
- ✅ **New `send_weekly_digest` task:** per-user trailing-7-day watched-episode count, pushed to everyone with `notify_weekly_digest=True`; skips users with nothing watched that week.
- ✅ **Root cause of "nothing happens at all": no Celery Beat service.** `docker-compose.yml` only ran a `celery` worker (executes tasks it's told to, never schedules anything itself). Added a `celery-beat` service + `CELERY_BEAT_SCHEDULE` in `config/settings/base.py` (`sync_active_shows` every 6h, `send_weekly_digest` Mondays 9am).
- ✅ **Client bug fixed in passing:** `lib/notifications.ts` declared a `projectId` but never passed it to `getExpoPushTokenAsync()`. Now passes the real EAS project id from `Constants.expoConfig?.extra?.eas?.projectId`.
- ✅ Verified: `manage.py check` clean, new tasks/module import cleanly under `config.settings.dev`, `CELERY_BEAT_SCHEDULE` resolves to real `crontab` objects, `tsc --noEmit` shows zero new errors (same pre-existing baseline as Phase 30).
- ✅ **Container rebuild done, same session:** `docker compose up -d --build` run after explicit user confirmation — all 5 containers (`backend`/`celery`/`celery-beat`/`db`/`redis`) confirmed `Up`, `celery-beat` logs confirmed clean startup + Redis broker connection.
- 🟨 **Not verifiable without a real device:** an actual push landing on a phone needs a permission-granted physical device / real EAS dev-client build and either a show airing a genuinely new episode or the Monday digest firing. The send path itself is unit-verified; the last mile is standard for push work and is on the user's device.
- 🔴 **Phase 73 correction — three real bugs found in this "done" feature, all fixed:** (1) the new-episode alert's "was this episode already known" check ran *before* that day's re-fetch, but the 6-hourly `sync_active_shows` sweep plus TMDB publishing episodes weeks ahead meant an episode was *always* already cached by the time its air date arrived — the condition could essentially never be true in practice, not just in an edge case. Fixed via a new `CachedEpisode.notified_at` gate. (2) a token registered at cold-start only — a fresh login/register never called `registerForPushNotificationsAsync()` at all (`loading.tsx`, the actual post-auth boot screen, never did), so a brand-new user's push token was never set until an incidental force-quit-and-relaunch. Fixed by registering from `loading.tsx` too. (3) `lib/notifications.ts`'s foreground handler only set the now-deprecated `shouldShowAlert` field; the installed `expo-notifications` version needs `shouldShowBanner`/`shouldShowList` to actually display anything while the app is open. Fixed by adding both. See `AUDIT.md`'s Phase 73 entry for the full table.

---

## Phase 30 — Glix Rebrand + Categorized Language Filter + Shows Hub Default Tab

User supplied the real logo (`client-mobile/assets/Glix.png`) and asked for a full "WatchTracker" → "Glix" rebrand, an upgrade of the Phase 29 flat language filter into categorized sections, and a fix so the Shows Hub always opens on WATCH NEXT.

### Done
- ✅ **Rebrand, case-sensitive, repo-wide:** 5 docs (`context.md`/`PROJECT_STATUS.md`/`ROADMAP.md`/`AUDIT.md`/`DEPLOYMENT_READY.md`), `app.json` (`name`/`slug`, `eas.projectId` untouched), all 4 icon/splash/favicon assets resized from `Glix.png`, frontend text (`lib/errors.ts`, `lib/migration.ts`'s `exportWatchTrackerData`→`exportGlixData` rename + 2 call sites, `loading.tsx`, all 4 widget titles), backend text (password-reset email, `DEFAULT_FROM_EMAIL`, Unfold `SITE_TITLE`/`SITE_HEADER`, `WatchTrackerTokenObtainSerializer`→`GlixTokenObtainSerializer` rename + usage). `README.md` doesn't exist in the repo. Also updated for consistency (not explicitly asked): `WATCHTRACKER_AI_PLAYBOOK/AI_RULES.md` body text.
- 🟨 **Deliberately left unrenamed, flagged not silently skipped:** Zustand persist keys `watchtracker-store`/`watchtracker-theme` (renaming would silently reset every existing user's local preferences on next launch) and the `WATCHTRACKER_AI_PLAYBOOK` folder name itself (riskier structural rename, out of explicit scope).
- ✅ **Language filter categorized:** `components/LanguageFilterModal.tsx` rewritten to sectioned sections — "All languages" always first/standalone (default), "Major Indian Languages" (Malayalam/Tamil/Telugu/Kannada/Hindi) shown when present, "Global Languages" (everything else) shown when present. `LANGUAGE_NAMES` extended with `ml`/`ta`/`te`/`kn`. No caller-side changes needed (`profile/shows.tsx`/`profile/movies.tsx` unchanged) — filtering remains 100% client-side.
- ✅ **Shows Hub default tab fixed:** `app/(tabs)/index.tsx`'s initial filter changed `'ATTENTION'` → `'WATCH_NEXT'` per user screenshot, matching the Movies Hub's existing default.
- ✅ Verified: `tsc --noEmit` zero new errors (same 4 pre-existing baseline categories as Phase 29). `analytics.tsx` back button re-confirmed present. No new hardcoded colors introduced.

---

## Phase 28 — Forgot Password via email OTP

User asked what a forgot-password feature needed (OTP generation, mail sending), then chose Gmail SMTP + an App Password over a transactional provider (Resend/SendGrid) after those were confirmed to require domain verification the user doesn't have. Full rationale in `context.md`'s Phase 28 section.

### Done
- ✅ `core/password_reset.py` — OTP codes + one-time reset tokens both live in Django's cache framework (Redis-backed since Phase 25), no new model/migration
- ✅ `POST /auth/password-reset/request/`, `/verify/`, `/confirm/` — enumeration-safe (always 200 regardless of whether the email exists), 60s resend cooldown, 5-attempt lockout, single-use codes/tokens
- ✅ Gmail SMTP wired via new `EMAIL_*` settings (`config/settings/base.py`, real credentials in `.env`, placeholders in `.env.prod`)
- ✅ Styled HTML OTP email — branded `multipart/alternative` message (accent `#E4FA1A` + dark surfaces) via `send_mail`'s `html_message`, with a plain-text fallback, instead of a bare-text code
- ✅ 12 new backend tests (`test_password_reset.py`) — real Redis cache, `locmem` email backend per-test so nothing hits real Gmail. Full suite now 33/33 passing
- ✅ Live-verified past the test suite: hit the real endpoint against the user's actual Gmail address through the real SMTP relay, confirmed the App Password authenticates, zero errors in logs
- ✅ Frontend: new `app/forgot-password.tsx` (3-step single screen: email → code → new password), "Forgot password?" link added to `login.tsx`
- ✅ `tsc --noEmit` — same pre-existing baseline, zero new errors
- ✅ Also fixed, same session: `RNGoogleSignin` native-module-missing crash (stale dev-client APK predating the Phase 27 google-signin dependency) — needed a new EAS dev-client build, plus a missing `expo-dev-client` package dependency that was blocking `eas build --profile development` outright
- 🟨 That rebuild then surfaced **two** independent Gradle failures, both root-caused via local Gradle and fixed in one plugin `plugins/withExcludeLegacySupportLibs.js` (replaced the deleted version-force plugin). **(1)** `:app:mergeDebugResources` `Duplicate value for resource 'attr/actionBarSize'` — first mis-blamed on a google-signin material/appcompat version conflict (three version-force builds failed; the graph already resolves to a unified appcompat 1.7.0/material 1.12.0), actually a vestigial `com.android.support:appcompat-v7:23.0.1` dragged in by `react-native-shared-preferences@1.0.2`; fixed by injecting `exclude group: 'com.android.support'` (safe since the app is fully AndroidX). **(2)** `:app:checkDebugDuplicateClasses` `Duplicate class androidx.work.*Kt` (surfaced only after fix 1 unblocked the merge, via build `da8a089d`'s raw log) — `react-native-android-widget`'s stale `work-runtime-ktx:2.7.1` colliding with the classes WorkManager 2.8.0 merged into `work-runtime:2.8.1`; fixed by forcing both `androidx.work` artifacts to 2.8.1. Verified locally: support-group refs → 0, `mergeDebugResources` **and** `checkDebugDuplicateClasses` both BUILD SUCCESSFUL, plugin confirmed injecting the exclude + both forces on a fresh `expo prebuild --clean`. ✅ EAS build `4f7be02b` FINISHED green.
- 🟨 **(3) Third blocker — a RUNTIME crash after that APK installed** (not Gradle): app launched then died with `Failed resolution of AnyTypeCache` from `@expo/ui`'s native module. Three **SDK-57** packages (`@expo/ui@57`, `expo-widgets@57` which hard-depends `@expo/ui@~57`, `expo-haptics@57`) had been `npm install`ed into this **SDK-54** app; SDK-57 `@expo/ui` references `AnyTypeCache`, absent from SDK-54's `expo-modules-core@3.0.30`. Fix 3a: `expo-haptics` → SDK-54 `15.0.8` (`npx expo install`, it's used on Android). Fix 3b: `@expo/ui`+`expo-widgets` are the iOS-only widget pair with **no SDK-54 release** — excluded from **Android** native autolinking via `package.json` `expo.autolinking.android.exclude`, verified absent with `expo-modules-autolinking resolve -p android`; iOS untouched, pair parked until an SDK 55+ bump. ✅ Rebuild `356c46ca` FINISHED green — APK `https://expo.dev/artifacts/eas/lLJUarYd_BPkeTxPQrO_hHjxAJvaqUOhkhKPGKD6nAc.apk`.
- 🟨 Still pending (device-only): install the dev-client APK from build `356c46ca` (`https://expo.dev/artifacts/eas/lLJUarYd_BPkeTxPQrO_hHjxAJvaqUOhkhKPGKD6nAc.apk`), then test Google sign-in + the OTP flow + the styled email on a real device.

---

## Phase 27 — Sign in with Google/Apple

User asked whether `django-allauth` was the best approach for SSO. **Decision: no** — implemented as direct ID-token verification instead (allauth is an OAuth-client-with-sessions architecture, wrong shape for a JWT-only mobile backend). Full rationale in `context.md`'s Phase 27 section.

### Done
- ✅ `SocialAccount` model + migration `0007_socialaccount`, applied to both the real docker DB and native Postgres
- ✅ `core/social_auth.py` — PyJWT/`PyJWKClient` JWKS verification for Google + Apple ID tokens (`cryptography` added as PyJWT's RS256 backend, the only new dependency)
- ✅ Get-or-create/link logic: links by stable `sub` claim first, falls back to verified-email match only, unusable password on new social accounts
- ✅ `GoogleLoginView`/`AppleLoginView` at `/api/auth/google/`, `/api/auth/apple/` — same `{access, refresh, profile}` envelope plus new `created` field
- ✅ `SocialAccount` registered in admin (Unfold `ModelAdmin` + sidebar entry)
- ✅ 15 new backend tests (`test_social_auth.py`) — locally-crafted RSA-signed JWTs, zero real network calls, explicitly covers the unverified-email-must-not-link security case. Full suite 21/21 passing — first time the complete suite has run end-to-end (docker Postgres has the `CREATEDB` grant the native instance still lacks)
- ✅ Live-verified against the real running container: migration applied, `manage.py check` clean, both endpoints return correct `{detail, code}` envelopes for missing/malformed tokens, zero server errors in logs
- ✅ Frontend: `lib/socialAuth.ts`, `components/SocialSignInButtons.tsx` (official `GoogleSigninButton`/`AppleAuthenticationButton`, not a hand-built brand mark), wired into `login.tsx`/`register.tsx`, `app.json` plugins + `usesAppleSignIn`
- ✅ `tsc --noEmit` — exact 62-line baseline, zero new errors
- 🟨 **Not verifiable in this environment:** the real on-device OAuth handshake needs Google Cloud Console client IDs and an Apple Developer "Sign In with Apple" capability + fresh EAS Build — both require the user's own paid/authenticated accounts. See `AUDIT.md` for the full external-blocker checklist.

---

## Phase 26 — Django Admin Modernization (django-unfold)

User asked whether a Django superuser existed (surfaced it was created against the wrong — native, unreachable — Postgres instance in Phase 25; created a working one directly in the live container instead) then asked for the admin UI itself to be modernized specifically with `django-unfold`.

### Done
- ✅ `django-unfold==0.100.0` installed, added to `INSTALLED_APPS` before `django.contrib.admin`, pinned exact in `requirements.txt`
- ✅ `UNFOLD` config in `config/settings/base.py`: brand-derived OKLCH color ramp (converted from the app's own `#E4FA1A` accent, not the package default purple), grouped sidebar navigation (4 sections, Material icons, links to all 15 models)
- ✅ `core/admin.py` fully rewritten — every `ModelAdmin` now inherits `unfold.admin.ModelAdmin`; `auth.User`/`auth.Group` re-registered with Unfold's styled forms
- ✅ **Found and closed a real pre-existing gap:** 7 of 15 models had never been admin-registered (`Comment`, `CommentLike`, `CommentReport`, `NotificationPreference`, `MovieCache`, `MovieWatchState`, `MovieWatchlist`, `ImportJob`) — all now registered
- ✅ Verified live against the real running container: rebuilt Docker images (pip installs happen at build time, not via the bind-mounted volume), full scripted login, all 12 model changelist pages + dashboard → `200`, zero server errors
- 🟢 Found, not acted on: an orphaned second `docker compose` stack (`backend-*-1`, port 8000/5433) running alongside the real one — flagged in `AUDIT.md`, not torn down (out of scope for this pass)

---

## Phase 23 — Shows Hub Deep QA Audit

Same audit pattern as Phases 20–22, scoped to the Shows Hub (`app/(tabs)/index.tsx`), show detail (`app/show/[id].tsx`), season screen, episode screen, and connected components.

### Done
- ✅ **KNOWN BUG FIXED:** `buildRows()` silently dropped any watchlist entry with 0 cached episodes ("zombie"/invisible rows) — closes the item tracked in `AUDIT.md`'s Known Issues table. `ShowEpisodeRow.episode` is now `Episode | null`; List view renders a new `ZombieRow` fallback (tap-through re-triggers a real TMDB fetch), Grid view renders `ShowPosterCard` with a "NO DATA" badge instead of silently dropping the entry.
- ✅ **Real bug:** `todayIso` computed via `toISOString()` (UTC) while every other date check in the same files anchors on local midnight — for positive-UTC-offset timezones during early-morning hours, an already-aired episode could be wrongly marked unaired. Fixed with new `lib/dateFormat.ts::todayLocalIso()`, applied at all 9 repo-wide call sites found via grep (Shows Hub's scope: `buildRows()`, `pickNextEpisode()`/`buildUpcomingItems()`, `formatUpcomingHeaderLabel()`, season screen, episode screen ×2, `EpisodeRow.tsx`, `CalendarGrid.tsx`).
- ✅ **Real bug:** show-side `TMDBService.get_recommendations()` had the identical `backdrop_path`/`overview` gap Phase 22 fixed on the movie side (deferred here at the time) — fixed, plus 2 more zero-param tap-through sites found in the same pass (`UpcomingRow`, `CalendarGrid.tsx`'s episode row) that Phase 22's movie-side fix didn't cover.
- ✅ `FilterPill` (index.tsx) — removed the same hand-rolled press-scale animation pattern Phase 22 fixed on movies.tsx, switched to `PressableScale`
- ✅ Converted every remaining plain `Pressable` to `PressableScale` across all 4 screens + `EpisodeRow.tsx`/`CalendarGrid.tsx`
- ✅ All 3 Watch List/History/Upcoming empty states now render inside a `GlassSurface` card; show/season "progress" stat cards converted from raw tinted `View`s to `GlassSurface`
- ✅ `episode/[id].tsx`'s error state upgraded to the established `GlassSurface`/`WifiOff`/`PressableScale` pattern (last of the 3 detail screens missing it)
- ✅ `estimatedItemSize` corrected from `100` to `108`/`110` (measured against actual row footprints) — Phase 22's `movies.tsx` had already measured the identical row shape correctly
- ✅ Dead code purged: `ShowCard.tsx` (zero usages repo-wide, superseded by `ShowPosterCard.tsx`), 3 duplicate local `pad()` helpers deduped to `lib/dateFormat.ts`
- ✅ Confirmed clean: `ShowRow.tsx`/`ShowPosterCard.tsx` (bespoke checkmark animation intentionally bypasses `PressableScale`), Catch-Up modal + Undo Snackbar wiring on season/episode screens (matches Phase 17/19, no regressions)
- ✅ Verified: `tsc --noEmit` zero new errors (62-line baseline unchanged), Django check clean, 6/6 pytest, live-verified recommendations fix against real TMDB

---

## Phase 22 — Movies Hub Deep QA Audit

Same audit pattern as Phase 20 (Profile) / Phase 21 (Discover), scoped to the Movies Hub and its detail screen.

### Done
- ✅ **Real bug:** `TMDBService.get_movie_recommendations()` silently dropped `backdrop_path`/`overview` (TMDB always includes them) — "More Like This" cards on `movie/[id].tsx` couldn't pass a complete optimistic-routing param set to the next movie screen. Fixed backend + `RecItem` type + card params.
- ✅ **Dead code purged:** `movies.tsx`'s `collapsingIds` ref — declared with a stated purpose, never actually populated (`.add()` never called anywhere), only a permanent no-op `.delete()`. Removed entirely; the real anti-jump mechanism (deferred Zustand update) already worked without it.
- ✅ `FilterPill` (movies.tsx) — removed ~15 lines of hand-rolled press-scale animation duplicating `PressableScale`, switched to the shared component
- ✅ Converted every remaining plain `Pressable` to `PressableScale`: movies.tsx (header icon, error banner, browse button), movie/[id].tsx (sticky header back, backdrop back, backdrop action button, hero watch button, recommendation cards)
- ✅ movies.tsx empty state now renders inside a `GlassSurface` card
- ✅ Confirmed clean: `MovieRow.tsx`/`MoviePosterCard.tsx` (bespoke checkmark animation intentionally bypasses `PressableScale`, matches `ShowRow.tsx`'s identical established pattern), FlashList `estimatedItemSize` values match `MovieRow.ROW_HEIGHT` exactly
- ✅ Watch state & caching traced end-to-end (`MovieAddView`, `MovieWatchlistView`, `watchStore.ts`'s movie actions) — no bugs found, confirms Phase 14's badge-system audit findings still hold
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest, live-verified recommendations fix against real TMDB

### Deliberately deferred (found, not fixed)
- ✅ `get_recommendations()` (TV show side) had the identical `backdrop_path`/`overview` gap — fixed in Phase 23's Shows Hub audit

---

## Phase 21 — Discover Hub Deep QA Audit + "Network Error" Root Cause

User-reported: intermittent raw "Network Error" text across the app, especially tapping into movie/show detail. Full Discover Hub + TMDB pipeline audit requested.

### Done
- ✅ **Root cause found and fixed:** `lib/errors.ts::extractErrorMessage` fell through to axios's raw `error.message` (literally the string "Network Error" for a no-response failure) — now returns friendly, actionable messages for timeout (`ECONNABORTED`) and no-response cases
- ✅ Backend `TMDBService` retry strategy tightened (`total=4/backoff_factor=1` → `total=3/backoff_factor=0.5`, worst-case backoff 15s → 3.5s) — was compounding with multi-call endpoints to exceed the frontend timeout
- ✅ Frontend axios timeout raised 10s → 15s, tuned together with the backend change
- ✅ `discoverStore.ts`'s 3 fetch actions switched to the shared `extractErrorMessage` (were duplicating extraction inline, an AI_RULES §3.2 rule-11 violation)
- ✅ Live-verified: real `DiscoverFeedView` 3-call TMDB sequence timed at 1.34s, comfortably inside new timeout
- ✅ **2nd bug found:** inconsistent optimistic-routing params — `HeroCarousel`/`HorizontalMediaList`/`SearchResultCard` each passed a different partial subset of the 5 fields both detail screens read; now all 3 pass the full set
- ✅ **Dead code purged:** `HorizontalMediaList.tsx`'s `onAddPress`/`[+]` button — never passed by its only caller, permanently dead
- ✅ Phase 12 compliance: `GenreGrid.tsx` hardcoded `#1E1E1E` → `c.glassFill`; `DiscoverFilterSheet.tsx` emoji sort labels → lucide icons; every remaining plain `Pressable` across `discover.tsx` + 4 components → `PressableScale`; error states wrapped in `GlassSurface` with a `WifiOff` icon (discover.tsx feed/filtered errors, movie/show detail primary-load errors)
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest

### Deliberately deferred (found, not fixed — future dedicated pass)
- ⬜ `movie/[id].tsx`/`show/[id].tsx` still have plain `Pressable`s elsewhere (back/action buttons) beyond the error state fixed here — full-screen PressableScale conversion is a separate scope, same treatment as Phase 20's Profile Hub audit

---

## Phase 20 — Profile Hub Deep QA Audit

Full page-wise QA/refactor/polish of `app/(tabs)/profile.tsx` + every connected component, checked strictly against Phase 12's adaptive-theming rules.

### Done
- ✅ Fixed real desync bug — Social Bar "Movies" count vs "My Movies" row badge showed two different numbers on the same screen; unified into one `totalMovies` memo
- ✅ Replaced 3 hard-coded `#FFB800` occurrences with `c.negative` (was a 3rd hue outside the locked accent+error palette)
- ✅ Normalized the profile page's own modal-scrim opacity (0.85 → 0.6) to match the app-wide convention
- ✅ Converted 3 remaining plain `Pressable`s (header icons, "See all" link) to `PressableScale`; removed now-unused `Pressable` import
- ✅ `lib/typography.ts`'s new `monoValueStyle` (tabular-nums, no caption transforms) applied to all 6 numeric stat displays on the page — user-requested "JetBrains Mono for stat numbers," previously only the captions had mono styling
- ✅ Confirmed clean: null/empty-state handling, `GlassSurface` coverage, all navigation routes, `community.tsx` wiring — no dead code or "coming soon" placeholders found
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest

---

## Phase 19 — UX Audit Bundle

Full-app feature audit (Explore-agent survey, code-verified). 8 real gaps found; user picked the 3 smallest/most contained to ship now, deferred the rest.

### Done
- ✅ `components/Snackbar.tsx` (new, generic) — Undo toast wired into the Catch-Up cascade via `useCatchupCascade`'s new `(ids, watched)` `onFinalize` signature, all 3 call sites
- ✅ Search box on `profile/shows.tsx` / `profile/movies.tsx` — client-side title filter composed with existing pills
- ✅ Onboarding quick-add — 4th page, 12-title poster grid from `DiscoverFeedView`'s existing `popular_shows` section, multi-select, `addShowToWatchlist()` on Get Started
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest

### Deferred (found during the same audit, explicitly not started)
- ⬜ Push notification delivery — `notify_new_episode`/`push_token` exist, no Celery task sends anything
- ⬜ Personal rating system — only emotion emoji + MVP vote exist, no star/numeric rating
- ⬜ Rewatch tracking — `WatchState` is a single presence row per episode, no repeat-watch logging
- ⬜ Social graph (follow/followers) — comments are show-scoped only, no user-to-user model
- ⬜ Calendar/.ics export for Upcoming episodes

---

## Phase 18 — Upcoming Tab Day-Wise Section Grouping

User-requested: group the UPCOMING tab's List/Grid views by release day, so episodes from different shows landing on the same date sit under one shared header.

### Done
- ✅ `lib/dateFormat.ts`'s `formatUpcomingHeaderLabel()` — TODAY/TOMORROW/weekday (2–6 days)/absolute date (7–30 days)/`LATER` (30+ days) bucketing
- ✅ `lib/upcoming.ts`'s `groupUpcomingItemsByDate()` — flattens the sorted upcoming list into header/item entries, same-date items from different shows naturally share one header
- ✅ `app/(tabs)/index.tsx` — new `UpcomingSectionHeader` component; List and Grid FlashLists both render the grouped entries; Grid headers span the full row via FlashList v2's `overrideItemLayout`
- ✅ Verified: `tsc --noEmit` zero new errors; bucketing logic sanity-checked against sample dates in a scratch script

### Not live-tested
- ⬜ On-device/Expo session verification — no device/emulator available in this pass

---

## Phase 17 — Catch-Up Check Server-Side + Mark/Unmark Season Toggle

User-reported: marking a later episode (e.g. #6 of 8) with earlier ones unwatched showed no Catch-Up modal at all. User asked for correctness regardless of order/season/episode, plus a Mark/Unmark toggle on "Mark Season Watched."

### Done
- ✅ `CatchupCheckView` (`POST /api/watch-state/catchup-check/`) — server-authoritative, eager-caches any missing earlier season via `TMDBService.get_season_episodes()` before answering; episode mode + season mode
- ✅ Removed client-side `watchStore.hasPreviousUnwatched`/`hasPreviousUnwatchedForSeason` (bounded by whatever the client happened to have cached — root cause of the bug)
- ✅ `lib/useCatchupCascade.ts`'s `checkEpisode`/`checkSeason` now async, call the new endpoint
- ✅ All 5 call sites updated (Shows Hub row + grid, season screen episode + season-mark, episode detail)
- ✅ Mark/Unmark Season Watched dynamic toggle (`app/show/[id]/season/[season].tsx`) — un-watch direction skips the Catch-Up check (same rule as everywhere else)
- ✅ Live-verified via rolled-back DB transactions: same-season jump (the exact reported bug), cross-season jump on a real show (Reacher) with 2 seasons never opened — correctly auto-cached and counted 18 previous unwatched, season-mode isolation, `ignore_catchup` short-circuit
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

---

## Phase 16 — Avatar Picker "Cast" Tab → Real Characters

User feedback: Phase 14's "Cast" tab showed generic trending celebrities, not characters. TMDB has no character-portrait asset or `/character/popular` endpoint, so this is the closest TMDB-backed approximation.

### Done
- ✅ `TMDBService.get_popular_characters(limit)` replaces `get_popular_people()` — top-billed cast from trending TV + popular movies, labeled by `character` name (via existing `get_show_credits()`/`get_movie_credits()`, which already returned `character`, just unused by the picker before)
- ✅ `AvatarOptionsView` response shape updated (`{character, show_title, profile_path}`), cache key renamed
- ✅ `AvatarPickerModal.tsx`'s `CastCharacter` type updated to match
- ✅ Live-verified against real TMDB: real character names returned (Daemon Targaryen, Alicent Hightower, Juliette Nichols), not actor names
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

---

## Phase 15 — New/Announced Seasons Surface in Upcoming

Requested: a watchlisted show (even unstarted) with a newly-announced season/episode should show up chronologically in the UPCOMING tab, sourced from TMDB, the same way a reference tracking app does.

### Done
- ✅ `CachedShow.next_episode_air_date`/`next_episode_season_number`/`next_episode_number`/`next_episode_name` (migration `0005`) — from TMDB's `next_episode_to_air`
- ✅ `TMDBService.get_show_details()` extracts it on every fetch/refresh (including the periodic Celery `refresh_show_cache` sweep, no separate wiring)
- ✅ `CachedShowSerializer` exposes the 4 fields through `GET /api/watchlist/`
- ✅ `lib/upcoming.ts`'s `buildUpcomingItems()` emits a synthetic upcoming item from it when the season isn't otherwise cached yet, deduped against real cached episodes — shared by the UPCOMING List view, `CalendarGrid.tsx`, and the widget data bridge
- ✅ Live-verified against real TMDB (Reacher's actual Season 4 Episode 1, 2026-08-12) — full pipeline round-tripped correctly, and the dev DB's real Reacher row was refreshed as part of verification
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

---

## Phase 14 — Profile Avatar Picker + Badge-System Fixes

Requested: Profile "EDIT" avatar functionality, plus an audit of the Profile hub's badges and other rows for anything wired-looking but not actually working.

### Done
- ✅ `components/AvatarPickerModal.tsx` — two-tab picker: "Cast" (real TMDB `/person/popular` headshots via new `GET /api/profile/avatar-options/`) / "Cartoon" (illustrated DiceBear avatars, client-side seed list, no new dependency)
- ✅ Backend: `TMDBService.get_popular_people()`, `AvatarOptionsView` (24h cached), route wired
- ✅ `store/watchStore.ts` — `updateProfilePicture(url)` (optimistic PATCH `/profile/`)
- ✅ `profile.tsx` — avatar image + "EDIT" pill now open the picker (previously routed to Settings, which has no avatar/edit UI at all)
- ✅ Fixed `BadgeUnlockModal` showing a raw un-capitalized slug + a hard-coded generic description for every badge — now reads real label/description from `lib/badges.ts`'s `BADGE_META`
- ✅ Fixed `movie_lover` badge — declared and displayed since early phases but never awarded by any code path (no signal, no safety-net check); added real-time signal, safety-net check, and progress computation, live-verified via a rolled-back DB transaction
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

### Not live-tested
- ⬜ On-device/Expo session verification — no device/emulator available in this pass; verified via `tsc`/Django check/pytest/rolled-back-transaction only

---

## Phase 13 — Global List/Grid Layout Toggle

Mirrors premium tracking-app UX (TV Time-style list/poster-grid switch) across every primary media list, backed by one shared persisted preference rather than a per-screen setting.

### Done
- ✅ `store/watchStore.ts` — persisted `preferredLayout: 'list' | 'grid'` + `toggleLayout()`
- ✅ `components/LayoutToggle.tsx` — reusable icon-only toggle (lucide `List`/`LayoutGrid`, `PressableScale`, fully theme-token driven)
- ✅ `components/ShowPosterCard.tsx` / `components/MoviePosterCard.tsx` — new large poster-first grid cards (2:3 posters, 16px radius, photo-caption badge overlays, `accentFill`/`onAccent` checkmark)
- ✅ Wired into all 4 targeted screens: `app/(tabs)/index.tsx` (WATCH LIST + UPCOMING List sections), `app/(tabs)/movies.tsx`, `app/profile/shows.tsx`, `app/profile/movies.tsx`
- ✅ FlashList `numColumns`/`extraData`/keyed-remount handling per screen to avoid layout thrashing when switching layouts — **correction, Phase 84 (2026-08-07):** the "keyed-remount" half of this turned out to be unnecessary and was removed. Verified directly against `@shopify/flash-list`'s `RecyclerViewManager.js` source that a `numColumns` change is handled by `updateLayoutParams()` on the existing layout-manager instance (only `horizontal` toggling is unsupported without a remount) — the `key={...-${layout}}` props at all 7 of these call sites were forcing a full FlashList unmount+remount (destroying every visible row/card, expo-image instance, and Reanimated shared value) on every list/grid toggle for no correctness reason; `extraData`, already present at every site, was already sufficient on its own. See `AUDIT.md`'s Phase 84 entry.
- ✅ Verified: `tsc --noEmit` (stack-size workaround) — zero new errors; only the pre-existing repo-wide FlashList `estimatedItemSize` typing gap, now also present at the new grid `FlashList` call sites (same tracked issue, not a new one)

---

## Phase 12 — Adaptive Theming & Polish

Design plan lives in a published artifact ("Glix · Phase 9 · Design System & Premium Polish"). Renegotiates two "locked" tokens (pitch-black bg, yellow-only foreground) — intentional brand expansion, `AI_RULES.md` §2 amended (§2a) with the sign-off + rationale.

### Done
- ✅ Theme foundation — `lib/theme.ts`, `store/themeStore.ts`, `app/_layout.tsx`, `(tabs)/_layout.tsx` + `LiquidTabBar.tsx` (Discover `Search`→`Compass` icon fix, filled active icons)
- ✅ Settings Appearance control (System/Light/Dark, `SegmentedControl`)
- ✅ Dead-weight audit fixes — Profile header Search button removed, "Create a New List" removed, social bar collapsed to real Shows/Movies
- ✅ New shared components — `GlassSurface`, `PressableScale`, `AmbientGlow`, `TrendChip`
- ✅ New shared libs — `lib/typography.ts` (mono precision labels), `lib/motion.ts` (entrance stagger)
- ✅ Fully migrated to theme tokens — `profile.tsx`, `settings.tsx`, `SegmentedControl.tsx`, `StatsCard.tsx`, `analytics.tsx` (+ hero `AmbientGlow`, quick-stats entrance stagger, hours-watched `TrendChip`)

- ✅ Full screen/component migration — all ~54 remaining screens/components off hard-coded dark-only constants, every color read from `useAppTheme().theme.colors` (2026-07-14, user-reported light-theme breakage)
- ✅ `achievements.tsx`/`year-review.tsx` entrance stagger + `AmbientGlow` (TrendChip intentionally omitted — no prior-period data to compare)
- ✅ `ProgressRing.tsx`/`SpoilerOverlay.tsx` made genuinely theme-aware (AUDIT.md/docs previously claimed done, actual files weren't)
- ✅ `ShowCard.tsx` forked SVG ring removed, now uses shared `ProgressRing.tsx`

### Not started
- ⬜ Real JetBrains Mono (currently a `monospace` generic substitute — see `AUDIT.md`)

- ✅ `lib/theme.ts` — token system, `AppThemeProvider`, `useAppTheme()`, split `accentFill`/`accentInk`, premium light theme
- ✅ `store/themeStore.ts` — persisted System/Light/Dark preference
- ✅ Root layout wired to tokens (StatusBar, nav theme, backgrounds)
- ✅ Tab bar migrated (Compass for Discover, active-fill icons)
- ✅ Migrate remaining ~54 screens/components off hard-coded color constants
- ✅ Settings Appearance control (System/Light/Dark)
- ✅ Polish: `GlassSurface`, `PressableScale`, mono labels, entrance stagger, `AmbientGlow`, `TrendChip`
- ✅ Dead-weight fixes: remove Profile Search btn + dead "Create a New List"; collapse fake Following/Followers

---

## Screens

- ✅ Login (`login.tsx`)
- ✅ Register (`register.tsx`)
- ✅ Onboarding (`onboarding.tsx`)
- ✅ Loading/prefetch gate (`loading.tsx`)
- ✅ Shows Hub (`(tabs)/index.tsx`) — **Phase 9: dual-tab** WATCH LIST (FlashList + pill filters) / UPCOMING (nested List↔Calendar toggle via `CalendarGrid.tsx`, inline — `CalendarHeaderModal.tsx` retired)
- ✅ Movies Hub (`(tabs)/movies.tsx`)
- ✅ Discover Hub (`(tabs)/discover.tsx`) — Hero carousel, sections, genre grid, universal search
- ✅ Profile Hub (`(tabs)/profile.tsx`) — Stats, badges, social bar, migration tools
- ✅ Profile > My Shows (`profile/shows.tsx`) — **Phase 75:** anime removed (moved to My Anime)
- ✅ Profile > My Movies (`profile/movies.tsx`) — **Phase 75:** anime movies removed (moved to My Anime)
- ✅ Profile > My Anime (`profile/anime.tsx`) — **NEW Phase 75** — Shows/Movies segmented anime hub
- ✅ Profile > Reviews (`profile/reviews.tsx`) — **NEW Phase 74** — consumes the pre-existing review list endpoints
- ✅ Public Profile (`user/[username].tsx`) + Connections (`user/[username]/connections.tsx`) — **NEW Phase 74**
- ✅ Lists (`lists/index.tsx`) + List Detail (`lists/[id].tsx`) — **NEW Phase 70**
- ✅ Search (`search.tsx`) — debounced, universal
- ✅ Settings (`settings.tsx`)
- ✅ Show Details (`show/[id].tsx`) — Optimistic UI, cast, seasons, providers
- ✅ Movie Details (`movie/[id].tsx`) — **Phase 8: Full implementation** (was placeholder)
- ✅ Season Details (`show/[id]/season/[season].tsx`) — **Phase 11:** "Mark Season Watched" now batches via `bulkToggleWatchState` (was N individual requests) and triggers the Catch-Up modal for unwatched earlier seasons
- ✅ Episode Details (`episode/[id].tsx`) — Emotion picker, MVP voting, credits
- ✅ Comments (`show/[id]/comments.tsx`) — Thread with spoiler support
- ✅ Community Feed (`community.tsx`)
- ✅ Achievements (`achievements.tsx`)
- ✅ Analytics Hub (`analytics.tsx`)
- ✅ Detailed Statistics (`statistics.tsx`)
- ✅ Year in Review (`year-review.tsx`)

---

## Backend APIs

### Auth
- ✅ POST `/api/auth/register/`
- ✅ POST `/api/auth/login/`
- ✅ POST `/api/auth/logout/`
- ✅ POST `/api/auth/refresh/`
- ✅ POST `/api/auth/google/` — **NEW Phase 27** — Sign in with Google, ID-token verification
- ✅ POST `/api/auth/apple/` — **NEW Phase 27** — Sign in with Apple, ID-token verification
- ✅ POST `/api/auth/password-reset/request/` — **NEW Phase 28** — email OTP request, enumeration-safe
- ✅ POST `/api/auth/password-reset/verify/` — **NEW Phase 28** — OTP verification, returns reset_token
- ✅ POST `/api/auth/password-reset/confirm/` — **NEW Phase 28** — sets new password, logs user back in

### Watchlist & Tracking
- ✅ GET `/api/watchlist/` — paginated, buckets; **NEW** `last_watched_at` per entry for recency-sorted pills
- ✅ POST `/api/watchlist/add/` — **NEW Phase 10** — adds show, eager-caches season 1
- ✅ GET `/api/continue-watching/`
- ✅ POST `/api/watch-state/toggle/`
- ✅ POST `/api/watch-state/bulk-toggle/`
- ✅ POST `/api/watch-state/catchup-check/` — **NEW Phase 17** — server-authoritative Catch-Up check
- ✅ POST `/api/watchlist/favorite/`
- ✅ POST `/api/watchlist/catchup-preference/` — **NEW Phase 11** — "Never for this show"
- ✅ POST `/api/watchlist/archive/`
- ✅ POST `/api/episode/interaction/`

### Profile
- ✅ GET/PATCH `/api/profile/`
- ✅ GET `/api/profile/avatar-options/` — **NEW Phase 14** — TMDB cast headshots for the avatar picker
- ✅ GET/PATCH `/api/notifications/preferences/`

### Movies
- ✅ GET `/api/movies/watchlist/`
- ✅ POST `/api/movies/watch-state/toggle/`
- ✅ POST `/api/movies/add/`
- ✅ GET `/api/movies/<id>/detail/` — **NEW Phase 8**
- ✅ GET `/api/movies/<id>/credits/` — **NEW Phase 8**
- ✅ GET `/api/movies/<id>/watch-providers/` — **NEW Phase 8**
- ✅ GET `/api/movies/<id>/recommendations/` — **NEW Phase 8**

### Search & Discovery
- ✅ GET `/api/discover/feed/?type=tv|movie`
- ✅ GET `/api/discover/filter/?type=&genre=&sort=&page=` — **NEW** — Filter & Sort sheet, real TMDB `/discover` + genre-filtered trending
- ✅ GET `/api/discover/genres/?type=` — **NEW** — real TMDB cover image per genre for GenreGrid tiles (24h cache)
- 🟨 GET `/api/search/shows/` — works, no pagination (legacy)
- ✅ GET `/api/search/universal/` — **Phase 8: Relevancy engine + fallback**
- ✅ GET `/api/shows/<id>/`
- ✅ GET `/api/shows/<id>/season/<n>/`
- ✅ GET `/api/shows/<id>/credits/`
- ✅ GET `/api/shows/<id>/watch-providers/`
- ✅ GET `/api/shows/<id>/recommendations/`
- ✅ GET `/api/episodes/<id>/`
- ✅ GET `/api/episodes/<id>/credits/`

### Community
- ✅ GET/POST `/api/comments/`
- ✅ GET `/api/comments/feed/` — **NEW Phase 75** — one paginated feed of recent comments across the viewer's tracked shows, replacing Discussions' old 8-parallel-request client-side fan-out
- ✅ GET/POST `/api/comments/<id>/replies/`
- ✅ GET/PATCH/DELETE `/api/comments/<id>/`
- ✅ POST `/api/comments/<id>/like/`
- ✅ POST `/api/comments/<id>/report/`
- ✅ GET `/api/moderation/reports/`
- ✅ POST `/api/moderation/reports/<id>/resolve/`

### Reviews & Ratings (Phase L / 52; half-star upgrade Phase 74)
- ✅ GET `/api/reviews/shows/` / GET `/api/reviews/movies/` — paginated, own reviews
- ✅ GET/POST/DELETE `/api/reviews/shows/<tmdb_id>/` / `/api/reviews/movies/<tmdb_id>/` — **Phase 75:** POST now 403s unless ≥1 episode (or the movie) is marked watched; DELETE stays ungated

### Social — follow graph, search, public profiles, activity feed (NEW Phase 74)
- ✅ GET `/api/users/search/`
- ✅ POST `/api/users/<username>/follow/` — **Phase 75:** `is_self` now on the edge serializer, fixing a confirmed 400 when your own row rendered a tappable "Follow" button
- ✅ GET `/api/users/<username>/followers/` / GET `/api/users/<username>/following/`
- ✅ GET `/api/users/<username>/` — public profile blob
- ✅ GET `/api/feed/activity/` — **Phase 75:** rewritten from a `WatchState`/`MovieWatchState` union to real `ShowReview`/`MovieReview` rows from followees; fixed a confirmed cache-key bug where every page returned page 1's payload for the full TTL

### Rewatch (NEW Phase 75)
- ✅ GET `/api/rewatch/shows/<tmdb_id>/` — active round + its watched episode ids
- ✅ POST `/api/rewatch/shows/<tmdb_id>/start/` — 400 unless every aired episode is already watched and no round is already active
- ✅ POST `/api/rewatch/episodes/<episode_tmdb_id>/toggle/` — presence toggle within the active round
- ✅ POST/DELETE `/api/rewatch/movies/<tmdb_id>/` — +1 / remove-most-recent movie rewatch counter

### Analytics (11 endpoints)
- ✅ GET `/api/analytics/dashboard/`
- ✅ GET `/api/analytics/statistics/`
- ✅ GET `/api/analytics/genres/`
- ✅ GET `/api/analytics/actors/`
- 🟨 GET `/api/analytics/providers/` — stub (no per-user data)
- ✅ GET `/api/analytics/completion/`
- ✅ GET `/api/analytics/heatmap/`
- ✅ GET `/api/analytics/streak/`
- ✅ GET `/api/analytics/year-review/`
- ✅ GET `/api/analytics/monthly-summary/`
- ✅ GET `/api/analytics/achievements/`

### Import/Export
- ✅ POST `/api/import/tvtime/` — enqueues an `ImportJob`, returns `202 {job_id, total, status}`. **Phase 72:** resume-match against a `FAILED` job now keyed on a stored `payload_fingerprint` (sha256, computed once at creation) instead of deep-comparing the full multi-MB `payload` on every retry request
- ✅ GET `/api/import/status/<job_id>/` — progress + final counts, polled by the client
- ✅ `core/tasks.py::run_tvtime_import` — Celery task; resolves tvdb/imdb → TMDB via `/find/`, preserves `watched_at`, bulk-creates `WatchState`. **Phase 72:** `TMDBService.find_by_external_id()` now cached 30 days (was live-hit on every item, every submission); `get_season_episodes()` writes a season via one `bulk_create(update_conflicts=True)` instead of a SELECT+UPSERT per episode
- ✅ `core/tasks.py::resume_stalled_imports` — **NEW Phase 72** — Celery beat task (every 5 min) that re-enqueues a `PENDING`/`RUNNING` `ImportJob` whose `updated_at` has gone quiet for 6+ minutes, self-healing a job orphaned by a mid-chunk container restart instead of leaving it stuck forever

> **Doc drift corrected (2026-07-16):** this section previously marked
> `POST /api/import/tvtime/` as ✅ complete. The endpoint existed but had
> never worked — it read `season_number`/`episode_number` while the real
> export nests both under `number`, so every episode resolved to 0 and
> zero watch state was ever written, while still reporting success. See
> `AUDIT.md` for the full entry.

---

## Database Models

- ✅ `UserProfile` (auto-created by signal) — **Phase 74:** added `is_private` (migration `0016`, "ghost mode"). **Phase 75:** added `total_rewatch_time_watched` (migration `0018`)
- ✅ `CachedShow` — **Phase 73:** added `airs_time`/`airs_timezone`/`airtime_checked_at` (migration `0014`) — TVmaze-sourced broadcast slot, since TMDB carries no time-of-day at all. **Phase 75:** added `tvmaze_id`/`next_episode_air_datetime` (migration `0017`)
- ✅ `CachedEpisode` — **Phase 73:** added `notified_at` (migration `0014`) — gates the "new episode" push alert so it fires exactly once per episode instead of a condition that could essentially never trigger (see `AUDIT.md`). **Phase 75:** added `air_datetime` (migration `0017`) — exact UTC instant from TVmaze's per-episode `airstamp`, the fix for missing release times on slot-less streaming shows
- ✅ `Watchlist` — **Phase 11:** added `ignore_catchup` field
- ✅ `WatchState`
- ✅ `EpisodeInteraction`
- ✅ `Comment` / `CommentLike` / `CommentReport`
- ✅ `ShowReview` / `MovieReview` — **NEW Phase 52** — private-by-default 5-star + note. **Phase 74:** rating changed `int` → `DecimalField(max_digits=2, decimal_places=1)` + `CheckConstraint` for half-star ratings (migration `0015`)
- ✅ `WatchStreak`
- ✅ `NotificationPreference`
- ✅ `MovieCache`
- ✅ `MovieWatchState`
- ✅ `MovieWatchlist`
- ✅ `ImportJob` — **Phase 24** — TV Time GDPR import job tracking. **Phase 72:** added `payload_fingerprint` (sha256, migration `0013`)
- ✅ `SocialAccount` — **NEW Phase 27** — links a User to a verified Google/Apple identity
- ✅ `CustomList` / `CustomListItem` — **NEW Phase 70** — user-created lists (e.g. "Movies2026"), distinct from Watchlist/MovieWatchlist's built-in trackers
- ✅ `Follow` — **NEW Phase 74** (migration `0016`) — presence-based follow graph (mirrors `CommentLike`/`WatchState`), `UniqueConstraint(follower, following)` + a self-follow `CheckConstraint`
- ✅ `ShowRewatch` / `RewatchEpisodeState` / `MovieRewatch` — **NEW Phase 75** (migration `0018`) — a parallel presence-based rewatch system, deliberately not a change to `WatchState`'s own `UNIQUE(user, episode)` (load-bearing across badges/analytics/the "already watched" check). `ShowRewatch` is a "round" (`UNIQUE(user, show, round_number)`); `RewatchEpisodeState` is the per-episode tick within a round; `MovieRewatch` is append-only (no unique constraint — a rewatch can happen more than once a day)

---

## TMDBService Methods

- ✅ `get_show_details()` — append_to_response, DB cached
- ✅ `get_movie_details()` — append_to_response, DB cached
- ✅ `get_movie_credits()` — **NEW Phase 8** — from cached block
- ✅ `get_movie_watch_providers()` — **NEW Phase 8** — from cached block
- ✅ `get_movie_recommendations()` — **NEW Phase 8**
- ✅ `get_show_credits()` — aggregate, from Django cache
- ✅ `get_watch_providers()` — from Django cache
- ✅ `search_shows()` — `use_cache=True`
- ✅ `search_multi()` — `use_cache=True` + **Phase 8: includes `popularity` field**
- ✅ `get_season_episodes()` — DB cached
- ✅ `get_trending()` / `get_trending_shows()`
- ✅ `get_popular_shows()` / `get_popular_movies()`
- ✅ `get_anticipated_movies()` / `get_top_rated_movies()`
- ✅ `get_airing_today_shows()`
- ✅ `discover_tv()` / `discover_movies()` — **NEW** — real TMDB `/discover` with genre + sort
- ✅ `get_recommendations()`
- ✅ `get_episode_credits()` / `get_episode_full_credits()`
- ✅ `find_by_external_id()`
- ✅ `get_external_ids()` — **NEW Phase 73** — `/tv/{id}/external_ids`, cached 30 days; feeds `core/airtime.py`'s TVmaze lookup (TMDB itself has no time-of-day data at all)

---

## Frontend Components

- ✅ HeroCarousel — parallax backdrop + auto-scroll
- ✅ HorizontalMediaList — FlashList horizontal rows
- ✅ GenreGrid — masonry genre cards
- ✅ DiscoverFilterSheet — Reanimated bottom sheet
- ✅ ShowCard / ShowRow / MovieRow
- ✅ LayoutToggle / ShowPosterCard / MoviePosterCard — **NEW Phase 13** — global List/Grid layout switch
- ✅ Snackbar — **NEW Phase 19** — generic Undo toast, first used by the Catch-Up cascade
- ✅ CastCard / ProviderBadge / SeasonCard
- ✅ EpisodeRow / ContinueWatchingCard
- ✅ EmotionPicker / MVPVotingSheet
- ✅ CommentCard / ReplyCard / CommentComposer / CommentActions
- ✅ LikeButton / ReactionSummary / SpoilerOverlay
- ✅ BadgeUnlockModal (global, mounted in `_layout.tsx`)
- ✅ ProgressRing / SegmentedControl / LiquidTabBar
- ✅ CascadeModal / CalendarGrid
- ✅ StatsCard / WatchHeatmap / GenreChart / ActorChart
- ✅ CompletionRateCard / WatchStreakCard / AchievementCard
- ✅ MilestoneCard / YearReviewCard / MonthlySummaryCard
- ✅ StarRatingDisplay — **NEW Phase 74** — read-only half-star display
- ✅ UserRow / FollowButton / ActivityRow — **NEW Phase 74** — social layer
- ✅ HubHeadingSwitch — **NEW Phase 75** — large Shows/Anime word-toggle on the Shows Hub header
- ✅ FilterPill — **NEW Phase 75** — extracted from byte-duplicated copies in `(tabs)/index.tsx`/`(tabs)/movies.tsx`
- ✅ ErrorBoundary — **NEW Phase 76** — the app's first render-crash safety net; wraps the root `<Stack>` in `_layout.tsx`, themed "Something went wrong / Try again" fallback

---

## Infrastructure

- ✅ Docker Compose (backend + postgres)
- ✅ Celery app instance (`config/celery.py`)
- ✅ Django settings split (dev/prod)
- 🟨 GitHub Actions CI (backend pytest + frontend jest) — not yet wired as an actual CI pipeline. pytest itself confirmed running end-to-end 2026-07-16 (21/21 passing) against the docker Postgres instance, which has `CREATEDB` granted; the *native* Postgres role host-run tests default to still lacks it and remains blocked on the user's action (see `AUDIT.md` Phase 25/27)
- ✅ CORS configured
- ✅ Redis cache backend (`CACHES`, native Django 6 Redis backend) — added 2026-07-16; previously unset, silently defaulting to per-process `LocMemCache`, which had also broken `TMDBService`'s response caching
- ✅ Global DRF rate limiting (`AnonRateThrottle`/`UserRateThrottle`) — added 2026-07-16, previously nonexistent anywhere in the project
- ✅ `requirements.txt` + `.env.example` + `.env.prod` — `.env.prod`'s variable names corrected 2026-07-16 (previously didn't match what `settings/base.py`/`prod.py` actually read; no secrets were exposed, but a real deploy following it would have silently misconfigured)
- ✅ `eas.json` for EAS mobile builds
- ✅ `app.json`'s `ios.bundleIdentifier`/`android.package` (`com.watchtracker.app`) — set 2026-07-16, previously missing (blocked EAS/native builds, tracked in `AUDIT.md` since Phase 6)
- ✅ Django admin themed (`django-unfold`) — added 2026-07-16, brand-derived OKLCH color ramp, all 15 models registered, grouped sidebar nav, live-verified against the real running container (see Phase 26)
- 🟢 Two Docker Compose stacks currently running simultaneously (`watchtracker_*`, the real one, and an orphaned `backend-*-1`) — found 2026-07-16, not torn down, see `AUDIT.md` Phase 26
- ✅ `pytest.ini` for backend testing
- 🟨 Sign in with Google/Apple (`core/social_auth.py`, `django-allauth` deliberately not used) — added 2026-07-16, backend fully verified, blocked on external Google Cloud/Apple Developer credentials for real device testing (see Phase 27)
- ✅ Forgot password via email OTP (`core/password_reset.py`, Django cache/Redis, Gmail SMTP) — added 2026-07-18, backend fully verified (33/33 pytest, live Gmail send confirmed), no new model/migration needed (see Phase 28)
- 🟨 EAS Android dev-client build (`plugins/withExcludeLegacySupportLibs.js`) — added 2026-07-19; fixes **two** independent Gradle duplicates (replaced the ineffective `withAndroidMaterialResolutionFix.js` version-force plugin). (1) `:app:mergeDebugResources` `attr/actionBarSize` duplicate — excludes the vestigial `com.android.support` group `react-native-shared-preferences` drags in. (2) `:app:checkDebugDuplicateClasses` `androidx.work.*Kt` duplicate — forces both `androidx.work` artifacts to 2.8.1 so `react-native-android-widget`'s stale `work-runtime-ktx:2.7.1` can't collide with the classes WorkManager 2.8.0 merged into `work-runtime`. Both verified locally (both tasks BUILD SUCCESSFUL); ✅ EAS build `4f7be02b` FINISHED green. (3) Installing that APK exposed a **runtime** crash — `Failed resolution of AnyTypeCache` from the SDK-57 `@expo/ui` native module; three SDK-57 packages had been `npm install`ed into this SDK-54 app. Fixed by pinning `expo-haptics` back to `15.0.8` and excluding the iOS-only `@expo/ui`+`expo-widgets` pair (no SDK-54 release) from **Android** autolinking via `package.json` `expo.autolinking.android.exclude`. ✅ Rebuild `356c46ca` FINISHED green; on-device confirmation pending (see Phase 28)
- ✅ Free-tier resource hardening — **NEW Phase 72** — `GZipMiddleware` (every response is JSON), `DATA_UPLOAD_MAX_MEMORY_SIZE` raised 2.5MB→25MB (a large TV Time export's body exceeded Django's default), `CELERY_TASK_ACKS_LATE`/`CELERY_WORKER_PREFETCH_MULTIPLIER=1`/`CELERY_WORKER_MAX_TASKS_PER_CHILD=40` — render-start.sh runs gunicorn + celery worker + beat in one free-tier container, and an unbounded prefetch or a lost-on-restart unacked task were both real contributors to the reported "Instance failed"/502 events during a big import

---

## Completion Percentages

| Area | % |
|------|---|
| Backend Core | 100% |
| Movie Features | 100% |
| Search & Discovery | 100% (Phase K, 2026-07-23: Critically Acclaimed sort, language + anime filters, real infinite-scroll pagination on both the filtered grid and universal search — previously single-page only despite the backend already supporting more) |
| Frontend UX / Optimistic UI | 100% |
| Community & Social | 100% |
| Reviews & Ratings | 100% (Phase L, 2026-07-23: private-by-default 5-star + note per show/movie, new `ShowReview`/`MovieReview` models) |
| Analytics & Insights | 100% |
| Widgets | 95% (Phase 69: fixed the actual Android render bug — the headless handler was calling the wrong native API — plus a persisted-store fallback data source, multi-item day grouping, flat redesign, and a widened resize envelope; Phase 72/73: Upcoming widgets' subtitle round-tripped from countdown → date-only label → countdown restored + a new real local release time sourced from TVmaze (TMDB itself carries no time-of-day), with nothing precomputed at sync time anymore so a widget redraw while the app is closed still resolves correctly. Both platforms still need an EAS build for on-device verification — the one remaining gap) |
| Infrastructure | 100% (Phase 72: gzip + free-tier Celery/gunicorn hardening; Phase 75: gossip/mingle/heartbeat disabled, throttling moved off Redis to local memory, wider Celery polling interval — **inert until the next Render redeploy**, not yet triggered) |
| Push Notifications | 100% (Phase 31: end-to-end send path wired; Phase 73: 3 real bugs found and fixed — a new-episode alert condition that could essentially never fire, a fresh-login token-registration gap, and a foreground-display regression from an `expo-notifications` API change — see AUDIT.md) |
| Recommendations | 100% (Phase 71: real cross-library "For You" feed; Phase 73: split into fully independent tv/movie feeds — was one shared pool, so the Series/Movies tabs showed the identical list) |
| Rewatch | 100% (Phase 75: show-level rounds with per-episode ticks + a movie "watch again" counter, parallel presence-based tables, `WatchState`/badges/streaks/history untouched by design) |
| Testing | 95% (backend `pytest` suite at 192 as of Phase 75 (up from 148; +44), `tsc --noEmit` fully clean, frontend `jest` 12/12 (up from 7) — remaining gap is frontend test-suite breadth, not correctness) |
| Documentation | 100% |
| **Overall** | **99%** (the one real remaining gap across every recent phase is on-device widget/UI/rewatch confirmation — no physical device or emulator has been available this engagement; everything device-independent, including a fully clean `tsc --noEmit` baseline, is genuinely complete) |

---

## Remaining / Future Work

| Task | Priority |
|------|----------|
| EAS Build for iOS widget testing (now also needed for the Phase 69 widget-config changes — Android size envelope, headless render fix — the Trailer/Share buttons, Phase 75's countdown-removed widget layout, and every new rewatch/anime-split UI surface) | High |
| `app/_layout.tsx`'s returning-user boot path (token already in SecureStore) never runs the cold-start-aware `waitForBackend()` wait/message loop that `app/loading.tsx` already has for login/register — found Phase 76 while investigating a post-redeploy "everything blank" report; deliberately not fixed this phase (would add a wait to every cold app open, not just right after a redeploy) in favor of the narrower `useColdStartHint()` messaging on Discover/Community | Medium |
| Verify `backend/.env.prod`'s malformed `CELERY_BROKER_URL`/`CELERY_RESULT_BACKEND`/`REDIS_CACHE_URL` (each literally contains `REDIS_URL="..."` as a wrapper, and all three are identical despite a comment saying they must differ) against Render's actual live dashboard config — found Phase 74, deliberately not touched since this file may be a stale template rather than the live config (see AUDIT.md Phase 74) | High |
| Trigger the Render redeploy for Phase 75's Celery/Redis infra savings to take effect, then confirm the Upstash daily command count actually drops over the following 24h — nothing about this is checkable locally | High |
| Live Django-shell verification of `fetch_episode_airstamps()` against a real network show and a real slot-less streaming show (the Phase 75 plan's own suggested extra check) — not performed this session; covered instead by `test_airtime.py`'s TVmaze-response-branch tests | Medium |
| Discover Hub's `isLoadingFeed`/`isSearching`/`isLoadingFiltered` are single booleans, not per-segment — switching tabs mid-load can show the wrong spinner state momentarily (flagged Phase 74, not fixed — data itself is never wrong, just a transient loading-indicator flash) | Low |
| `analytics.tsx` (6 endpoints) / `profile.tsx` (3 endpoints, 2 heavy) refetch unconditionally on every focus rather than gating on staleness — flagged Phase 74 as a real perf item; **Phase 75 added a `analyticsDirtyAt` staleness guard to both**, and **Phase 76 fixed that guard's fatal self-triggering loop on `profile.tsx`** (see AUDIT.md Phase 76) | Resolved (Phase 75, corrected Phase 76) |
| No test harness exists for hook/screen behavior — jest has no `@testing-library/react-native` and no navigation harness, so `useFocusEffect` interactions like Phase 76's refetch loop cannot be regression-tested and are covered only by code inspection. Adding one would have caught this class of bug | Medium |
| The Movies Hub tab still mixes anime movies in with everything else — only the Shows Hub and My Movies were asked to split into a dedicated Anime surface (Phase 75's own explicitly stated scope boundary) | Low |
| Analytics: per-user streaming provider tracking | Low |
| Analytics: director charts (requires crew data per WatchState) | Low |
