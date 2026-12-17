# Aurora "Light as data" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Aurora's plain text sections with charts drawn in light (month ribbons, ranked light bars, genre rings, hour ribbon), add the hours count-up, and turn the sky into soft curtains.

**Architecture:**
- The chart primitives and the pure data helpers live in one new file, `components/endCredits/aurora/auroraCharts.tsx`.
- `AuroraCards.tsx` swaps each card's `Section` for those primitives and keeps `Section` as the fallback when a card has no data.
- `auroraUi.tsx` only changes the `Sky` light shapes.

**Tech Stack:** Expo SDK 54, React Native 0.81, Reanimated 4.1, react-native-svg, jest + @testing-library/react-native.

**Spec:** `docs/superpowers/specs/2026-12-17-aurora-light-as-data-design.md`

## Global Constraints

- No new dependency. Use only Views, `react-native-svg`, Reanimated, and the existing expo-image / expo-blur.
- Animate only `transform` and `opacity`.
- Animations start when `useAu().active` turns true and replay on every activation. Under Reduce Motion (`useAu().reduce`), show the final values at once.
- Colours come from `PALS[look]` only:
  - peak: `pal.accent`;
  - other bars: `pal.ink` at 0.35 opacity (0.25 when `look === 2`);
  - rings in order: `accent`, `accent2`, `lights[0]`, `lights[1]`, `lights[2]`.
- Glow is a wider translucent copy behind the bar (no `shadow*`).
- Every chart is one accessible element with a sentence label (`accessible`, `accessibilityLabel`). Its bars and rings are hidden from screen readers.
- Missing data or all-zero data drops that chart and falls back to today's content for that card. The card is never dropped. `creditCards()` stays unchanged.
- Ties: the first maximum is the peak. If every value is zero, there is no peak.
- Titles wrap to at most 2 lines. Numbers never truncate. Plurals are singular at 1 ("1 hour").
- Unchanged: intro, type, finale, `AuroraShare.tsx`, `ScrollShell`.

## Review Focus

1. A user with `months` missing (an older backend response). The time card must show today's split bar and no empty ribbon. *Task 3 test.*
2. A title in `top_shows` with no match in `watched_shows`. Its bar uses episodes and shows "{n} ep", not "0 h". *Task 2 test.*
3. Prism look (light glass, dark ink). Dim bars must stay visible, and the text must keep its 4.5:1 contrast after the sky change. *Task 4 contrast test (existing test must keep passing).*
4. Reduce Motion with a screen reader. The count-up shows the final number, and the label reads the final number. *Task 1 test.*
5. One genre only. One full ring, legend "100%". *Task 2 test.*

---

### Task 1: Chart primitives

**Files:**
- Create: `client-mobile/components/endCredits/aurora/auroraCharts.tsx`
- Test: `client-mobile/__tests__/auroraCharts.test.tsx`

**Interfaces:**
- Produces:
  - `peakIndex(values: number[]): number`: index of the first max, or `-1` if empty or all ≤ 0.
  - `Ribbon({ values, labels, label }: { values: number[]; labels: string[]; label: string })`: one bar per value.
    - Bars: `testID="au-bar"`, plus the peak `testID="au-bar-peak"`.
    - Zero values draw a 3 pt stub. The bars grow with `scaleY` from the bottom, 1100 ms ease-out, 40 ms stagger.
    - Wrapper: `accessible`, `accessibilityLabel={label}`. The bars are hidden from a11y.
  - `LightBar({ share, peak }: { share: number; peak?: boolean })`: a 4 pt bar, `share` 0–1, that grows with `scaleX` from the left. `testID="au-lightbar"`.
  - `CountUp({ value, size, style }: { value: number; size: number; style?: object })`: `testID="au-count"`.
    - Counts 0→value over 1200 ms. Only this component re-renders.
    - `accessibilityLabel` is always the final value, formatted `toLocaleString('en-US')`.
    - Under reduce it shows the final value at once.

- [ ] **Step 1: Write failing tests** in `__tests__/auroraCharts.test.tsx`. Render inside `AuCtx.Provider value={{ active: true, reduce, look: 0, tint: '#3a6ea5', pal: PALS[0] }}`.
  - `peakIndex([1,5,5,2])===1`, `peakIndex([0,0])===-1`, `peakIndex([])===-1`.
  - `Ribbon` with 12 values draws 12 bars. Exactly one is `au-bar-peak`, at `peakIndex`.
  - The `Ribbon` label is found with `getByLabelText`.
  - With `reduce: true`, `CountUp value={1412}` shows the text `1,412` right after render (no timers advanced).
  - With `reduce: false`, the `CountUp` accessibilityLabel is `1,412` before the timers run.
- [ ] **Step 2:** Run `npx jest __tests__/auroraCharts.test.tsx`. Expected: FAIL (the module does not exist).
- [ ] **Step 3:** Implement `auroraCharts.tsx` as above. Read `active`, `reduce` and `pal` from `useAu()`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `git add client-mobile/components/endCredits/aurora/auroraCharts.tsx client-mobile/__tests__/auroraCharts.test.tsx` and `git commit -m "feat(aurora): light chart primitives"`.

### Task 2: Data helpers, ranked list and rings

**Files:**
- Modify: `client-mobile/components/endCredits/aurora/auroraCharts.tsx`
- Test: `client-mobile/__tests__/auroraCharts.test.tsx`

**Interfaces:**
- Consumes: `LightBar`, `peakIndex` (Task 1).
- Produces:
  - `monthHours(r: YearReview): number[] | null`: 12 values. A month's value is `(series_minutes + movie_minutes) / 60`, placed by its `month` (1–12). Returns `null` if `months` is missing or all zero.
  - `rankRows(titles: TopShow[] | YearReviewTitle[], pool: YearReviewTitle[], max: number): { id: number; title: string; poster: string | null; value: number; text: string }[]`:
    - The value is `minutes_watched` matched by `tmdb_id` in `pool`, with text `"{h} h"` (hours rounded).
    - With no match, the value is `episodes_watched` and the text is `"{n} ep"`.
    - The share for each row is computed by the caller as value / first row's value, within the same unit.
  - `genreShares(g: { genre: string; count: number }[]): { genre: string; pct: number }[]`: the first 5, with each `pct` rounded from count / sum of those 5.
  - `Ranked({ rows, thumbs }: { rows: ReturnType<typeof rankRows>; thumbs?: boolean })`: glass list rows of `n`, an optional poster thumb, the title (`numberOfLines={2}`), a `LightBar` and the text. The #1 bar is `peak`.
  - `Rings({ shares, label }: { shares: { genre: string; pct: number }[]; label: string })`:
    - Concentric svg circles, arc = pct/100, animated like today's `Ring`.
    - The legend rows are dot, genre and `{pct}%`.
    - One accessible element with `label`.

- [ ] **Step 1: Write failing tests:**
  - `monthHours({ ...SAMPLE_REVIEW, months: undefined })===null`.
  - `monthHours(SAMPLE_REVIEW)` has length 12 and sums to the sample's month minutes ÷ 60.
  - `rankRows`:
    - a title absent from `pool` gets the text `"12 ep"` when `episodes_watched: 12`;
    - a matched title with 9660 minutes gets `"161 h"`.
  - `genreShares([{ genre: 'Drama', count: 1 }])` deep-equals `[{ genre: 'Drama', pct: 100 }]`.
  - `genreShares` of 7 genres returns 5.
  - `Rings` with 2 shares renders the legend texts `Drama` and `65%`.
- [ ] **Step 2:** Run `npx jest __tests__/auroraCharts.test.tsx`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the helpers and components.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `git commit -am "feat(aurora): ranked light bars, genre rings, data helpers"` (add the test file if it is new to git).

### Task 3: Wire the cards

**Files:**
- Modify: `client-mobile/components/endCredits/aurora/AuroraCards.tsx`
- Test: `client-mobile/__tests__/auroraEdition.test.tsx`

**Interfaces:**
- Consumes: everything from Tasks 1 and 2.
- Card content follows the spec's card table exactly. Kickers and a11y labels:

| Card | Kicker | Chart a11y label |
|---|---|---|
| time | `TIME WITH STORIES` | `Hours by month. {Month} was highest, {h} hours.` |
| topShow | unchanged | Halo: a `Light` from `auroraUi` in `tint`, behind the tilt, inside `Deco` |
| topShows | `YOUR TOP 5` | Fan of the first ≤3 posters (#1 centre, tilted ±12°, side ones at 0.82 scale and 0.8 opacity) inside `Deco`; then `Ranked` of up to 5 |
| movies | `FILMS` | Big `N films`, then `Ranked thumbs` of up to 4 |
| bigScreen | `BIG SCREEN` | `Ribbon` of `theater.stats.by_month` when it has 12 values and is not all zero. Label `Trips by month. {Month} was busiest.` |
| taste | `YOUR TASTE` | Heading `Mostly {genre}`; `Rings` with sub text `of your top genres` |
| rhythm | `YOUR RHYTHM` | 24-bar `Ribbon`, labels `12a` `6a` `12p` `6p` at indexes 0/6/12/18 (other labels empty). Label `Watches by hour. Busiest at {primeTime}.` A row of 3 small stats: streak, active days, biggest month |

  - The time card caption is `{Month} glowed brightest: {h} h`, with `Series {p}% · Films {q}%` below it.
  - Month names come from `r.months[i].label`.
  - Fallbacks: when its helper returns null or all zero, each card renders exactly today's content.
  - The time card's `CountUp` replaces the static hours `Txt`.

- [ ] **Step 1: Update and add tests in `auroraEdition.test.tsx`:**
  - In the 'headings' test, the expected set becomes `['YOUR TOP 5', 'FILMS', 'BIG SCREEN', 'YOUR TASTE', 'YOUR RHYTHM', 'YOUR TYPE']`.
  - New test: the time card shows 12 `au-bar` and the label `/^Hours by month\./`.
  - New test: with `months: undefined`, there is no `au-bar` on the time card and the `Series` text still renders.
  - New test: the rhythm card shows 24 `au-bar`.
  - New test: the taste card shows `of your top genres` and `Drama`.
  - The WORST_CASE test must still pass: no undefined/NaN/null, every card renders.
- [ ] **Step 2:** Run `npx jest __tests__/auroraEdition.test.tsx`. Expected: the new and changed tests FAIL.
- [ ] **Step 3:** Implement the card changes. Remove `Section` rows only where a chart replaced them, and keep `Section` itself for the fallbacks.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `git commit -am "feat(aurora): cards draw the year in light"`.

### Task 4: Curtain sky

**Files:**
- Modify: `client-mobile/components/endCredits/aurora/auroraUi.tsx` (`Light`, `Sky`)
- Test: `client-mobile/__tests__/auroraEdition.test.tsx` (the existing light, drift and contrast tests)

**Interfaces:**
- `Light` gains an optional `w`/`h` (default `size`). The gradient is drawn on an ellipse, so it can be tall.
- `Sky` gives each light about 1.6× its height, slight rotation, and more overlap.
- Unchanged: the `testID`s `au-light-{i}`, drift timings, pause rules, `Deco`, and light 0 = `tint`.

- [ ] **Step 1:** Run `npx jest __tests__/auroraEdition.test.tsx` and record that it passes (the baseline).
- [ ] **Step 2:** Change the light shapes as above.
- [ ] **Step 3:** Run the same command. Expected: PASS. The contrast tests for all 3 looks must still pass, unchanged.
- [ ] **Step 4:** Commit: `git commit -am "feat(aurora): soft curtain lights"`.

### Task 5: Full check, browser pass, docs

- [ ] **Step 1:** Run `npm run typecheck` and `npx jest` in `client-mobile`. Expected: clean, all suites pass (baseline 82 suites / 476 tests, plus the new ones).
- [ ] **Step 2: Browser pass (temporary QA route, never committed).**
  - Run all 3 looks at 360×640, 390×844 and 430×932, with SAMPLE and WORST_CASE data.
  - Expected:
    - no overlap with the close button or the dots;
    - no cut-off text;
    - 60 fps while scrolling.
  - Delete the QA files afterwards. `git status` shows none of them.
- [ ] **Step 3:** Add a dated entry `## 2026-12-17 — Aurora: Light as data` atop `context.md`, `ROADMAP.md`, `PROJECT_STATUS.md` and `AUDIT.md`. It lists:
  - what changed and which files;
  - the checks run;
  - what is unverified: device GPU, Android glow look, VoiceOver.
- [ ] **Step 4:** Commit the docs with `git add -f`: `git commit -m "docs: log Aurora light-as-data"`. Commit locally only; never push.
