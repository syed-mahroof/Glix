# End Credits Editions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship six End Credits editions (Terrain, Mixtape, Roll Credits, Box Office, Late Night, Aurora), each with three looks. A pure schedule picks one per year from 2027 on, so no year ever needs new design or code.

**Architecture:** "One engine, six skins."
- A pure schedule in `lib/endCredits.ts` maps a year to an edition and a look.
- `app/end-credits.tsx` hands the review to `components/endCredits/EditionPlayer.tsx`. That file renders the edition's component, or today's `EndCreditsStory` for `posterwall` and for any edition not built yet, so every task ships on its own.
- Editions share navigation shells and accessibility helpers. Terrain draws with Skia.

**Tech Stack:** Expo SDK 54, RN 0.81.5, Reanimated 4.1, Gesture Handler 2.28, expo-haptics, expo-blur, expo-linear-gradient, react-native-svg, expo-font, react-native-view-shot, `@shopify/react-native-skia` (new, approved 2026-12-11). Backend: Django + DRF, Pillow.

**Spec:** `docs/superpowers/specs/2026-12-11-end-credits-editions-design.md`
**Mockup (source of truth for look, motion and copy):** `docs/prototypes/2026-12-11-end-credits-editions.html`. Open it in a browser. Every phone is live, and the Vol buttons switch looks.

## Global Constraints

- The stack is locked. The only new dependency is `@shopify/react-native-skia`, installed with `npx expo install` (pins the SDK 54 version). Record it in `WATCHTRACKER_AI_PLAYBOOK/AI_RULES.md` §1 and `context.md`.
- Schedule: `FIRST = 2027`, `N = 6`, block-0 order `[terrain, mixtape, rollcredits, marquee, channel, aurora]`. `seeded` and the swap rule are copied byte-for-byte from the mockup script.
- Years `< 2027` → `posterwall` → today's `EndCreditsStory`, unchanged.
- Season lock: a year plays only when `endCreditsUnlocked(year, new Date())` (finished year, or 1 Dec – 15 Jan of that year). The preview override ignores it.
- Memory and performance (spec section of that name):
  - Editions are `React.lazy`; Skia is imported only under `components/endCredits/terrain/`.
  - Only that edition's font loads.
  - Shells mount the active card ±1.
  - Loops stop off-card, unfocused or backgrounded.
  - Terrain reuses one grid and one path per level.
  - Posters come from `expo-image` at ≤ w342.
- The edition depends only on the review's year, never on today's date.
- `accent_color` is optional everywhere. When it is null or missing (old backend), the client falls back to a hue derived from the #1 title's `tmdb_id`.
- Display fonts (SIL OFL): Archivo Black (Mixtape), Cormorant Garamond (Roll Credits), Bebas Neue (Box Office), VT323 (Late Night).
  - Bundle them in `client-mobile/assets/fonts/`.
  - Load each only when its edition plays.
  - Terrain and Aurora use the app's type.
- Layout and accessibility rules (spec, "Layout and accessibility rules"):
  - Text that carries information is ≥ 10 pt and ≥ 75% opacity.
  - Text on busy or tinted ground gets a scrim or overlay (white ≥ 4.5:1).
  - Indicators never sit on content. Single-line labels truncate. Buttons never wrap.
  - The close button is 44 × 44 pt, labelled "Close End Credits" (today's label).
  - Page dots are labelled "Card n of N".
  - Each card is one accessibility element whose label holds final values.
  - Next and previous are accessibility actions.
  - No loop runs faster than 3 changes/s over a large area.
- Reduce Motion: no entrances, drift, parallax or morph. Numbers land instantly. Terrain cuts between still frames. Roll Credits never auto-rolls.
- Screen reader on: no auto-advance and no auto-roll.
- Haptics: `Haptics.selectionAsync()` on each card change. None during continuous scroll.
- After each task, add a dated `## 2026-MM-DD — <title>` entry at the top of `context.md`, `ROADMAP.md`, `PROJECT_STATUS.md` and `AUDIT.md`: what changed, files, verification, still unverified. `*.md` is gitignored, so commit docs with `git add -f`.
- Commands: `npm run typecheck` and `npx jest` in `client-mobile/`; `venv/Scripts/python.exe -m pytest` in `backend/`.
- Commit only when the user has asked for commits in this execution.

## Review Focus

1. **Old backend or a sparse year:** `months`, `hour_counts`, `top_movies` or posters are missing. Every edition still renders every card it would show today, drops only the landmark or chart that needs the data, and keeps the numbers. Owner: Task 5 (Terrain), with a shared test in Task 3.
2. **Long or non-Latin titles** (40+ characters, CJK, emoji) in pins, guide rows, tickets and letterboards. They truncate on one line and never overflow or overlap. Owner: each edition task's worst-case render test.
3. **Screen reader turned on mid-card:** auto-advance stops at once and the current card is announced. Owner: Task 3.
4. **Extreme tints** (`#000000`, `#ffffff`, `#ffff00`): white text on the tinted element stays ≥ 4.5:1. Owner: Task 3.
5. **Opening a locked year** (deep link `/end-credits?year=<this year>` in July, or a future year): it shows "Your {year} End Credits arrive Dec 1", fetches nothing, and plays nothing. Owner: Task 2.
6. **Years far from today** (`?year=2025`, `2045`, `2300`): the right edition, no crash, and 2026 and earlier unchanged. Owner: Tasks 1–2.

---

### Task 1: Pure yearly schedule

**Files:**
- Modify: `client-mobile/lib/endCredits.ts` (append)
- Test: `client-mobile/__tests__/endCreditsSchedule.test.ts`

**Interfaces:**
- Produces:
  - `type Edition = 'terrain' | 'mixtape' | 'rollcredits' | 'marquee' | 'channel' | 'aurora'`
  - `type EditionOrLegacy = Edition | 'posterwall'`
  - `const EDITIONS: readonly Edition[]` (block-0 order)
  - `const FIRST_EDITION_YEAR = 2027`
  - `const LOOK_NAMES: Record<Edition, readonly [string, string, string]>` (copy `LOOKS` from the mockup)
  - `function editionFor(year: number): EditionOrLegacy`
  - `function lookFor(year: number): { vol: number; look: 0 | 1 | 2 }` (for years < 2027 return `{ vol: 1, look: 0 }`)

- [ ] **Step 1: Write the failing tests**

```ts
import { EDITIONS, editionFor, lookFor } from '../lib/endCredits';

test('block 0 runs in fixed order from 2027', () => {
  expect([2027, 2028, 2029, 2030, 2031, 2032].map(editionFor))
    .toEqual(['terrain', 'mixtape', 'rollcredits', 'marquee', 'channel', 'aurora']);
});
test('2033 matches the approved mockup timeline', () => {
  expect(editionFor(2033)).toBe('channel');
  expect(lookFor(2033)).toEqual({ vol: 2, look: 1 });
});
test('years before 2027 keep the poster wall', () => {
  expect([2020, 2025, 2026].map(editionFor)).toEqual(['posterwall', 'posterwall', 'posterwall']);
});
test('no edition two years running through 2300', () => {
  for (let y = 2028; y <= 2300; y++) expect(editionFor(y)).not.toBe(editionFor(y - 1));
});
test('each block of six uses every edition once', () => {
  for (let b = 0; b < 45; b++) {
    const ys = Array.from({ length: 6 }, (_, k) => 2027 + b * 6 + k);
    expect(new Set(ys.map(editionFor)).size).toBe(6);
  }
});
test('first 18 years are distinct (edition, look) pairs', () => {
  const pairs = Array.from({ length: 18 }, (_, k) => `${editionFor(2027 + k)}:${lookFor(2027 + k).look}`);
  expect(new Set(pairs).size).toBe(18);
});
test('deterministic', () => {
  expect(Array.from({ length: 60 }, (_, k) => editionFor(2027 + k)))
    .toEqual(Array.from({ length: 60 }, (_, k) => editionFor(2027 + k)));
  expect(EDITIONS).toHaveLength(6);
});
```

- [ ] **Step 2:** Run `npx jest __tests__/endCreditsSchedule.test.ts`. Expected: FAIL (`editionFor` is not exported).

- [ ] **Step 3: Implement.** Copy `seeded` and `blockOrder` from the mockup script exactly (`let s=n*2654435761>>>0; …` and the "if `o[0]` equals the previous block's last edition, swap the first two" rule). Then `editionFor` and `lookFor` as written in the spec's Schedule block. Memoise `blockOrder` per block; it recurses into `b-1`.

- [ ] **Step 4:** Run the same command. Expected: PASS (7 tests). Then `npm run typecheck`: clean.

- [ ] **Step 5:** Log the entry in the 4 docs; commit `feat(end-credits): pure yearly edition schedule`.

---

### Task 2: Edition switch, preview override and sample year

**Files:**
- Create: `client-mobile/components/endCredits/EditionPlayer.tsx`
- Create: `client-mobile/components/endCredits/types.ts`
- Create: `client-mobile/lib/endCreditsPreview.ts`
- Create: `client-mobile/fixtures/endCreditsSample.ts`
- Modify: `client-mobile/app/end-credits.tsx`, `client-mobile/app/year-review.tsx:129-134` (locked-year line), `client-mobile/lib/endCredits.ts` (`endCreditsUnlocked`)
- Test: `client-mobile/__tests__/endCreditsEditionPlayer.test.tsx`, `client-mobile/__tests__/endCreditsPreview.test.ts`

**Interfaces:**
- Consumes: Task 1 `editionFor`, `lookFor`, `Edition`.
- Produces:
  - `types.ts`: `interface EditionProps { review: YearReview; theater?: TheaterYear; year: number; vol: number; look: 0 | 1 | 2; tint: string; onClose(): void; onBreakdown(): void }`
  - `EditionPlayer({ review, theater, year, override, onClose, onBreakdown, components })`, where `override?: { edition?: Edition; look?: 0 | 1 | 2 }` and `components` (test seam) defaults to `EDITION_COMPONENTS`
  - `EDITION_COMPONENTS: Partial<Record<Edition, React.LazyExoticComponent<React.ComponentType<EditionProps>>>>` (empty now; each edition task adds `React.lazy(() => import('./<edition>/<Name>Edition'))`, rendered inside `Suspense`)
  - `previewOverride(params: Record<string, string | undefined>, allowed: boolean): { edition?: Edition; look?: 0 | 1 | 2; sample: 'full' | 'worst' | null } | null` (`?sample=1` → `'full'`, `?sample=worst` → `'worst'`)
  - `endCreditsUnlocked(year: number, now: Date): boolean` (in `lib/endCredits.ts`)
  - `previewAllowed(): boolean` = `__DEV__ || process.env.EXPO_PUBLIC_END_CREDITS_PREVIEW === '1'`
  - `SAMPLE_REVIEW: YearReview` (full data, numbers from the mockup: 412 h, Night Shift 61 h / 86 eps, months `[22,18,30,26,34,28,31,40,36,58,48,41]` h)
  - `WORST_CASE_REVIEW: YearReview`: a 48-character non-Latin #1 title, no posters, one show, zero movies, no `months`, no `hour_counts`, `accent_color: null`

Behaviour: `tint` is set to `'#3a6ea5'` until Task 11. With no component registered for the edition, `EditionPlayer` renders `EndCreditsStory`. Today's route behaviour (loading, error, "No credits to roll yet") is unchanged. `?sample=1` / `?sample=worst` (preview only) skip the fetch and play `SAMPLE_REVIEW` / `WORST_CASE_REVIEW`.

- [ ] **Step 1: Write the failing tests**
  - `previewOverride({ edition: 'terrain', look: '2' }, false)` → `null`.
  - With `true` → `{ edition: 'terrain', look: 2, sample: null }`; `{ sample: 'worst' }` with `true` → `sample: 'worst'`.
  - `{ edition: 'nope' }` → edition `undefined`.
  - `EditionPlayer` with year 2026 renders `EndCreditsStory`.
  - With year 2027 and an empty registry, it renders `EndCreditsStory`.
  - With a stub registered for `terrain`, year 2027 renders the stub with `vol 1, look 0`.
  - Year 2039 renders the stub with `look 2`.
  - Override `{ edition: 'terrain', look: 1 }` on year 2026 renders the stub with `look 1`.
  - `endCreditsUnlocked`: the spec's "Jest, season lock" cases.
  - The route for a locked year renders "Your 2027 End Credits arrive Dec 1" and does not call `useEndCreditsReview` with that year (pass `null`).
  - Year in Review in July 2027 shows that line instead of the play button for 2027, and still shows the play button for 2026.
  - Importing `EditionPlayer` does not require any `components/endCredits/<edition>/` module (assert with `jest.isolateModules` and a `jest.mock` factory that throws for each edition path).
- [ ] **Step 2:** Run `npx jest __tests__/endCreditsPreview.test.ts __tests__/endCreditsEditionPlayer.test.tsx`. Expected: FAIL (modules not found).
- [ ] **Step 3:** Implement the four files. In `app/end-credits.tsx`, replace the direct `<EndCreditsStory …/>` with `<EditionPlayer … year={year} override={previewOverride(params, previewAllowed())} />`. Widen `useLocalSearchParams` to `{ year?, edition?, look?, sample? }`.
- [ ] **Step 4:** Run the same jest command and the existing `__tests__/endCredits.test.ts`: PASS. Run `npm run typecheck`: clean.
- [ ] **Step 5:** Log; commit `feat(end-credits): edition switch, preview override, sample year`.

---

### Task 3: Shared shells, labels, tint maths, fonts

**Files:**
- Create: `client-mobile/components/endCredits/shells/TapStoryShell.tsx`
- Create: `client-mobile/components/endCredits/shells/PagerShell.tsx`
- Create: `client-mobile/components/endCredits/shells/ScrollShell.tsx`
- Create: `client-mobile/components/endCredits/shells/useCardChange.ts`
- Create: `client-mobile/components/endCredits/EditionChrome.tsx` (vol label, close button, dots/bars)
- Create: `client-mobile/lib/endCreditsA11y.ts`, `client-mobile/lib/endCreditsTint.ts`
- Do not modify `components/EndCreditsStory.tsx` (2026 stays unchanged); `cardLabel` is new code.
- Test: `client-mobile/__tests__/endCreditsShells.test.tsx`, `client-mobile/__tests__/endCreditsA11y.test.ts`, `client-mobile/__tests__/endCreditsTint.test.ts`

**Interfaces:**
- Consumes: `creditCards`, `CreditCard`, `primeTime`, `daysAndHours`, `watcherType` from `lib/endCredits.ts`.
- Produces:
  - `interface ShellProps { cards: CreditCard[]; renderCard(kind: CreditCard, index: number, active: boolean): React.ReactNode; cardMs?: number; onIndexChange?(i: number): void }`
  - `TapStoryShell(props: ShellProps)`: tap left third = back, right = next, hold = pause, auto-advance `cardMs` (default 6500)
  - `PagerShell(props: ShellProps & { axis: 'x' | 'y'; peek?: boolean })`: paging; for `axis 'x'` the pan has `failOffsetY [-12, 12]`; dots labelled "Card n of N"
  - `ScrollShell(props: ShellProps & { mode: 'roll' | 'parallax'; header?: React.ReactNode })`: `roll` auto-scrolls 45 pt/s after 1.5 s idle; `parallax` drives the hero offset and a header fade
  - `useCardChange(index: number, label: string)`: fires `Haptics.selectionAsync()` and `AccessibilityInfo.announceForAccessibility(label)`
  - `useEndCreditsEnv(): { reduceMotion: boolean; screenReader: boolean }` (in `useCardChange.ts`)
  - `cardLabel(kind: CreditCard, r: YearReview, theater?: TheaterYear): string`. Final values only. New code; `EndCreditsStory` is not touched.
  - `contrastRatio(a: string, b: string): number` (WCAG relative luminance)
  - `overlayAlphaForWhite(tint: string): number`: the smallest black overlay alpha (0–0.8, step 0.02) that makes white on `tint` ≥ 4.5:1
  - `fallbackTint(tmdbId: number): string`: HSL(hue = tmdbId·137.508 mod 360, 55%, 45%) as `#rrggbb`
  - `resolveTint(r: YearReview): string`: `r.accent_color ?? fallbackTint(r.top_shows[0]?.tmdb_id ?? 0)`

- [ ] **Step 1: Write the failing tests**
  - Shells, using fake timers:
    - `TapStoryShell` advances after `cardMs`.
    - It does not advance when the screen reader is on.
    - Switching the screen reader on mid-card stops the timer.
  - Every shell exposes `accessibilityActions` `increment`/`decrement` that move the index.
  - Every shell's active card has exactly one `accessible` element whose label equals `cardLabel(kind, …)`.
  - `ScrollShell mode='roll'` does not auto-scroll when Reduce Motion is on.
  - `PagerShell axis='x'` dots have labels `Card 1 of 3` … `Card 3 of 3`.
  - Memory: with 10 cards at index 5, every shell has called `renderCard` only for indexes 4, 5 and 6 in the current tree.
  - Background: when `AppState` changes to `background`, `TapStoryShell`'s timer stops and the `active` prop passed to `renderCard` is false. It resumes on `active`.
  - Labels:
    - `cardLabel('time', SAMPLE_REVIEW)` contains `412 hours`.
    - `cardLabel('rhythm', WORST_CASE_REVIEW)` returns a non-empty string without `undefined`/`NaN`.
  - Tint:
    - For each of `#000000`, `#ffffff`, `#ffff00`, `#3a6ea5`, the ratio of white to that tint with `overlayAlphaForWhite` black over it is ≥ 4.5.
    - `fallbackTint(1399)` is stable across calls and matches `/^#[0-9a-f]{6}$/`.
    - `resolveTint({...SAMPLE_REVIEW, accent_color: undefined})` returns `fallbackTint`.
- [ ] **Step 2:** Run `npx jest __tests__/endCreditsShells.test.tsx __tests__/endCreditsA11y.test.ts __tests__/endCreditsTint.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Base the shells on existing patterns:
  - Tap zones and hold from `EndCreditsStory`.
  - Paging, parallax and the 8→20 pill dots from `HeroCarousel`.
  - Header fade from the show page.
  - The previous card keeps its finished state until the next one covers it.
  - `EditionChrome` reserves the indicator gutter: x-dots 40 pt from the bottom below the card, y-dots 4 pt from the right edge.
- [ ] **Step 4:** Run the same command: PASS. Run `npx jest` (whole suite) and `npm run typecheck`: clean.
- [ ] **Step 5:** Log; commit `feat(end-credits): shared shells, card labels, tint contrast`.

---

### Task 4: Skia and the Terrain performance gate

**Files:**
- Modify: `client-mobile/package.json` (via `npx expo install @shopify/react-native-skia`), `client-mobile/app.json` (`version` → next minor)
- Create: `client-mobile/lib/terrain/contours.ts`, `client-mobile/lib/terrain/fields.ts`
- Create: `client-mobile/components/endCredits/terrain/TerrainCanvas.tsx`
- Test: `client-mobile/__tests__/terrainContours.test.ts`

**Interfaces:**
- Produces:
  - `sampleField(f: FieldFn, cols: number, rows: number, t: number, out?: Float32Array): Float32Array` (fills and returns `out` when given; no allocation per frame)
  - `type FieldFn = (x: number, y: number, t: number, beat: number) => number`
  - `contourSegments(grid: Float32Array, cols: number, rows: number, level: number, cell: number): Float32Array` (x1,y1,x2,y2 quads; marching squares with the mockup's `SQ` table)
  - `TERRAIN_LEVELS = 30`, `INDEX_EVERY = 5`, `TERRAIN_CELL = 7`
  - `TG(x, y, cx, cy, s)`: a Gaussian, as in the mockup
  - `TerrainCanvas({ field: FieldFn; look: 0|1|2; tint: string; camera: SharedValue<number> })`: one Skia `<Canvas>`. The worklet recomputes the paths per frame. The "lighter" glow pass is applied for look 0.

- [ ] **Step 1: Write the failing tests**
  - A single centred Gaussian sampled on a 40×40 grid gives a non-empty `contourSegments` at level 0.5.
  - Every segment endpoint is within the 0.5 field radius.
  - Level 2 (above the peak) gives an empty array.
  - A flat field gives an empty array.
  - `sampleField(f, 40, 40, 0, buf)` returns the same `buf` instance.
- [ ] **Step 2:** Run `npx jest __tests__/terrainContours.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Install Skia with `npx expo install @shopify/react-native-skia`. Port `sampleField`, `contourSegments` and `TG` from the mockup's `Terrain` class. Build `TerrainCanvas` and render one card (`time`) in `EditionPlayer` under the preview override.
- [ ] **Step 4:** Run the jest file: PASS. Run `npm run typecheck`: clean.
- [ ] **Step 5 (GATE, the user runs this):** Make an internal or preview build with `EXPO_PUBLIC_END_CREDITS_PREVIEW=1` and write the device checklist `docs/qa/2026-12-11-end-credits-device-checklist.md`. Its first item: open `watchtracker://end-credits?edition=terrain&sample=1` on a mid-range Android and an iPhone with the perf monitor on; it must hold 60 fps for 30 s while dragging.
  - If it misses, step down in this order and re-measure after each step:
    1. `TERRAIN_CELL` 7→9→11 and `TERRAIN_LEVELS` 30→24.
    2. Recompute contours every other frame.
    3. Drop the glow pass.
  - If the last step still misses: **stop and report to the user.** Do not start Task 5.
- [ ] **Step 6:** Log the result with the measured fps; commit `feat(terrain): skia contour canvas and perf gate`.

---

### Task 5: Terrain edition (all cards, three looks, readability, share)

**Files:**
- Create: `client-mobile/components/endCredits/terrain/TerrainEdition.tsx`, `TerrainCards.tsx`, `terrainScale.ts`
- Modify: `client-mobile/components/endCredits/EditionPlayer.tsx` (register `terrain`)
- Modify: `client-mobile/lib/terrain/fields.ts` (one field per card kind)
- Test: `client-mobile/__tests__/terrainEdition.test.tsx`, `client-mobile/__tests__/terrainScale.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `FIELDS: Record<CreditCard, (r: YearReview) => FieldFn>` (landmarks per the spec's mapping table)
  - `hoursPerUnit(maxMonthHours: number): number` = `max / 1.05`
  - `hoursPerRing(maxMonthHours: number): number` = `hoursPerUnit(max) * 0.055`
  - `monthHours(r: YearReview): number[] | null` (`(series_minutes + movie_minutes) / 60`, rounded; null when `months` is missing)
  - `TerrainEdition(props: EditionProps)`

Navigation is a fly-over:
- Camera spring with k = 60. Drag sets `cam = startCam − dx / (width·0.75)`.
- Release clamps to `[0, n−1]` and the nearest card.
- Auto-advance 5600 ms. Hold pauses.
- Reduce Motion: no camera glide; the camera snaps per card.

Readability (spec "Terrain must be readable at a glance"):
- The time card:
  - Month hours above J…D, with the top three in the accent colour.
  - An SVG elevation profile that draws in left to right.
  - The key "Taller = more hours that month".
  - Tiles: busiest month, quietest month, "a typical month".
- topShow: tiles for hours, episodes and share of show time, plus the date range line.
- topShows: pins "Title · N h"; the key "Bigger mountain = more hours · each ring ≈ {round(hoursPerRing)} h".
- Other cards: the value as text on each landmark.

Looks: Contour (dark, rainbow from the tint hue), Heat (thermal ramp), Atlas (ink on paper; labels and keys use the paper colours from the mockup's `.tr.v3` rules).

- [ ] **Step 1: Write the failing tests**
  - `hoursPerRing(58)` rounds to `3`.
  - `monthHours(SAMPLE_REVIEW)` equals `[22,18,30,26,34,28,31,40,36,58,48,41]`.
  - `monthHours({...SAMPLE_REVIEW, months: undefined})` is `null`.
  - With `SAMPLE_REVIEW` and look 0, `TerrainEdition` renders texts `October`, `58 h`, `Taller = more hours that month` and `Night Shift · 61 h`.
  - With `WORST_CASE_REVIEW` it renders every card from `creditCards` without throwing, renders no month labels, and the #1 title's text node has `numberOfLines={1}`.
  - Looks 1 and 2 render without throwing.
- [ ] **Step 2:** Run `npx jest __tests__/terrainEdition.test.tsx __tests__/terrainScale.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Port the field functions and label positions from the mockup (`FIELDS`, `PEAKS5`, the pin and profile markup). The finale share is a 9:16 `ViewShot` of one still map frame plus the vol label and tint.
- [ ] **Step 4:** Run the same command, then `npx jest` and `npm run typecheck`: clean.
- [ ] **Step 5:** Add device checklist items: Terrain all 3 looks; Reduce Motion; VoiceOver/TalkBack; largest font size with `?sample=worst`. Log; commit `feat(end-credits): Terrain edition`.

---

### Tasks 6–10: Mixtape, Roll Credits, Box Office, Late Night, Aurora

Each task follows the same pattern. **Files:**
- `client-mobile/components/endCredits/<edition>/<Name>Edition.tsx` and `<Name>Cards.tsx`
- Register the edition in `EditionPlayer`
- Test: `client-mobile/__tests__/<edition>Edition.test.tsx`

**Steps:**
1. Write the failing tests: SAMPLE renders the copy below; WORST_CASE renders every card without throwing; all 3 looks render; the edition-specific checks.
2. Run them. Expected: FAIL.
3. Implement from the mockup's markup and CSS for that edition, plus the unmocked-card rule from the spec. The finale keeps "Full breakdown" and "Share". Share captures a 9:16 still in the edition's look, carrying the vol label and tint.
4. Run the tests, `npx jest` and `npm run typecheck`: clean.
5. Add device checklist items, log, commit `feat(end-credits): <Name> edition`.

| Task | Edition | Shell | Font | Tinted element | Edition-specific checks (pinned by the test) |
|---|---|---|---|---|---|
| 6 | `mixtape` (also adds `assets/fonts/*.ttf` + OFL files for all four display fonts and `lib/useEditionFont.ts`: `useEditionFont(edition: Edition): boolean`; needs the user's OK to download the fonts) | `TapStoryShell` | Archivo Black | #1 show card background | The #1 card has a scrim view between the kinetic rows and the title. The kinetic rows are `accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"`. SAMPLE renders `412`. |
| 7 | `rollcredits` | `ScrollShell mode="roll"` | Cormorant Garamond | end-frame glow | Billing text ≥ 10 pt. The "Share the poster" button text has `numberOfLines={1}`. With Reduce Motion the scroll offset stays 0 after 5 s of fake time. SAMPLE renders `The End`. |
| 8 | `marquee` | `PagerShell axis="x" peek` | Bebas Neue | ticket top stripe | The pan has `failOffsetY`. Dots sit below the card (the dots container is not a child of any card). Ticket labels ≥ 10 pt. Letterboard rows use `numberOfLines={1}`. Marquee bulbs: a pure `bulbPositions(w, h, inset = 11, gap = 17): {x: number; y: number}[]` runs clockwise with one bulb on each corner and even spacing per side (`n = max(2, round((side − 2·inset) / gap))`), laid out from `onLayout`. Test: for 224×210 the four corners are at (11,11), (213,11), (213,199), (11,199), and no gap differs from its side's gap by > 0.5 pt. SAMPLE renders `NOW SHOWING`. |
| 9 | `channel` | `PagerShell axis="y"` | VT323 | highlighted guide row | Guide rows and their subtitles use `numberOfLines={1}`. Copy: header `TONIGHT` / `PRIME TIME 11 PM`, `★ Night Shift`, `86 eps · 61 h`. The hot row overlay alpha is `overlayAlphaForWhite(tint)`. The chromatic jitter period is ≥ 700 ms. SAMPLE renders `HOURS ON AIR`. |
| 10 | `aurora` | `ScrollShell mode="parallax"` | app type | one of the four lights | Glass cards are `rgba(14,8,36,0.42)` over `BlurView`. The finale title uses lime on that glass. With Reduce Motion the hero translate is 0. SAMPLE renders `Your year, in light.` |

Card-change effects: Late Night plays a static burst plus a haptic; Box Office a haptic per snap; Mixtape, Roll Credits and Aurora follow the shell defaults.

---

### Task 11: Personal tint (backend and client)

**Files:**
- Create: `backend/core/poster_color.py`
- Modify: `backend/core/year_review.py:155` (add `"accent_color"`)
- Modify: `client-mobile/store/watchStore.ts` (`YearReview.accent_color?: string | null`), `client-mobile/lib/useEndCredits.ts` (`load()` sends `accent: 1`; clear the module `cache` Map when `useEndCreditsSeason()` turns null)
- Modify: `backend/core/analytics_views.py` (year-review view: pass `accent=request.query_params.get('accent') == '1'` to `build_year_review`)
- Modify: `client-mobile/components/endCredits/EditionPlayer.tsx` (`tint = resolveTint(review)`)
- Test: `backend/core/tests/test_poster_color.py`, extend `backend/core/tests/test_year_review.py`

**Interfaces:**
- Produces: `dominant_color(poster_path: str | None) -> str | None`.
  - Fetches `https://image.tmdb.org/t/p/w92{poster_path}` with `requests`, timeout 3 s.
  - Pillow: convert to RGB, resize to 24×36, quantize to 5 colours. Pick the most common colour whose HSV saturation ≥ 0.25 and value in 0.2–0.95, else the most common.
  - Returns `#rrggbb`.
  - Cache key `poster_color:{poster_path}`, 30 days, including a cached `None` sentinel for failures.

- [ ] **Step 1: Write the failing tests**
  - A mocked 92×138 image filled with `(58,110,165)` → `#3a6ea5` (±2 per channel).
  - `None` poster → `None`.
  - `requests` raising → `None`.
  - A second call does not call `requests` (mock call count 1).
  - The year review API includes `accent_color` (hex or null) only with `?accent=1`. Without it the key is absent and `dominant_color` is never called (mock call count 0). This is how Year in Review and old app builds call it.
  - Client (jest): `useEndCreditsReview` requests `/analytics/year-review/` with `accent: 1`; Year in Review's `fetchYearReview` does not.
- [ ] **Step 2:** Run `venv/Scripts/python.exe -m pytest backend/core/tests/test_poster_color.py backend/core/tests/test_year_review.py`. Expected: FAIL.
- [ ] **Step 3:** Implement `dominant_color`. `build_year_review(user, year, zone, accent=False)` adds `"accent_color": dominant_color(top["poster_path"]) if top else None` only when `accent` is true with `top = shows[0] if shows else (movies[0] if movies else None)`. On the client, `EditionPlayer` passes `resolveTint(review)`.
- [ ] **Step 4:** Run pytest (the whole `backend/` suite against the baseline), then `npx jest` and `npm run typecheck`: clean.
- [ ] **Step 5:** Log; commit `feat(end-credits): personal tint from the #1 poster`.

---

### Task 12: Final verification and release notes

- [ ] Run `npm run typecheck`, `npx jest` and the full `venv/Scripts/python.exe -m pytest`. Record the pass counts against the baseline in the 4 docs.
- [ ] Complete the device checklist: every edition × 3 looks; Reduce Motion; VoiceOver; TalkBack; largest font size with `?sample=worst`; Terrain 60 fps on mid-range Android and iPhone; share image for each edition.
- [ ] Record in `ROADMAP.md`: Terrain must be in a store build (new app version, not OTA) well before 2027-12-01.
- [ ] Record in `AI_RULES.md` §1 and `context.md`: Skia was added on 2026-12-11.
