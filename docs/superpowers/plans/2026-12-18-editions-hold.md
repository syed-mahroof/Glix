# Hold to look closer: five editions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hold 220 ms on any list or chart in Terrain, Roll Credits, Box Office, Late Night and Aurora to read more about the item under the finger, in each edition's own style, with posters for shows and films.

**Architecture:** One shared file holds the gesture layer, the point source and the picking hook. The two scrolling shells wrap their scroller in that layer and hand each card a source that only fires for the held card. All facts come from one pure, tested module; each edition only formats and draws them.

**Tech Stack:** Expo SDK 54, RN 0.81.5, Reanimated 4.1, react-native-gesture-handler 2.28, expo-image, jest + @testing-library/react-native. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-18-editions-hold-design.md` (binding; its per-card tables are the copy). Look reference: `docs/prototypes/2026-12-18-editions-hold-try.html`.

**Execution:** Task 1 in the main session (everything depends on it). Tasks 2 to 6 by `sonnet-builder`, which touch separate folders and may run side by side. Builders do not commit; the main session reads each diff, then commits.

## Global Constraints

- Hold starts after 220 ms; moving more than 10 pt first cancels it. No page movement while held.
- Existing swipes, scrolls, taps, dots, ✕ and finale buttons keep working. Share images unchanged.
- Genre counts are "plays"; `%` is "of your top genres". Film length is `minutes_watched / watches`. Singulars respected.
- Posters: shows and films only, `w185`, never over the held line, no frame without a `poster_path`.
- Reduce Motion: every change is instant. Markers, subtitles, banners and posters are hidden from screen readers.
- Nothing drawn for hold is visible or touchable when not holding (`pointerEvents="none"`).
- Locked stack, existing style of each file, smallest diff. Never commit `.claude/launch.json` or QA files.

## Review Focus

1. Missing data: a show with no minutes, a film with no date or `watches: 0`, a genre list of one → the part is left out, never `NaN`, `null` or `0 h`.
2. Long titles (the Japanese worst-case title) in the flag, banner and flaps → cut with an ellipsis inside the box, figures never cut.
3. Two cards half visible in Roll Credits or Aurora → only the card under the finger reacts.
4. Long press on Share or Full breakdown → the button still works; no hold starts.
5. Release, card change or leaving the screen mid-hold → readout cleared, scrolling unlocked, page aligned.

---

### Task 1: Shared hold, facts, shells, play/pause

**Files:**
- Create: `client-mobile/components/endCredits/shells/hold.tsx`, `client-mobile/lib/endCreditsFacts.ts`
- Modify: `shells/PagerShell.tsx`, `shells/ScrollShell.tsx`, `shells/types.ts`, `EditionChrome.tsx`, `lib/endCreditsA11y.ts`, `mixtape/mixtapeCharts.tsx`, `mixtape/mixtapeUi.tsx`, `mixtape/MixtapeEdition.tsx`
- Test: `__tests__/endCreditsHold.test.tsx`, `__tests__/endCreditsFacts.test.ts`

**Interfaces (Produces):**

```ts
// shells/hold.tsx
export type Pt = { x: number; y: number };
export interface HoldSource { get(): Pt | null; subscribe(fn: () => void): () => void }
export const NO_HOLD: HoldSource;
export const HoldCtx: React.Context<HoldSource>;                 // the shells provide it per card
export function useHoldStore(): HoldSource & { set(p: Pt | null, card?: number): void; forCard(i: number): HoldSource };
export function nearest(rects: { x; y; w; h }[], p: Pt, axis: 'x' | 'y' | 'xy'): number;   // -1 for none
export function useHoldPick(count: number, axis: 'x' | 'y' | 'xy', hold?: HoldSource): { refs: RefObject<View>[]; picked: number };
export function HoldLayer(p: { canHold(x: number, y: number): number /* worklet: card index or -1 */; enabled: boolean; scrollAxis: 'x' | 'y'; onHold(p: Pt | null, card: number): void; children }): JSX.Element;
export function HoldPoster(p: { path: string | null | undefined; w: number; style?: object }): JSX.Element | null;  // w × 1.5w, testID "hold-poster"
export function usePosters(active: boolean, paths: (string | null | undefined)[]): void;                           // prefetch once per activation
// shells/types.ts  ShellProps gains  holdable?(kind: CreditCard): boolean   (absent = no hold layer at all)
// ScrollShell gains  playing?: boolean = true
// EditionChrome.tsx
export function PlayPause(p: { playing: boolean; onToggle(): void; color?: string }): JSX.Element;  // 44×44, label "Pause" / "Play"
// lib/endCreditsFacts.ts
export const plural: (n: number, word: string) => string;
export const dayOf: (iso?: string | null) => string | null;                  // "Mar 3"
export const hm: (min: number) => string;                                     // "2 h 18 min", "2 h", "45 min"
export interface ShowFact { id: number; title: string; poster: string | null; hours: number | null; episodes: number; dates: string | null }   // dates "Mar 3 → Nov 28" or "Mar 3"
export interface FilmFact { id: number; title: string; poster: string | null; minutes: number; dates: string | null }                          // minutes per viewing, 0 if unknown
export interface GenreFact { genre: string; pct: number; plays: number }
export interface MonthFact { name: string; hours: number; episodes: number; movies: number }
export function showFact(r: YearReview, s: TopShow): ShowFact;
export function filmFact(t: YearReviewTitle): FilmFact;
export function genreFacts(r: YearReview): GenreFact[];
export function monthFacts(r: YearReview): MonthFact[] | null;               // 12 entries, full month names
// lib/endCreditsA11y.ts
export function detailLabel(kind: CreditCard, r: YearReview, theater?: TheaterYear): string;  // '' when nothing to add
```

- [ ] Failing tests: facts (rewatched film halves, `watches: 0`, same-day dates, one genre = 100 %, months out of order), `detailLabel` per kind, `nearest` on all three axes, hold pan activates and reports then clears, `canHold` -1 fails the gesture, pager `scrollEnabled` false while held and re-aligned after, ScrollShell picks the card under the finger, `playing={false}`, PlayPause labels.
- [ ] Run them: they fail. Implement. Run: they pass, and the existing shell and Mixtape suites still pass.
- [ ] Web check: hold and slide in Box Office (x), Late Night (y) and Roll Credits; page offset identical before and after.
- [ ] Commit.

### Task 2: Terrain

**Files:** Modify `terrain/TerrainEdition.tsx`, `TerrainCards.tsx`, `TerrainDataCards.tsx`, `terrainUi.tsx`; create `terrain/TerrainMarker.tsx`; test `__tests__/terrainEdition.test.tsx`.

**Consumes:** `useHoldStore`, `HoldCtx`, `nearest`, `HoldPoster`, `usePosters`, facts, `detailLabel`, `PlayPause`.

- [ ] Failing tests, with `fireGestureHandler` on the hold pan (`withTestId('terrain-hold')`): time card at month 10's x shows `58 hours · 87 episodes`; topShows at `PEAK_XY[0]` shows `61 hours · 86 episodes` and its dates; rhythm shows `9 pm` and `48 plays`; release removes the flag; Pause stops auto-advance after 5600 ms and Play resumes with the time left; hold on the intro still pauses the timer; the label includes `October 58 hours`.
- [ ] Replace `Gesture.LongPress` with `Gesture.Pan().activateAfterLongPress(220)` in the same race: start and move call `store.set({ x: e.x, y: e.y })`, finalize calls `store.set(null)`; `setHeld` as today.
- [ ] `TerrainMarker({ pal, reduce, points, axis, headBottom, centre? })` where `points: { x: number; y: number; title: string; lines: string[]; poster?: string | null }[]` are in layer points. It subscribes to `HoldCtx`, draws crosshair, ring and flag per the spec, and reports the picked index through `onPick(i)` so the card can fade or hide its pins.
- [ ] Tests pass. Report.

### Task 3: Roll Credits

**Files:** Modify `rollcredits/RollCreditsEdition.tsx`, `RollCards.tsx`, `rollUi.tsx`; test `__tests__/rollCreditsEdition.test.tsx`.

- [ ] Failing tests: holding the line "Running time" shows `17 days and 4 hours, end to end.`; a show line shows `34 hours, 52 episodes. Jan 10 to Sep 2.` and its poster; a genre shows `plays` and no poster; release clears; Pause/Play appears, is hidden under Reduce Motion, on the last card and with a screen reader.
- [ ] `Page` gains `facts: ({ text: string; poster?: string | null } | null)[]`, runs `useHoldPick(facts.length, 'y')`, and provides refs and the picked index to its `Lead` and `Cr` lines by index. It reports the picked fact and the line's bottom edge to the edition through `RcCtx.say`.
- [ ] The edition draws one `Subtitle` overlay (subtitle, film frame, dark backing), outside the shell, `pointerEvents="none"`. The frame moves under the chrome when the line's bottom is below `height - 212`.
- [ ] Tests pass. Report.

### Task 4: Box Office

**Files:** Modify `marquee/MarqueeEdition.tsx`, `MarqueeCards.tsx`, `marqueeUi.tsx`; test `__tests__/marqueeEdition.test.tsx`.

- [ ] Failing tests: holding HOURS shows `17 DAYS 4 H`, releasing shows `412`; a title row shows `34 H · 52 EPISODES` and the lit frame with its poster; a genre row shows `22% · N PLAYS` and no frame; every tile-row fact is at most 12 characters for both fixtures; a row with no second fact never changes.
- [ ] `Flap` gains `alt?: string | null; flipped?: boolean`: tiles scale to 0 on Y, text swaps, tiles open (250 ms in all, stagger at most 8 ms per tile); instant under Reduce Motion. Rows keep a fixed height. `Letterboard` rows take `{ text, alt?, poster? }`.
- [ ] `PosterFrame` under the board per the spec, sized from the free space below the board (measured with `onLayout`), hidden under 60 pt; the card's `Note` hides while a poster shows.
- [ ] Tests pass. Report.

### Task 5: Late Night

**Files:** Modify `channel/ChannelEdition.tsx`, `ChannelCards.tsx`, `ChannelGuide.tsx`, `channelUi.tsx`; test `__tests__/channelEdition.test.tsx`.

- [ ] Failing tests: holding the guide's hot row shows the banner with `NIGHT SHIFT`, `61 hours · 86 episodes` and dates; Movie night shows `Longest:`; Off air shows no banner; a film shows `2 h 18 min long`; a genre shows no poster; the banner moves under the top chrome when the picked row's bottom is below the banner's top; release clears.
- [ ] `GuideRow` gains `info?: { title: string; lines: string[]; poster?: string | null }`; `Lines` and `GenreMap` take the same `info` per row.
- [ ] `InfoBanner` in `channelUi.tsx`, drawn inside the card, `pointerEvents="none"`, slides 180 ms in and 120 ms out, instant under Reduce Motion.
- [ ] Tests pass. Report.

### Task 6: Aurora, and Mixtape's two figures

**Files:** Modify `aurora/AuroraEdition.tsx`, `AuroraCards.tsx`, `auroraCharts.tsx`, `mixtape/MixtapeCards.tsx`; tests `__tests__/auroraEdition.test.tsx`, `__tests__/mixtapeEdition.test.tsx`.

- [ ] Failing tests: holding June shows `28` and `hours in June`, releasing shows `412`; a top-show row shows `52 eps`; taste shows the genre and `22% of your top genres · N plays`; rhythm shows `9 pm · 48 plays`; big screen shows `4 trips in July`. Mixtape: genre bubble and label say `plays`; a film with `watches: 2` shows half its minutes.
- [ ] `Ribbon`, `Ranked` and `Rings` take `onPick?(i: number)` and light the picked item with the peak's accent glow while the rest dims.
- [ ] Tests pass. Report.

### Task 7: Prove it

- [ ] `npm run typecheck`; full jest in two shards.
- [ ] Opus reads the whole branch diff against the spec and the Review Focus list.
- [ ] Web: every edition and look at 360×640, 390×844, 430×932 with the full and worst-case samples: hold, slide, release, swipe, buttons. Remove all QA changes after.
- [ ] Dated entry on top of `context.md`, `ROADMAP.md`, `PROJECT_STATUS.md`, `AUDIT.md`, with the phone checks listed as unverified. Commit locally.
