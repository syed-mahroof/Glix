# Terrain Night Range Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Terrain's contour map with the approved Night range mountains on all ten cards, three looks and the share image.

**Architecture:** One SkSL shader draws six ranges. Each card is a `Land` (pure numbers) packed into float4 / float4x4 uniforms; the canvas blends the two cards the camera sits between. Cards place their labels from the same constants the lands use.

**Tech Stack:** Expo SDK 54, React Native 0.81, @shopify/react-native-skia 2.2.12, Reanimated 4.1. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-18-terrain-night-range-design.md`. Mockup: `docs/prototypes/2026-12-18-terrain-night-range.html`.

**Execution:** inline in the main session (the shader, data and labels share one coordinate system, so the tasks are tightly coupled), then an independent review of the whole diff.

## Decisions made while planning

- **The shader is one loop with direct lookups**, not six unrolled copies. Measured on the development PC (Intel UHD, Direct3D 11): compile 10.6–14 s → 1.2 s, same pixels, 13–21 ms a frame at 780×1688.
- **Short phones:** the shader works in design units (`y / yScale`), so lands no longer take a scale; labels keep multiplying by `yScale`. The eclipse is corrected back to a circle.
- **Your year's chart height** shrinks when the title needs the room (`monthHeight(top, W, k)`), at most 0.46.
- **Canvas density:** the canvas is laid out at `2 / PixelRatio` of its size and scaled back up, so it draws at most 2 px per pt. The share image draws at 3.
- **Film count** on the card is distinct films (`unique_movies`), as on the finale; `movies_watched` counts rewatches, so "one peak each" could be false.
- **The peak-month pin** no longer forces itself leftwards: a January peak ran off the left edge.

## Global Constraints

- Palettes, words and limits exactly as in the spec ("The picture", "Card by card", "Safety and limits").
- Uniforms are vectors and 4x4 matrices, never arrays. `lib/terrain/*` stays free of react-native and skia imports.
- Skia stays inside `components/endCredits/terrain/`. Other editions, card order, the backend and `package.json` are untouched.
- Screen-reader labels unchanged.

## Review Focus

- Peak month in January or December: the pin stays on screen.
- 1 to 5 shows, 1 to 6 films: no empty or off-screen mountain, and the words match the count.
- No month or hour data: scenery, no chart legend, no NaN.
- 360×640: the chart and its pin stay below the title.
- The shader can't start: gradient in the look's colours, every number still there.

---

### Task 1: Lands and shader

**Files:** Modify `client-mobile/lib/terrain/{fields,shader}.ts`, `components/endCredits/terrain/terrainScale.ts`; Test `__tests__/terrainShader.test.ts`, `__tests__/terrainScale.test.ts`

**Interfaces (produces):**
- `fields.ts`: `interface Land { ranges: number[][]; light: [dawn, dawnX, eclipseR, eclipseY]; chart?: { range: number; first: number; height: number; values: number[] } }`, `LANDS: Record<CreditCard, (r: YearReview, monthH?: number) => Land>`, `MONTH_Y = 1.276`, `MONTH_H = 0.46`, `monthHeight(top, W, k)`, `monthX(i)`, `HOUR_Y = 1.34`, `HOUR_H = 0.5`, `hourX(h)`, `PEAK_XY`, `MOVIE_XY`, `PLATEAU_XY`, `ECLIPSE`, `yScale`.
- `shader.ts`: `TERRAIN_SKSL`, `PackedLand { P0, P1, P2, H0, H1, G, M }`, `packLand(l)`, `blendAt(camera, n)`.

- [ ] Tests first: the shader compiles and every uniform has the size `packLand` sends; **rendered in CanvasKit, the crest at each of the 12 months and 24 hours is within 2 px of its number**; summits sit on `PEAK_XY`; more hours means a wider mountain; 2 shows give 2 peaks plus quiet scenery at the back; no month or hour data gives no chart; `monthHeight` keeps the pin under the title at 360×640.
- [ ] Implement; delete the globe, ring, heartbeat, `hoursPerUnit`, `hoursPerRing`, `scaleMax`.

### Task 2: Canvas, palettes, edition and share image

**Files:** Modify `TerrainCanvas.tsx`, `TerrainEdition.tsx`, `TerrainShare.tsx`, `terrainLook.ts`, `terrainUi.tsx`; Test `__tests__/terrainCanvas.test.tsx` (new)

**Interfaces (produces):** `RANGE_COLORS: string[][]` (look → six colours); `TerrainCanvas({ lands, look, camera, finger?, glow?, paused?, still?, density? })`.

- [ ] Tests first: when `RuntimeEffect.Make` throws, the canvas renders a gradient in the look's colours instead of crashing.
- [ ] Implement: time runs at 30 steps a second after the 1.8 s rise; `still` shows the risen picture with no motion; holding feeds `finger` / `glow`.

### Task 3: Cards and hold

**Files:** Modify `TerrainCards.tsx`, `TerrainDataCards.tsx`, `TerrainMarker.tsx`; Test `__tests__/terrainEdition.test.tsx`

- [ ] Tests first: the new words per card; holding Your day picks hours left to right; January peak pin opens to the right; no hour data shows no legend; film titles for 1, 5 and 24 films.
- [ ] Implement; delete `Profile`, `Pulse`, `rhythmHourXY`, the marker's `centre`.

### Task 4: Prove it

- [ ] `npm run typecheck`, full jest (two shards).
- [ ] Browser: ten cards, three looks, 360×640 / 390×844 / 430×932, sample and worst-case data; contrast from the pixels; swipe, hold, Reduce Motion, share image.
- [ ] Independent review of the diff; fix what it finds; log in the four docs; commit locally.
