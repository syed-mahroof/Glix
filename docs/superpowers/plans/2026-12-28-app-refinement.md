# App refinement implementation plan

> **For agentic workers:** use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** build every design in the spec, each with a lighter version for slow phones.

**Architecture:** screens keep their data and actions; only what they draw changes. Shared pieces are
small: `PosterTint` (poster colour), `ViewToggle` (one button), pure helpers in `lib/`. New server fields
are optional.

**Tech stack:** Expo SDK 54, React Native, Reanimated, FlashList, expo-image, Zustand; Django REST.

**Spec:** `docs/superpowers/specs/2026-12-28-app-refinement-design.md`

## Global constraints
- No new dependency. Colours only from `useAppTheme()`; text over artwork uses fixed white on a dark wash.
- Slow phones and Reduce Motion: `prefersStill()` decides. Same layout and actions in both versions.
- Touch areas at least 44 wide and 48 high. Lists stay on FlashList; cards stay memoized.
- Nothing is committed, pushed or deployed.

## Review focus
1. A show whose later seasons were never cached: the bar must not look complete (Task 2).
2. A movie or show with no poster: its name must still be readable on the card (Tasks 1, 2, 5).
3. An answer from an older server without the new fields: no stars, no format, no crash (Tasks 2, 7).
4. A release just before midnight in another time zone: list, grid and calendar agree on the day (Task 3).
5. Season finale and one-episode season: no broken Next card or empty strip (Task 4).

---

### Task 1: view button and grid cards
**Files:** create `components/ViewToggle.tsx`, `components/PosterTint.tsx`; rewrite the face of
`ShowPosterCard.tsx`, `MoviePosterCard.tsx`; use them in `app/(tabs)/index.tsx`, `app/(tabs)/movies.tsx`;
delete `LayoutToggle.tsx`. Test: `__tests__/viewToggle.test.tsx`, `cardInteractions.test.tsx`.
**Produces:** `ViewToggle({ scope: LayoutScope, size?: number })`;
`PosterTint({ path: string | null, strength?: number })`, which draws nothing on slow phones.
- [ ] Test: pressing the button changes the scope's layout; its label names the action; on a slow phone
  no spring starts. Cards show episode, "2 left" and the tick outside the poster; no poster shows the name.
- [ ] Build, run `npx jest viewToggle cardInteractions moviesTabs hubTabs skippedFrames`.

### Task 2: My Shows, My Movies, My Anime
**Files:** `backend/core/views.py`, `serializers.py`, `signals.py`; create `lib/libraryShelves.ts`,
`components/LibraryShowRow.tsx`, `LibraryMovieRow.tsx`, `LibraryShelf.tsx`; the three `app/profile/` pages.
**Produces:** `my_rating: number | null` on both library lists, `theater_format: string | null` on movies;
`showShelf(entry): ShelfKey`, `seasonBars(entry): {season,total,watched}[]`, `shelfRows(...)`.
- [ ] pytest: rating and format are in the answer, belong to the user, change after a new rating (cache),
  and the number of queries does not grow with the number of titles.
- [ ] jest: each kind of show lands on the right shelf; uncached seasons draw as empty bars; hours count
  watched episodes only.

### Task 3: Upcoming list, grid, calendar
**Files:** create `components/UpcomingRow.tsx`, `UpcomingDay.tsx`, `lib/upcomingLayout.ts`,
`lib/calendarDays.ts`; rewrite `CalendarGrid.tsx`; edit `UpcomingGroupCard.tsx`, `app/(tabs)/index.tsx`.
**Produces:** `layoutUpcoming(entries, open)`, `gridDays(entries, open)`, `calendarMonth(entries, month)`.
- [ ] jest: missed sections share one line; 1, 2, 3, 4 and 5 shows give wide, pair, three, pairs, wrap;
  unknown time reads in days; calendar and list agree on the day across time zones; an empty day offers
  the next one; a month without dates names the last known date.

### Task 4: episode and season pages
**Files:** `app/episode/[id].tsx`, `app/show/[id]/season/[season].tsx`; create `components/EpisodeRail.tsx`.
- [ ] jest: strip opens the tapped episode; Next card at a season end; no Next card at the end of a show;
  lime moves after watching.

### Task 5: Discover
**Files:** `components/HorizontalMediaList.tsx` gains `look: 'poster' | 'wide' | 'rank'`; `discover.tsx`.
- [ ] jest: rank shows ten at most; the add button adds once and shows a tick; credits and retry stay.

### Task 6: Profile, Analytics, Year in Review chart
**Files:** create `components/LibraryPockets.tsx`; `app/(tabs)/profile.tsx`, `app/analytics.tsx`,
`app/statistics.tsx`, `app/year-review.tsx`.
- [ ] jest: four tiles open the four pages, one and zero titles; `/statistics` opens Analytics; 12 months fit.

### Task 7: Community, comments, followers, sign-in, old search
**Files:** `backend/core/serializers.py`, `social_views.py`; `app/community.tsx`, `CommentCard.tsx`,
`UserRow.tsx`, `register.tsx`, `forgot-password.tsx`; delete `app/search.tsx`.
- [ ] pytest: comment carries show name, poster, season and episode without a query per comment; shows in
  common counts only shared shows and respects private profiles.
- [ ] jest: "View 1 reply"; spoiler text is absent until opened; stale search answers are ignored on Discover.

### Task 8: proof
- [ ] `npm run typecheck`, jest in two halves, pytest, web preview dark and light at 390 and 360 wide,
  slow-phone preview, then the dated entry in the four state documents.
