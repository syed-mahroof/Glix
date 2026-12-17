# Mixtape "Side B" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redraw Mixtape's five plain cards as parts of one cassette, with hold-to-inspect on the charts and a tape deck to drive the story.

**Architecture:**
- `TapStoryShell` gains two optional props, `onHold` and `deck`, plus a 4th `playing` argument to `renderCard`.
- A new `mixtape/mixtapeCharts.tsx` holds the chart pieces and a pure nearest-item helper.
- `MixtapeCards.tsx` swaps `Plain` for those pieces on movies, bigScreen, taste, rhythm and type. `Plain` stays as the fallback.
- `MixtapeEdition.tsx` passes the hold point and `playing` down through `MxCtx`.

**Tech Stack:** Expo SDK 54, RN 0.81, Reanimated 4, jest + @testing-library/react-native. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-18-mixtape-side-b-design.md` (read it, including "Settled after the builder check").

## Global Constraints

- No new dependencies. Colours come only from `BLOCKS` / `TILES` in `mixtapeUi.tsx`; the deck is one fixed pill, `rgba(0,0,0,0.55)`, with white 44×44 buttons and dark glyphs.
- **Don't change:** `creditCards()`, the share image, or the intro / time / topShow / topShows / finale cards.
- **Shell behaviour without the new props:** byte-for-byte today's. Every existing test in `__tests__/endCreditsShells.test.tsx`, `__tests__/endCreditsEditionPlayer.test.tsx` and `__tests__/mixtapeEdition.test.tsx` passes **unchanged**.
- **Plurals are singular at 1:** "1 film", "1 cinema visit", "1 active day", "1 title", "1 play", "1 trip".
- **Accessibility:**
  - each chart is one accessible element whose label carries every number its bubbles show;
  - bubbles have `accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"`;
  - deck buttons are labelled "Previous card", "Pause" / "Play", "Next card".
- **Reduce Motion:** meter segments appear lit at once and the reels don't spin.
- **Short phones:** below 740 pt window height (`SHORT_H`, from `aurora/auroraCharts.tsx`), track titles use 1 line, otherwise 2.
- **Bottom gutter:** with the deck shown, the Mixtape `Stack` bottom becomes `bottom + 104` (was `+ 48`).
- Commands: `npm run typecheck`, `npx jest <file>` in `client-mobile/`. Commit locally only; never push.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A short tap that drifts slightly** must still step the card exactly as today. Only a long press starts a hold.
   - Test in Task 1: `press` with no long press steps the card, and `onHold` is never called.
2. **Hold, then release on the other zone** ends the hold and resumes the tape, without stepping.
   - Test in Task 1: a hold point arrives, then `null`, and the index is unchanged.
3. **Worst-case review** (no genres, no `hour_counts`, no films with minutes, no theater) renders the fallback `Plain` content with no `NaN` / `undefined`.
   - Test in Task 3: the existing WORST_CASE test already walks every card; add asserts for the fallback text.
4. **Pause then skip** keeps the tape paused: the next card has an empty frozen bar and doesn't auto-advance.
   - Test in Task 1.
5. **All-zero data** (24 zeros in `hour_counts`, 12 zeros in `by_month`) gives no peak and no crash.
   - Test in Task 2, via `peakIndex` (reused from `aurora/auroraCharts.tsx`).

---

### Task 1: Shell: hold points, deck, `playing`

**Files:**
- Modify: `client-mobile/components/endCredits/shells/TapStoryShell.tsx`
- Modify: `client-mobile/components/endCredits/shells/types.ts` (`ShellProps`)
- Test: `client-mobile/__tests__/endCreditsShells.test.tsx` (append a new `describe('TapStoryShell hold and deck')`; leave existing tests untouched)

**Interfaces:**
- Produces, in `ShellProps`:
  - `onHold?(p: { x: number; y: number } | null): void`
  - `deck?: boolean`
  - `renderCard(kind, index, active, playing?: boolean)` (4th argument, optional, so other shells compile unchanged)
- `playing` = this card is active **and** the tape is playing **and** not held.

- [ ] **Step 1: Write the failing tests** (render `TapStoryShell` with `three` cards, `cardMs={1000}`, fake timers, as the existing timer tests do)
  - `hold reports points and null, and does not step`:
    1. `fireEvent(zone 'Next card', 'longPress')`;
    2. `fireEvent(zones, 'touchMove', { nativeEvent: { pageX: 10, pageY: 20 } })` gives `onHold` the point `{x:10,y:20}`;
    3. `fireEvent(zones, 'touchEnd')` gives `null`;
    4. the index is still 0.

    The zones container gets `testID="story-zones"`.
  - `a plain tap still steps and never calls onHold`: press 'Next card', and the index is 1 with `onHold` not called.
  - `without onHold, hold behaves as today`: the existing pause test pattern passes with no `onHold` prop. It is covered by the existing tests, so no new test is needed; just confirm they stay green.
  - `deck pause stops auto-advance and survives skipping`:
    1. press 'Pause', advance 2000 ms, and the index is still 0;
    2. press 'Next card' (deck), and the index is 1;
    3. advance 2000 ms, and the index is still 1;
    4. press 'Play', advance 1000 ms, and the index is 2.
  - `deck is hidden on the last card and with a screen reader`: on index 2 there is no 'Pause' label; with `srInitial = true` there is no 'Pause' label.
  - `renderCard gets playing`: the 4th argument is true for the active card while running, and false after 'Pause'.
- [ ] **Step 2:** `npx jest __tests__/endCreditsShells.test.tsx`. Expected: the new tests FAIL and the old ones pass.
- [ ] **Step 3: Implement.**
  - State `playing` (default `true`); `running = s.active && !s.screenReader && !paused && playing && !last`.
  - When `onHold` is given: `onLongPress` sets `paused` and `held`. The zones `View` gets `testID="story-zones"`, plus `onTouchMove` (sends `{x: pageX, y: pageY}` while held), `onTouchEnd` / `onTouchCancel` (if held: clear, `setPaused(false)`, `onHold(null)`). `Pressable.onPressOut` doesn't end the hold in this mode.
  - Without `onHold`: keep today's code path untouched.
  - The deck renders when `deck && !last && !s.screenReader`, absolutely positioned at bottom centre at `insets.bottom + 22`, with `zIndex: 2`.
    - Buttons are `Pressable`s with a press scale of 0.96.
    - ⏮ and ⏭ call `go(-1)` / `go(1)`, which already fire the card-change haptic.
    - ▶/❚❚ toggles `playing`.
    - Glyphs are `Text` ("⏮", "❚❚" / "▶", "⏭").
- [ ] **Step 4:** `npx jest __tests__/endCreditsShells.test.tsx __tests__/endCreditsEditionPlayer.test.tsx __tests__/mixtapeEdition.test.tsx` passes, and `npm run typecheck` exits 0.
- [ ] **Step 5:** Commit `feat(mixtape): story shell hold points and tape deck`.

### Task 2: Chart pieces

**Files:**
- Create: `client-mobile/components/endCredits/mixtape/mixtapeCharts.tsx`
- Test: `client-mobile/__tests__/mixtapeCharts.test.tsx`

**Interfaces:**
- Consumes: `useMx()` from `mixtapeUi.tsx`, extended in this task with `hold: { x: number; y: number } | null` and `playing: boolean` on the `Mx` type (`MixtapeEdition` fills them in Task 3; give test wrappers both).
- Consumes: `peakIndex`, `SHORT_H` from `../aurora/auroraCharts`.
- Produces:
  - `nearest(rects: { x: number; y: number; w: number; h: number }[], p: { x: number; y: number }, axis: 'x' | 'y'): number`, which returns the index of the closest centre on that axis, or -1 for an empty list.
  - `useHoldPick(count: number, axis: 'x' | 'y'): { refs: React.RefObject<View>[]; picked: number }`. It measures all refs with `measureInWindow` when `hold` goes from null to a point, caches the rects until `hold` is null again, and returns `nearest(...)`, or -1 when not holding.
  - `Bubble({ text })`: a small dark bubble placed above the picked item, hidden from accessibility.
  - `Tracks({ rows, label })` with `rows: { title: string; poster: string | null; minutes: number; date: string | null }[]`. Codes `B1…`, `testID="mx-track"`. The length is `h:mm`, or empty at 0 minutes. Bubble: "{title} · {h:mm} h · watched {date}" (drop the date part when null).
  - `Meter({ cols, label, unit })` with `cols: { label: string; value: number; note: string }[]`. 16 segments per column, lit = `Math.round(value / max * 16)`, `testID="mx-seg-on"` on lit segments, the loudest column at full ink and the others at 0.7 opacity. Lit segments appear in a stagger of about 25 ms each, instantly under Reduce Motion. The bubble text is `note`.
  - `Wave({ values, label })`: 24 mirrored bars, `testID="mx-wave-bar"`, the peak (`peakIndex`) in `block.hot` with `testID="mx-wave-peak"`, and ticks `12a 6a 12p 6p 12a`. Bubble: "{h am/pm} · {n} plays" (singular at 1).
  - `Cassette({ title, blurb, year, facts })`: an outline, a white label (`GLIX · {year} · SIDE A+B`, the title in the display font, the blurb), and two dotted reels that spin only while `playing && !reduce`. The facts are listed below as `A1 ·`, `A2 ·`, `B1 ·`.

- [ ] **Step 1: Write the failing tests:**
  - `nearest` picks by axis and returns -1 on an empty list.
  - `Meter` with values `[40,22,15,13,10]` has 16+9+6+5+4 = 40 lit segments.
  - `Wave` with the sample `hour_counts` has 24 bars and its peak at index 20; with all zeros there is no `mx-wave-peak`.
  - `Tracks` shows "B1", "2:41" for 161 minutes and an empty length at 0; titles have `numberOfLines` 1 at height 667 and 2 at 844 (use the `mockH` window-dims mock from `__tests__/auroraCharts.test.tsx`).
  - Each piece's accessibility label contains its numbers (for example the Wave label contains "9 pm" and "52 plays").
  - `Cassette` shows the title, the blurb and the three facts.
- [ ] **Step 2:** `npx jest __tests__/mixtapeCharts.test.tsx`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement as listed above. Keep it to Views, `Text` and Reanimated; reuse `Fade` / `SlideIn` from `mixtapeUi`.
- [ ] **Step 4:** The tests pass and `npm run typecheck` exits 0.
- [ ] **Step 5:** Commit `feat(mixtape): tracklist, meter, waveform and cassette pieces`.

### Task 3: Cards and wiring

**Files:**
- Modify: `client-mobile/components/endCredits/mixtape/MixtapeCards.tsx` (cases `movies`, `bigScreen`, `taste`, `rhythm`, `type`; `Stack` bottom offset)
- Modify: `client-mobile/components/endCredits/mixtape/MixtapeEdition.tsx`
- Test: `client-mobile/__tests__/mixtapeEdition.test.tsx` (append tests; leave existing ones unchanged)

**Interfaces:** consumes everything Task 2 produces and the Task 1 shell props.

- [ ] **Step 1: Write the failing tests** (SAMPLE, walking with `next()`)
  - **movies:** "Side B:" heading, `mx-track` count = min(5, films), small line "{n} films · {h} hours of film".
  - **taste:** the "Your taste," heading and 40 lit segments for the sample genres.
  - **rhythm:** 24 `mx-wave-bar` and the prime-time text shown.
  - **type:** "Your tape" heading, then the watcher type title and blurb.
  - **bigScreen:** with a theater whose `by_month` has a non-zero month, 12 meter columns and "1 cinema visit" singular when `visits` is 1.
  - **Deck in the edition:** 'Pause' is visible on card 0 and gone on the finale.
  - **WORST_CASE:** every card still renders with no `undefined` / `NaN` / `null` (the existing test), and taste or rhythm fall back to `Plain` when their data is empty.
- [ ] **Step 2:** `npx jest __tests__/mixtapeEdition.test.tsx`. The new tests fail.
- [ ] **Step 3: Implement.**
  - **`MixtapeEdition`:**
    - keeps `const [hold, setHold] = useState<{x:number;y:number}|null>(null)`;
    - passes `onHold={setHold}` and `deck` to `TapStoryShell`;
    - fills `MxCtx` with `hold: active ? hold : null` and `playing` (the 4th `renderCard` argument, defaulting to false).
  - **`MixtapeCards`:** each new card uses `Fill` and `Head` (with the spec's head lines) plus its chart, and falls back to the old `Plain` line when its data is empty.
    - **movies** rows come from `top_movies ?? watched_movies`, first 5.
    - **bigScreen** columns are 12 months, labelled `J F M A M J J A S O N D`, with note "{Month} · {n} trips". Its small line is "{visits} cinema visits · {films} films", plus "· Favourite night: {favorite_weekday}" when set.
    - **taste** columns are `top_genres.slice(0,5)`, with % of the listed counts; the note is "{genre} · {pct}% · {count} titles".
    - **rhythm:** the Wave from `hour_counts`, the head "You hit play / most around", and the prime time big in `block.hot`. The small line is the same as today's three facts.
    - **type:** the Cassette, using `watcherType(r)` and `r.year`.
    - **`Stack`:** bottom `bottom + 104`.
- [ ] **Step 4:** All three Mixtape and shell suites pass, `npm run typecheck` exits 0, and the full `npx jest --maxWorkers=3` is green.
- [ ] **Step 5:** Commit `feat(mixtape): Side B cards with hold-to-inspect`.

### Task 4: Browser pass, log, commit (controller)

- [ ] Use the temporary ecqa QA route and web export (recipe in the Aurora session; never commit `app/ecqa.tsx`, the babel/metro tweaks or `.claude/launch.json`). Check:
  - all three looks at 360×640, 390×844 and 430×932, with sample, long-title and worst-case data;
  - no text under the deck;
  - hold and slide picks the right item;
  - taps still advance;
  - pause and skip behave.
- [ ] Fix anything found test-first, then re-run typecheck and the full jest.
- [ ] Add a dated entry "## 2026-12-18 — Mixtape: "Side B" redesign (no device build)" atop `context.md`, `ROADMAP.md`, `PROJECT_STATUS.md` and `AUDIT.md`: what changed, files, checks, and what is unverified. `git add -f` them plus the spec, this plan and both prototypes.
- [ ] Commit `docs: log Mixtape Side B (spec, plan, mockups, checks)`. Local only.
