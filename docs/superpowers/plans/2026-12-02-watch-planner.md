# Watch planner Implementation Plan

**Goal:** Build the combined "Plan your watch" card. **Spec:** `docs/superpowers/specs/2026-12-02-watch-planner-design.md`. Executed natively in the same session (user said "build it").

## Global constraints
No new packages. Colors from `useAppTheme().theme.colors`. Icons from lucide. `npm run typecheck` + `npx jest` in `client-mobile/`.

## Review focus
- Show not tracked (`entry` null): watched flags come from the show detail.
- Everything watched and nothing upcoming: default Whole series, no "Up next" row.
- Only unaired episodes left: no "caught up" line, plan starts on the first air day.
- Huge show at minimum pace: loop is capped; finish shown as null ("years away").
- Last day button can't be turned off.

### Task 1: planner logic — `lib/watchPlan.ts`
Replace `seriesWorkload`/`planSeries` (only the calculator uses them) with:
- `watchChoices(episodes, totalEpisodes): WatchChoice[]` — `{ key: 'next'|'left'|'whole'|'season', season?, episodes, extra }` after hide rules.
- `planWatch(choice, pace: { minutes, days: boolean[7] Mon-first }, slot: { airsTime, airsTimezone }, now?)` → `{ episodes, minutes, estimated, undated, watchDays, finish, caughtUp, upcoming, lastAirs } | null`.
- `seasonSummaries(episodes)` → `{ season, finished, airing }[]`.
Tests in `__tests__/watchPlan.test.ts`: release-bound finish, caught-up date, undated skipped, specials skipped, extra uncached episodes, rewatch of a finished season, hide/default rules, weekday days, cap.

### Task 2: remembered pace — `store/preferencesStore.ts`
`watchPace: { minutes: 60, days: [true×7] }`, `setWatchPace(pace)`. Test in `preferencesStore.test.ts`.

### Task 3: UI — `components/SeriesWatchCalculator.tsx`
Rebuild per spec; same props. Test in `__tests__/seriesWatchCalculator.test.tsx`: collapsed summary, switching choice updates the answer, stepper changes the date, release note shows.

### Task 4: docs
Dated entry atop `context.md`, `ROADMAP.md`, `PROJECT_STATUS.md`, `AUDIT.md`.
