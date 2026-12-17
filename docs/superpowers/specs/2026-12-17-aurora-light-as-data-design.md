# Aurora: "Light as data" redesign

Date: 2026-12-17 · Branch: `feat/end-credits-editions` · Edition: Aurora (2032, looks Northern / Dusk / Prism)
Mockup: `docs/prototypes/2026-12-17-aurora-directions.html`, direction A.

## Why

The user finds the built Aurora "more simple, not much good based on the content and the boxes". Almost every card is the
same template: a small label, one big word, two to four plain text lines (`Section` in `AuroraCards.tsx`). The other five
editions each have a visual idea that carries the data (terrain map, cassette, credits, letterboard, TV guide); Aurora has
none. The user picked direction A: keep Aurora's calm glass mood, but every card draws its numbers **in light**.

Success: every card except intro, type and finale shows at least one chart or poster built from the user's own data, and the
edition still feels calm, readable and smooth.

## Goals

- Replace the plain text lists with light-drawn data: month ribbons, ranked light bars, genre rings, an hour-of-day ribbon.
- Bring back the two mockup touches the build dropped: the hours number counts up when the card opens, and the lights look
  like soft curtains, not separate blobs.
- Work in all three looks, with Reduce Motion, screen readers and worst-case data (long titles, empty or missing data).

## Non-goals

- The other five editions (separate pass, one edition at a time, after this).
- The finale card, the share image (`AuroraShare.tsx`) and the shell (`ScrollShell` parallax) stay as they are.
- No backend change: every value below already comes in `YearReview` / `TheaterYear`.
- No new dependency. Use Views, `react-native-svg` and Reanimated, which Aurora already uses.

## Anti-goals (a failure even if it works)

- Busy or loud: no particles, no confetti, no constant motion on the charts. Charts animate once when their card opens.
- Text hard to read over the light, in any look (Prism is light glass with dark ink).
- Frame drops on scroll. Animate only `transform` and `opacity`; never width or height.

## Approaches considered

| | Idea | Trade-off |
|---|---|---|
| **A · Light as data (picked)** | Keep glass cards; draw numbers as glowing bars, rings and lit posters | Richest data and keeps Aurora's mood; most new drawing code |
| B · Posters lead | Poster wall, #1 poster as the sky | Most colourful, but hours/rhythm cards have no posters and it echoes the 2026 Poster Wall |
| C · Editorial, no boxes | Thin type straight on the light, fine line charts | Calmest, but least colourful and risky contrast on moving light |

## The design, card by card

Card order and which cards appear stay exactly as `creditCards()` decides today.

### Shared building blocks (new, in `aurora/`)

1. **`Ribbon`**: a row of N vertical bars from an array of numbers.
   - Bar height = value / max. A zero bar still shows a 3 pt stub so the row reads as a timeline.
   - The peak bar is drawn in `pal.accent` with a glow. Every other bar is `pal.ink` at low opacity (≈0.35 dark looks, ≈0.25 Prism).
   - The glow is a wider, translucent copy of the bar behind it, not `shadow*`, so Android glows too.
   - Labels under the bars: single letters `J F M …` for 12 months; `12a 6a 12p 6p` under 24 hours.
   - Entrance: each bar grows with `scaleY` from the bottom, ease-out, about 1.1 s, about 40 ms stagger, once when the card becomes active (`useAu().active`). Under Reduce Motion bars are drawn at full height with no animation.
2. **`LightBar`**: a thin horizontal bar (4 pt) whose length is a share. It uses the same glow trick and grows with `scaleX` from the left.
3. **`CountUp`**: the big number counts from 0 to its value over about 1.2 s, ease-out, when the card opens. Under Reduce Motion it shows the final value at once.
   - Only the number re-renders, never the whole card.
   - Screen readers always get the final value.
4. **Curtain lights** (`Sky` in `auroraUi.tsx`): the four lights become larger, tall ellipses that overlap, so the sky reads as curtains.
   - Keep the radial-gradient approach (no blur filter).
   - Keep today's drift timings, the pause rules and the personal tint as light 1.
   - Tune the opacity so the glass text still meets contrast.

### Cards

| Card | Today | New |
|---|---|---|
| intro | Big thin year, two lines | Unchanged (curtain sky only) |
| time | Big hours, split bar series/films | `CountUp` hours, then a `Ribbon` of 12 months. A bar's value is `series_minutes + movie_minutes` from `r.months`. Caption: "**{Month}** glowed brightest: **{N} h**". Small line under it: "Series 74% · Films 26%" |
| topShow (#1) | Tilting poster + % ring | Unchanged, plus a soft light halo behind the poster in the poster tint (`tint`) |
| topShows | One big title + 3 text rows | **Fan** of up to 3 posters (#1 centre, #2 left, #3 right, tilted, smaller and dimmer), lit by a halo. Below them a glass list of ranks 1–5: number, title, `LightBar` sized by minutes, then "{h} h" |
| movies | "N films" + 4 text rows | Big "N films". Then the same ranked list for up to 4 films (`top_movies`, else `watched_movies`), each with a small poster thumbnail and a `LightBar` |
| bigScreen | "N trips" + 3 text rows | Big "N trips", then a `Ribbon` of `theater.stats.by_month`. Caption: favourite night, plus films and hours in the dark on one line |
| taste | Genre name + 4 text rows | Heading "Mostly {genre}". Then **rings**: one concentric ring per genre, up to 5, with arc length = that genre's share of the listed genres' total count. Below: a legend with a dot, the genre and the %. Ring colours: `accent`, `accent2`, then `lights[0..2]` |
| rhythm | Prime time + 3 text rows | Big prime time (`primeTime()`), then a 24-bar `Ribbon` of `hour_counts` with the peak hour lit. Below: one row of three small stats: longest streak, active days, biggest month |
| type | Title + blurb | Unchanged |
| finale | Glass summary + buttons | Unchanged |

### Rules for every chart

- **Missing or empty data drops the chart, never the card.** If `months`, `hour_counts`, `by_month` or the minutes are missing or all zero, hide that chart and fall back to today's content for that card. For example, the time card keeps its split bar.
- **Ranked list minutes:** use the title's `minutes_watched`, matched from `watched_shows` / `watched_movies` by `tmdb_id`. If a title has no match, size its bar by `episodes_watched` relative to #1, and show "{n} ep" instead of hours.
- **Screen readers:** each chart is one element with a sentence label, and the bars inside are hidden from it. Examples:
  - "Hours by month. September was highest, 187 hours."
  - "Top genres: Sci-Fi 38%, Drama 24%, …"
- **Long titles:** wrap to at most 2 lines, then ellipsis. Numbers never truncate. Posters without art use today's `tint` block.
- **Layout:** each card fits from 360×640 to 430×932 without overlapping the close button or the dots. Use `Page`'s existing gutters, and no fixed offsets.

### Settled after the builder check (my calls, correct me if wrong)

- **bigScreen ribbon** plots `theater.stats.by_month` as it comes: a `number[]` of 12 monthly counts. The peak month is the busiest one.
- **Replay:** charts and `CountUp` replay every time their card becomes active, exactly like today's `useFill` and `Rise`. No persisted "played" flag.
- **topShows** repeats #1, because the card is "your top 5".
  - The fan shows the first 3 titles, or fewer if there are fewer.
  - The list shows up to 5.
  - `creditCards()` is unchanged: the card already needs 2 or more watched shows.
- **Genre %** is each genre's share of the listed `top_genres` (max 5), and the rings and the legend use the same numbers.
  - The legend heading reads "of your top genres", so it doesn't claim a share of everything watched.
  - A single genre filling a full ring is fine.
- **Peak:** the first maximum wins ties. If every value is zero, the ribbon has no peak and the chart falls back, per the data rules above.
- **Time zone:** the rhythm labels use the hours as given (`hour_counts` is already the user's local hour). Add no time-zone note.

## Constraints

- Locked stack and design system: Expo SDK 54, Reanimated 4, react-native-svg, expo-blur, expo-image. Use the existing `PALS` colours only.
- Aurora runs only in season (Dec–Jan). Nothing here adds network, storage or timers outside the open screen.
- Glass stays mounted only for the active card ±1, as today. The lights keep pausing when the screen is inactive.

## Checks (what "done" means)

- Jest render tests:
  - the ribbon draws 12 bars and marks the right peak;
  - each card falls back correctly when its data is empty;
  - ranked bars use minutes, and the episode fallback works;
  - rings sum correctly and cap at 5;
  - each chart has its a11y label;
  - Reduce Motion shows final values;
  - worst-case data (long titles, 0/1 values, "1 hour" singular).
- `npm run typecheck` and the full `npx jest` pass.
- Browser check with the temporary QA route (never committed):
  - all 3 looks at 360×640, 390×844 and 430×932, with worst-case data;
  - no overlap or cut-off text;
  - 60 fps while scrolling cards.
- Log the change atop the four docs; commit locally only.

## Left to the builder

- Exact bar widths and gaps, the fan's tilt angles, and the ring stroke width, within the mockup's look.
- Whether `Ribbon`, `LightBar` and `CountUp` live in `auroraUi.tsx` or a new `auroraCharts.tsx`.
