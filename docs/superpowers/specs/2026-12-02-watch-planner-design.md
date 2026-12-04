# Plan your watch — smarter planner (2026-12-02)

## Why
The show page's "Plan your watch" card only knew "Remaining" vs "Whole series" and ignored air dates, so a season still airing weekly got a finish date before its finale. Users plan a specific thing: finish the current/next season, catch up on everything, rewatch a season or the whole show. Goal: one clear answer ("you'll finish on X"), easy to change, not cluttered.

## Approaches considered
Mockups: `docs/prototypes/2026-12-02-watch-plan.html` (A scope switch + episode track, B editable sentence, C swipe compare cards).
- A: complete but busy (3 control groups + 6 time chips).
- B: reads well, but options hidden behind tapping inline words (small RN touch targets, weak screen-reader support).
- C: good for comparing, but a horizontal swipe row inside a scrolling page gets crowded and off-screen cards get missed.
- **Picked: combined** (`docs/prototypes/2026-12-02-watch-plan-v2.html`): B's plain answer on top, C's "each choice shows its own finish date" as a simple radio list, A's season chips and day dots, a single −/+ pace stepper. Plus 4 tweaks the user approved: hide duplicate choices, smart default, remember pace across shows, tidy season chips/notes.

## Design
Card collapsed: "Plan your watch" + "{choice} · done by {date}".
Open, top to bottom:
1. **Answer**: "You'll finish {choice}", big date, "{n} episodes · {time} · {pace} {days}". When some episodes haven't aired: an out-now/to-air bar and "{out} out now — caught up by {date}. The rest arrive as they air; the last one airs {date}."
2. **What to watch** (radio rows, each with its finish date): Up next (first season with unwatched episodes), Everything left, Whole series (· rewatch if anything watched), One season (+ season chips; ✓ finished, dot = airing).
3. **Your pace**: "{1h} a day" with −/+ (15 min steps, 15 min–8 h) and 7 day buttons (at least one stays on). Remembered across shows (`preferencesStore.watchPace`).

## Rules (lib/watchPlan.ts)
- Season 0 (specials) is left out everywhere.
- An episode is watchable from the local day its real air instant falls on (`resolveAirInstant`: exact time, then broadcast slot, then air date). Undated episodes aren't counted; a note says how many.
- Daily time spans episodes (an episode can be split across days). If nothing aired is left, the plan waits for the next release.
- Seasons not cached yet: Everything left / Whole series add `total_episodes − cached` as aired episodes at the average runtime (as before).
- Season choice counts that season's unwatched episodes; a finished season counts all of it (rewatch).
- Hidden rows: Up next when nothing is unwatched; Everything left when it equals Up next; One season when the show has one season. Default: Up next, else Whole series.
- Missing runtimes use the show's average (fallback 45 min); note only when some are estimated.

## Non-goals
Per-episode rewatch progress (not in the watchlist payload); fetching uncached seasons; a backend change.
