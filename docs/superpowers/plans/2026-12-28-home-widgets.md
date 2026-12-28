# Home screen widgets implementation plan

> **For agentic workers:** use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** a polished Airing soon widget and a new Movie watchlist widget on Android, both in light and dark.

**Architecture:** Airing soon changes only in its drawing file. The movie widget has its own drawing file,
saved data and refresh, reached by one early branch in the background task and one store listener.

**Tech stack:** react-native-android-widget 0.21.0, Zustand, AsyncStorage. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-28-home-widgets-design.md`

## Global constraints
- Airing soon keeps its episodes, order, days left, times, tap targets, limits and messages.
- Next up, the iPhone widgets, the server and the two existing `app.json` entries are not edited.
- A movie failure never reaches the other widgets, and the other way round.
- Nothing is committed, pushed, built or deployed.

## Review focus
1. Saved data from an older version, without episode names: rows read as today (Task 1).
2. Sign-out while a movie refresh is running: private titles must not come back (Task 2).
3. A movie with no poster, length, year, genre or rating: no "0", no "null" (Task 3).
4. A very long title, and a widget at its narrowest (Tasks 1, 3).
5. More than 25 rows: drawn once, not twice (Task 1).

### Task 1: Airing soon
**Files:** create `widgets/android/theme.ts`, `__tests__/upcomingWidgetFacts.test.tsx`; edit
`widgets/android/UpcomingWidget.tsx`, `lib/widgetPayload.ts` (one optional field), the Upcoming draws in
`store/watchStore.ts` and `widgets/android/WidgetProvider.tsx`.
**Produces:** `DARK`, `LIGHT: WidgetPalette`; `themed(rows: number, draw: (p: WidgetPalette) => JSX.Element):
WidgetRepresentation`; `UpcomingWidget({ data, palette?, width? })`; `WidgetUpcomingItem.episode_title?: string`.
- [x] Record today's facts through the library's real `buildWidgetTree`; the test passes on the old code.
- [x] Failing tests: episode name, "TBA" and missing name, "N this week", heading date, light colours,
  both themes at 25 rows and one theme at 26.
- [x] Build. The recorded facts still pass, unedited.

### Task 2: movie data
**Files:** create `lib/movieWidget.ts`, `__tests__/movieWidget.test.ts`.
**Produces:** `MovieWidgetData { movies: MovieWidgetItem[]; total: number; loggedOut?: boolean; syncedAt }`;
`buildMovieWidgetData(watchNext, now?)`; `movieGroup(addedAt, now)`; `readMovieWidgetData()`;
`writeMovieWidgetData(data)`.
- [x] Failing tests: newest first, ties by id, limit 20 with the full total, groups across midnight, bad
  saved text reads as null.

### Task 3: movie widget, refresh and sync
**Files:** create `widgets/android/MovieWatchlistWidget.tsx`, `widgets/android/movieWidgetTask.ts`,
`lib/movieWidgetSync.ts`; edit `WidgetProvider.tsx` (one early branch), `store/watchStore.ts` (listener and
one sign-out line), `app.json` (one new entry). Test: `__tests__/movieWidgetTask.test.tsx`.
- [x] Failing tests: taps open `watchtracker://movie/<id>`; missing details left out; 2 by 2 shows one
  movie; messages; offline keeps the saved list; sign-out during a refresh wins; adding, ticking and
  removing a movie redraws; a movie failure leaves `clearWidgetData` and the other widgets working.

### Task 4: prove it
- [x] Typecheck; full jest in parts; compare with the baseline from before the first edit.
- [x] Draw both widgets from the real widget code, dark and light, all sizes, and look at them.
- [x] Read the diff. Add the dated entry to the four documents.
