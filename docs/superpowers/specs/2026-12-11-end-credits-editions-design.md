# End Credits editions: a new look every year (2026-12-11)

Mockup the user approved: `docs/prototypes/2026-12-11-end-credits-editions.html` (open it in a browser; every phone in it is live). This spec builds on `2026-12-02-end-credits-design.md`, which still holds for everything not changed here.

## Intent

End Credits shipped in 2026 as one design (the poster-wall story). The user wants it to feel like an annual event that is **new every year without anyone redesigning it every year**: a set of distinct editions, built once, that the app rotates through on its own, year after year.

What success looks like to the user:
- Every year looks and moves differently from the year before, and it keeps feeling fresh when an edition comes back.
- *(Order reshuffled on 2026-12-18 at the user's request: 2027 now opens with Box Office and Terrain plays in 2031; see Schedule.)* The flagship is **Terrain**, inspired by Spotify's 2026 Wrapped (topographic contour lines, a dark premium ground, colourful morphing shapes that move to a rhythm).
- Everything is built now, so future years need no design or code work.

## Goals

1. Six editions, each with its own visual language, motion and **way of moving through the cards**.
2. A fixed schedule: which edition and which look a year gets is a pure function of the year.
3. Three looks per edition (Vol 1/2/3), so the first 18 years (2027–2044) never look like an earlier one.
4. A personal tint: each viewer's #1 show colours one hero moment per edition, so no two people's End Credits look the same.
5. Same data, same cards and same rules about which cards appear as today (`lib/endCredits.ts::creditCards`).

## Non-goals

- No change to the season window (1 Dec – 15 Jan), the banner or what data is fetched (except the optional `accent_color`, below). The one entry-point change is the season lock below.
- No server-driven or remotely configured editions. The schedule lives in the app.
- No music, audio or video export.
- No new edition for 2026: 2026 and every earlier year keep today's poster-wall story, unchanged.

## Anti-goals (a failure even if it works)

- Two years in a row looking alike.
- Any edition that drops frames on a mid-range Android phone. The current story is smooth, and a worse one is not acceptable.
- An edition that ignores Reduce Motion or keeps auto-advancing for screen-reader users.
- Copying Spotify: no Spotify name, logo, fonts, colours or layouts. Terrain takes the *idea* (living contour lines) and makes it Glix's own.
- Breaking the current story for 2026 and earlier years, or for older app builds.

## Constraints

- Expo SDK 54, RN 0.81, Reanimated 4, Gesture Handler, expo-haptics, expo-blur, expo-linear-gradient, react-native-svg and expo-font are already installed (`client-mobile/package.json`).
- The stack is locked (`WATCHTRACKER_AI_PLAYBOOK/AI_RULES.md` §1). **Terrain uses `@shopify/react-native-skia`, the one new dependency. The user approved adding it on 2026-12-11.** Install the version Expo SDK 54 pins (`npx expo install @shopify/react-native-skia`) and record the addition in `AI_RULES.md` §1 and `CONTEXT.md`.
- Design system: the app's chrome stays on the locked system. Inside the End Credits player, each edition deliberately uses its own palette and type, because it is a seasonal event. The user approved this through the mockup. Glix lime `#E4FA1A` stays the primary CTA colour in every edition except where a look's palette replaces it (Box Office Vol 3 gold, Atlas ink).
- Old app builds keep working: they ignore any new backend field and keep showing the poster-wall story.

## How it works

### Schedule (pure, `lib/endCredits.ts`)

```
EDITIONS = [marquee, aurora, mixtape, channel, terrain, rollcredits]   // block 0 order
FIRST = 2027, N = 6
editionFor(year):  year < 2027 → 'posterwall'
                   i = year - 2027, block = floor(i / N)
                   block 0 → EDITIONS[i]                               // 2027 Box Office … 2032 Roll Credits
                   block b > 0 → seeded Fisher-Yates shuffle of EDITIONS (seed = b);
                                 if it opens with the edition that closed block b-1, swap its first two
lookFor(year):     block = floor((year - 2027) / N) → { vol: block + 1, look: block % 3 }
```

- The seeded generator and the swap rule are exactly the mockup's (`seeded`, `blockOrder` in the prototype script). The first six years were reshuffled on 2026-12-18 at the user's request: 2027 Box Office, 2028 Aurora, 2029 Mixtape, 2030 Late Night, 2031 Terrain, 2032 Roll Credits, then the shuffled blocks.
- The edition depends only on **the review's year**, not on today's date. Replaying 2027 from Year in Review in 2031 still shows Box Office Vol 1. Time zones don't matter because the year comes from the route, as it does today.
- Everyone sees the same edition and look in the same year (shared cards look like one campaign). Only the personal tint differs.

### Season lock (user decision, 2026-12-11)

End Credits only arrives in its season. A year's End Credits, and with it that year's new edition, opens only from 1 Dec of that year:
- `endCreditsUnlocked(year, now)` is true when `year < now`'s calendar year (a finished year), or when `year === endCreditsYear(now)` (1 Dec – 15 Jan). Otherwise it is false (the current unfinished year, or any future year).
- The banner shows only in the season, as today.
- Year in Review: for a locked year, the "Play your {year} End Credits" button becomes a quiet, non-pressable line, "Your {year} End Credits arrive Dec 1". Finished years keep the play button all year.
- `/end-credits` for a locked year shows the same line instead of playing, and fetches nothing. With no `?year=` outside the season, it uses the current year and so shows the line.
- The device's local date decides, the same as `endCreditsYear` today.
- The preview override (dev and preview builds) ignores the lock.

### Editions

Each edition renders **all ten card kinds** from `creditCards()` (intro, time, topShow, topShows, movies, bigScreen, taste, rhythm, type, finale) and skips the same ones the current story skips. The mockup shows 4–5 cards per edition. The rest follow the edition's language as described below.

| Edition | First year | How you move | Vol 1 / Vol 2 / Vol 3 |
|---|---|---|---|
| **Terrain** | 2027 | Fly-over: tap or swipe sideways, and the camera glides across one continuous map to the next landmark. Dragging tracks the finger 1:1 and springs to the nearest card. Auto-advances. | Contour (dark, glowing rainbow lines) / Heat (thermal fill) / Atlas (ink on paper) |
| **Mixtape** | 2028 | Tap stories, as today: tap right or left, hold to pause, auto-advance. | Original (plum, pink, blue, lime; circle wipe) / B-Side (cream paper, cassette reels, tape-slide cut) / Remix (black and neon, outlined blobs, gradient type, shutter cut) |
| **Roll Credits** | 2029 | One continuous vertical scroll that rolls by itself. The finger scrubs it, and it rolls on 1.5 s after release. | Premiere (sepia film) / Noir (black and white, rain, blind shadows) / Technicolor (red leader, curtains part, gold type) |
| **Box Office** | 2030 | Paged horizontal carousel. The next card peeks in, neighbours tilt and scale, pill dots widen, with a selection haptic per card. Same feel as `HeroCarousel`. | Lobby (velvet and gold bulbs) / Drive-in (night sky, neon) / Premiere Night (black and gold, red carpet, flashes) |
| **Late Night** | 2031 | Vertical reels, one full-screen page per card. A static burst and a haptic on every change. | Broadcast (colour bars, phosphor) / VHS (PLAY osd, tracking noise, date stamp) / Teletext (page header, primary blocks, double-height type) |
| **Aurora** | 2032 | Free-scrolling story. The hero drifts away in parallax, and a glass title bar fades in after it (same pattern as the show page header). Sections play as they come into view. | Northern (lime, teal, violet light) / Dusk (sunset that sinks as you scroll) / Prism (light mode, rainbow glass edges) |

**Terrain's card-to-landmark mapping.** One field function per card kind, blended while the camera moves, as in the prototype `FIELDS`:

| Card | Landmark |
|---|---|
| intro, finale | A rippling globe of rings |
| time | A range of 12 peaks, one per month, heights from `months[].series_minutes + movie_minutes`, with the biggest month pinned |
| topShow | One summit, with the #1 poster floating on it and pulse rings |
| topShows | Up to five peaks, ranked by height and pinned with labels |
| movies | A scatter of small cones, one per top movie |
| bigScreen | A single crater ring with the visit count |
| taste | One plateau per top genre, sized by count |
| rhythm | A 24-bump ring from `hour_counts`, with prime time pinned |
| type | A globe with heavier ripple and the archetype title |

Every fifth contour line is thicker. The map pulses with a soft double "heartbeat" and rises under the finger.

**Terrain must be readable at a glance (user feedback, 2026-12-11).** The contour map is the mood. The numbers carry the meaning, so nobody has to read heights from rings:
- **Numbers as text.** Every landmark carries its real value as a label: month hours under each peak, hours on each top-show pin, the visit count on the crater, the share on each genre plateau.
- **Top three months** are highlighted in the accent colour.
- **Elevation profile.** The time card adds a side-view mountain line (an area chart of the 12 months) that draws in left to right above the month numbers. Height is then visible even though the map is seen from above.
- **One line key** per data card in plain words, e.g. "Taller = more hours that month" or "Bigger mountain = more hours · each ring ≈ 3 h".
- **Plain-language tiles** for the headline facts: busiest month, quietest month, a typical month; hours, episodes and share for the #1 show.
- **One height scale per user across all cards.** The biggest month maps to the top level, so a ring means the same number of hours everywhere. The key shows that value, rounded.

See the time, topShow and topShows cards in the mockup.

**Other editions, unmocked cards.** Use the edition's existing pieces:
- Mixtape: colour block per card, kinetic type rows, sticker pops.
- Roll Credits: a new credit section per card ("FEATURE PRESENTATIONS", "SHOWINGS", "GENRE", "CALL TIME", "CASTING").
- Box Office: one board, ticket or marquee per card.
- Late Night: one channel per card (guide, ratings ticker, weather-map style genre map, clock for prime time).
- Aurora: one glass section per card.

### Personal tint

- Backend: only when the request carries `accent=1` (sent by End Credits' own fetch in `lib/useEndCredits.ts`, never by Year in Review or old builds), `build_year_review` adds an optional `accent_color` (`"#rrggbb"`), the dominant colour of the #1 title's poster. Compute it with Pillow (already installed) from TMDB's `w92` poster and cache it per `poster_path` (Django cache; successes 30 days, failures 1 hour). On any failure, return null.
- Client: if `accent_color` is null or missing (old backend), derive a stable hue from the #1 title's `tmdb_id`.
- Where it lands:

| Edition | Tinted element |
|---|---|
| Terrain Contour | Base hue of the line rainbow |
| Terrain Atlas | The index lines |
| Mixtape | The #1 show card background |
| Roll Credits | The end-frame glow |
| Box Office | The ticket's top stripe |
| Late Night | The highlighted guide row |
| Aurora | One of the four lights |

### Shared behaviour (all editions)

- **Reduce Motion:**
  - No entrances, drift, parallax or morph.
  - Numbers land instantly.
  - Terrain shows one still frame per card and cuts between them.
  - Roll Credits does not auto-roll.
- **Screen reader:**
  - No auto-advance or auto-roll.
  - Each card has one accessibility label summarising its numbers, as today.
- **Haptics:** a light selection haptic on each card change (tap, page snap, fly-over arrival). None during continuous scroll in Roll Credits or Aurora.
- **Close and breakdown:** the close button and the finale's "Full breakdown" and "Share" work as today in every edition.
- **Share image:** each edition has its own 9:16 finale share image, captured with `react-native-view-shot` as today. It's a still composition in the edition's look, carrying the vol label and tint. Terrain renders one static map frame into it.
- **Fonts:** the display fonts are Archivo Black, Cormorant Garamond, Bebas Neue and VT323, all under the SIL Open Font License. Bundle them as assets under `client-mobile/assets/fonts` and load each one with `expo-font` only when its edition plays. Terrain and Aurora use the app's existing type.
- **Vol label:** each edition shows a small "VOL. n · LOOK NAME" line near the top, as in the mockup.

### Layout and accessibility rules (from the 2026-12-11 audit of all 18 looks)

The mockup was audited card by card (overlap, clipping, faint or tiny text, indicators on content, keyboard and screen reader). The fixes are in the mockup. The build must keep these rules:

- **Readable text.**
  - Any text that carries information is at least 10 pt and at least 75% opacity.
  - Decorative repeats (Mixtape's scrolling rows, tape labels, grain) are hidden from screen readers.
- **Contrast on busy or tinted ground.**
  - Text that sits over moving lettering, posters or bright gradients gets a scrim or dark glass behind it. Examples: Mixtape's #1 title, Aurora's glass cards.
  - Anything filled with the personal tint gets a dark overlay, so white text keeps 4.5:1 whatever the poster colour. Example: Late Night's highlighted guide row.
- **Nothing sits on content.**
  - Page dots, progress bars and the close button keep their own gutter.
  - Horizontal dots go below the card, vertical dots in the screen's right edge, clear of guides and numbers.
- **Fixed-width rows.** Single-line labels truncate with an ellipsis, never overflow their box. TV-guide copy is short ("★ Night Shift", "86 eps · 61 h").
- **Long text gets room.** When text grows (larger fonts, longer titles), nearby blocks move apart rather than collide. Example: Roll Credits' billing block and Share button. Buttons never wrap their label.
- **Card changes are clean.** The outgoing card keeps its finished state while the next one slides over it, so there's no blank flash.
- **Touch and labels.**
  - Close is a 44 × 44 pt target labelled "Close".
  - Page dots are buttons labelled "Card n of N" (a small dot with a larger hit area).
- **Screen readers.**
  - Each card is one accessibility element. Its label holds the card's final values, never a mid-count number.
  - It is announced when the card changes.
  - Next and previous work as accessibility actions on every navigation kind.
- **Flashing.** No looping effect changes faster than 3 times a second over a large area. Late Night's chromatic jitter runs at about 2.9 a second. Reduce Motion stops every loop.
- **Scrolling.**
  - Each edition scrolls on one axis only.
  - Box Office's horizontal pager must not capture vertical swipes (Gesture Handler: fail on vertical offset).
  - Nested scrolls never chain into the screen behind.
  - Under Reduce Motion, Roll Credits never auto-scrolls.

### Memory and performance (user requirement, 2026-12-11)

- **Zero cost outside the season.** At app start and on every screen except `/end-credits`, no edition module, font, Skia surface or extra fetch is loaded.
  - `EditionPlayer` loads only the edition it plays: `React.lazy` per edition, with a `Suspense` fallback of the existing "Rolling the credits…" state.
  - Skia is imported only inside the Terrain folder.
- **One edition, one font.** `useEditionFont` loads only that edition's font, after the route opens.
- **Small mounted window.** Shells mount the active card and its two neighbours only, and unmount the rest. Paged lists use `windowSize` 3 and `removeClippedSubviews` on Android.
- **Motion on the UI thread.**
  - Reanimated worklets and shared values. No React state per frame.
  - Every loop stops when its card is inactive, the screen loses focus (`useIsFocused`) or the app goes to the background (`AppState`).
- **Terrain budget.**
  - One `Float32Array` grid and one `SkPath` per level, allocated once and reused every frame (`path.reset()`).
  - Canvas pixel ratio capped at 2.
  - The frame callback stops when the canvas is off screen or paused.
  - Contour build ≤ 6 ms per frame on a mid-range Android. Otherwise, apply the gate's step-down.
- **Images.** Posters load through `expo-image` at TMDB `w342` at most, with `cachePolicy="memory-disk"`. The share capture is released after sharing, as today.
- **Backend.** `accent_color` is computed only for End Credits requests (`accent=1`), so Year in Review and old builds never trigger it. At most one TMDB fetch per poster per 30 days (failures cached 1 hour), with a 3 s timeout.
- **Season-only network and memory (user requirement, 2026-12-11).** Outside 1 Dec – 15 Jan, End Credits makes no request, loads no code, font or Skia, and keeps nothing in memory. The banner's `useEndCreditsSeason()` returns null, so `useEndCreditsReview(null)` fetches nothing (true today; keep it). The only exception is the user tapping "Play" on a finished year in Year in Review. When End Credits closes, its year cache entry and share capture are released. Only the small `Map` of promises remains, and it is cleared when the season ends (`useEndCreditsSeason` returning null clears the cache).
- **Checks.** These are in Verification:
  - A jest test fails if the route, `EditionPlayer` or a shared shell imports Skia or an edition module at the top level.
  - On device: opening and closing End Credits 5 times returns JS heap and app memory to within 10% of baseline, and app start time is unchanged.

### Routing and files

- `app/end-credits.tsx` picks `editionFor(year)` and renders that edition. `posterwall` renders today's `EndCreditsStory` unchanged.
- A dev-only `?edition=&look=` param (honoured only under `__DEV__`) lets QA see any edition and look before its year.
- Suggested layout (builder may adjust):
  - `components/endCredits/` holds one folder per edition.
  - Navigation shells are shared by kind: tap story, paged-x, paged-y, free scroll with auto-roll, free scroll with parallax, fly-over.

## Approaches considered

1. **One engine, six skins: chosen.** A shared card model (`creditCards`), a shared set of navigation shells, and a component per edition. Each look is a palette plus a few set pieces, toggled by `look`. The mockup already works this way, and it keeps 18 looks maintainable.
2. **One component per year:** rejected. It means writing code every year, which is the opposite of what the user asked for.
3. **Server-driven editions (Rive or Lottie files fetched each year):** rejected for now. It needs a content pipeline and new tooling, and the user wants it built once and automatic. It could be revisited if editions ever need to change without an app release.

## QA before an edition's year (my call)

- The `?edition=&look=` override works in development builds **and** in internal or preview builds when `EXPO_PUBLIC_END_CREDITS_PREVIEW=1` is set at build time. Store builds never honour it.
- With the override, the route can also load a bundled sample year (`?sample=1`), a fixture shaped like `YearReview` with full data. This lets every edition be played on a release-mode build long before anyone has a real year for it.
- Device checks: the builder prepares the preview build and a checklist. The user runs them on their own phones and reports back. The builder can't run devices.

## Terrain performance gate (my call)

- **Spike first.** Before the rest of Terrain and the other editions are built, render one Terrain card with Skia in a preview build. It has to hold 60 fps on a mid-range Android.
- **If it misses**, step down in this order and re-measure after each step:
  1. Coarser grid and fewer levels.
  2. Recompute the contours every other frame while the camera and the drawing stay at 60 fps.
  3. Drop the glow pass.
- **A slow phone never moves the schedule.** Terrain keeps its year. If even the simplest step misses, stop and bring it back to the user before going further.
- **Native release:** Skia is native code and the app's update channel is keyed on app version (`runtimeVersion.policy: appVersion`). Terrain therefore ships in a new store version with a version bump. An over-the-air update must never deliver it to an older install.

## Build order

Build everything now, in the order each piece is first needed, and make every step shippable:

1. Schedule and edition switch, with 2026 and earlier unchanged, plus the preview override and sample year.
2. Terrain performance spike (the gate above).
3. Terrain (all cards, Vol 1, then Vol 2/3).
4. Mixtape.
5. Roll Credits.
6. Box Office.
7. Late Night.
8. Aurora.
9. Personal tint (backend and client).

Terrain must be on the stores well before 1 Dec 2027.

## Verification the builder must leave behind

- **Jest, schedule:**
  - 2027 is Box Office and 2028–2032 follow the block-0 order.
  - No edition appears two years running through 2300.
  - Every edition appears once per block.
  - The first 18 years are all distinct (edition, look) pairs.
  - Years before 2027 give `posterwall`.
  - The function is deterministic.
- **Jest, render:** each edition renders every card kind with worst-case data without crashing: long titles, no posters, one show, zero movies, missing `months` or `hour_counts`, null `accent_color`.
- **Jest, season lock:**
  - `endCreditsUnlocked`: 2027 on 2027-11-30 23:59 is false; on 2027-12-01 00:00 it is true; on 2028-01-16 and 2028-07-01 it is still true (finished year).
  - 2028 on 2028-07-01 is false.
  - Year in Review shows the "arrive Dec 1" line for the current year in July and the play button for last year.
  - The route shows the line and does not fetch.
- **Jest, lazy loading:** importing `app/end-credits.tsx`, `EditionPlayer` and the shells does not load `@shopify/react-native-skia` or any edition module.
- **Jest, accessibility:**
  - Every card exposes one label with final values.
  - Close and page dots have labels.
  - The tinted highlight keeps at least 4.5:1 contrast for the lightest and darkest tint the extractor can return. This is a pure contrast-function test.
- **pytest:** `accent_color` is a valid hex for a normal poster, null when TMDB fails or there is no poster, and served from the cache on the second call.
- **On-device:**
  - Terrain holds 60 fps on a mid-range Android and an iPhone, verified in a release build. The grid size (7 pt cells, 30 levels in the mockup) may be lowered to get there.
  - Reduce Motion and VoiceOver/TalkBack checked on each navigation kind.
  - Largest system font size: no clipped or overlapping text on any card. Use the worst-case sample year from the QA section.

## Left to the builder

Exact durations, easing and spacing (start from the mockup's values); file names; how the navigation shells are factored; the colour-extraction method; Skia drawing details; the share-image layouts within each edition's language.

## Decisions log

- 2026-12-11: the user chose "Lock current year": the current year's End Credits opens only from 1 Dec; finished years replay any time. The user also asked for memory and performance to be treated as a requirement (section above).

- 2026-12-11: the user asked for a full layout and accessibility audit of all six editions; its rules are in "Layout and accessibility rules".

- 2026-12-11: the user approved adding `@shopify/react-native-skia` for Terrain. The react-native-svg fallback was rejected as visibly weaker.
