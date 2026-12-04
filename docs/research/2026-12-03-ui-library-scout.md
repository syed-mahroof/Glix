# UI library scout for Glix — 2026-12-03

Sixteen libraries and tools checked against Glix's design system and stack. Catalogs were read from each site on 2026-12-03 (Ionic's docs sat behind a bot check, so its verdict is from what the framework is).

## What "fits" means for Glix

- **React Native, not web.** 13 of the 16 are React-DOM + Tailwind + Framer Motion. None of their code drops into an Expo app. Their *ideas* port to what we already ship: Reanimated 4, Gesture Handler, react-native-svg, expo-blur, expo-linear-gradient, expo-image, expo-haptics, react-native-view-shot.
- **Two hues only:** Cinema Neon Yellow `#E4FA1A` + error red, on OLED black / cool paper. Rainbow, aurora, multi-colour neon effects are out unless they work in lime alone.
- **Locked stack:** StyleSheet + `useAppTheme()` tokens (no Tailwind/NativeWind), lucide icons only, `PressableScale`, `FlashList`, `expo-image`. New packages need sign-off.
- **Phone, not desktop:** no cursor, so every hover / spotlight / magnet / cursor-trail effect is out.
- **Every motion respects Reduce Motion** (`usePrefersReducedMotion`) and stays cheap on a mid-range Android.

## Verdict per site

| Site | What it is | Verdict |
|---|---|---|
| React Bits | ~180 web effects, text animations, WebGL backgrounds | **Idea source.** Take Folder, Stack/Card Swap, Tilted/Holo card, Click Spark, Decrypted text. Skip all backgrounds (WebGL) and cursor effects. |
| Aceternity UI | Marketing-site effects, Tailwind + Motion | **Idea source.** Take Expandable card, Timeline / Tracing beam, Placeholders-and-vanish input, Glare/Comet card, Encrypted text. Skip 3D globes, hero/feature sections, backgrounds. |
| Magic UI | Web animated components | **Idea source.** Take Border Beam, Highlighter, Number Ticker, Animated Theme Toggler, Progressive Blur, Animated List. Skip device mockups, rainbow/shimmer buttons, globes. |
| Uiverse | 4,500 community CSS/Tailwind snippets | **Skip as a library.** CSS doesn't port and quality varies. Occasional loader / checkbox / switch inspiration only. |
| Skiper UI | Web components, many premium-only | **Idea source.** Take Number flow (69), Bouncy accordion (103), Card swipe carousel (48), Progressive blur (41), Dynamic island (2), Animated icons (42/99), Theme toggle (4/26). Skip preloaders, navbars, AI inputs, wallet UIs. |
| Fancy Components | Playful web text/physics effects | **Idea source.** Take Scramble-in, Text highlighter, Underline-to-background. Skip physics/gravity, cursor and variable-font effects. |
| Jitter | Motion-design *tool* (not components) | **Use outside the app:** App Store preview videos, social posts, prototyping a motion before coding it. In-app it would need Lottie exports; prefer Rive. |
| Ionic | Web-components framework for Capacitor apps | **Skip.** A different app framework; nothing transfers to React Native. |
| Motion Primitives | Small, tasteful Motion primitives | **Best idea source for us** (restrained, Apple-like). Take Morphing dialog, Sliding number, Text shimmer, Text loop, Progressive blur, Transition panel. |
| Cult UI | shadcn-style components + effects | **Idea source.** Take Dynamic Island, Family drawer, Intro disclosure, Halo toast, Border-beam card, Expandable screen. Skip marketing/illustration/Apple-device blocks. |
| shadcn/ui | Web component system (Radix + Tailwind) | **Skip.** Web only; our own primitives already cover its patterns; its RN port is React Native Reusables. |
| Rive | Interactive vector animation + native runtime | **Strong fit, needs a package** (`@rive-app/react-native` + `react-native-nitro-modules`, dev build, Expo 53+ — we're on 54). Best for empty states, badge unlocks, onboarding, a Glix mascot. Needs `.riv` files designed. |
| HeroUI | Web + **HeroUI Native** (RN) | **Skip the library, borrow behaviours.** Native exists but requires Uniwind/Tailwind and its own theme provider, a second design system. Borrow: bottom-sheet snap feel, toast stack, Scroll Shadow, Pressable Feedback. |
| Animate UI | Motion components + animated Lucide icons | **Idea source.** Take Animated Lucide icons, Highlight text, Auto-height, Sliding number, Scroll fade. |
| ShaderGradient | Three.js/Framer moving 3D gradients | **Skip in-app.** Web/Framer only and multi-colour. Fine for marketing art in lime/black; in the app only as an exported video or via Skia. |
| React Native Reusables | shadcn for React Native | **Skip the kit, maybe its primitives.** Real RN, but styled with NativeWind/Uniwind. The headless `@rn-primitives/*` (no Tailwind) are an option if we ever need an accessible popover, select or context menu. |

## Top picks, mapped to Glix (no new packages)

Ranked by how much premium feel they add for the effort.

| # | Element (sources) | Where in Glix | What it does | Effort |
|---|---|---|---|---|
| 1 | **Dynamic Island toast** (Cult UI dynamic-island, halo-toast; Skiper 2; HeroUI toast) | Mark watched, add to list, review saved, catch-up undo | A black pill grows from the top with the poster thumb, "S2·E5 watched", lime check and **Undo**, then shrinks away. Restyles `Snackbar`'s look. | M |
| 2 | **Quick Peek** (Motion Primitives morphing-dialog; Aceternity expandable-card) | Long-press any poster (Shows, Movies, Discover, Lists) | Poster lifts and morphs into a card: backdrop, progress ring, next episode, **Mark watched**, **Add to list**. iOS context-preview feel, haptic on lift. | M |
| 3 | **Swipe deck "Tonight's pick"** (React Bits stack / card-swap; Skiper 48) | Discover | Poster deck: swipe right = watchlist, left = skip, up = details. Lime stamp on drag, spring fly-out. | M–L |
| 4 | **Highlighter draw-in** (Magic UI highlighter; Fancy text-highlighter; Animate UI highlight-text) | Light-theme verdict on the review card, End Credits hero text, onboarding headings | The lime marker block sweeps in left→right instead of appearing. Makes the light theme feel designed, not inverted. | S |
| 5 | **Theme switch circular reveal** (Magic UI animated-theme-toggler; Skiper 4/26) | Settings > Appearance and the "Try it" Dark nudge | Snapshot the screen (view-shot), then reveal the new theme through a growing circle from the tapped button (SVG ClipPath). | M |
| 6 | **Per-digit number flow** (Motion Primitives sliding-number; Skiper 69; Magic UI number-ticker) | Hours watched, episode counts, streaks, "12 / 62" progress | Digits roll individually when a value changes. **We already have this in `RollingText`**: reuse it for stats instead of `CountUp`'s tick. | S |
| 7 | **Decrypt-to-reveal spoilers** (Fancy scramble-in; React Bits decrypted-text; Aceternity encrypted-text) | `SpoilerOverlay`, unwatched episode titles | Tap to reveal: the title unscrambles character by character. Playful, on-theme for "spoilers". | S |
| 8 | **Tilt + glare badge** (React Bits tilted-card / holo-card; Aceternity glare-card, comet-card) | `BadgeUnlockModal`, Achievements | Drag the badge to tilt it in 3D; a lime glare streak follows. (Gyro tilt would need `expo-sensors`.) | M |
| 9 | **Border beam** (Magic UI border-beam; Cult UI border-beam-card) | "Airs today" in Upcoming, new season, End Credits banner | A short lime light travels around the card's edge (animated SVG stroke). One per screen at most. | S |
| 10 | **Edge fade + progressive blur** (Motion Primitives progressive-blur; Skiper 41; HeroUI scroll-shadow; Animate UI scroll-fade) | Horizontal poster rails; detail-screen header on scroll | Rails fade at the edges instead of hard-cutting; header blur strengthens gradually as content passes under. | S–M |
| 11 | **Timeline with tracing beam** (Aceternity timeline / tracing-beam) | History, a show's watch history, Year in Review | Vertical lime line that fills as you scroll past watched entries, with poster nodes. | M |
| 12 | **Folder** (React Bits folder) | Lists index | Each list is a folder with three posters peeking out; press fans them open. | M |
| 13 | **Auto-height / bouncy accordion** (Animate UI auto-height; Skiper 103; Cult UI family-drawer) | Season expand on show detail, Add-to-list and Theater-visit sheets | Sheets and sections spring to their new height instead of jumping. | S–M |
| 14 | **Rotating search placeholder** (Aceternity placeholders-and-vanish-input; Motion Primitives text-loop) | Search bar | Placeholder cycles through trending titles ("Search Severance…"); typed text vanishes into particles on submit (optional). | S |
| 15 | **Click spark** (React Bits click-spark; Magic UI cool-mode) | Episode tick, "Mark watched" | A tiny lime ring of sparks bursts from the check. Pairs with the existing haptic. | S |
| 16 | **Animated Lucide icons** (Animate UI icons; Skiper 42/99) | Tab bar, bookmark / heart / bell toggles | Icons do a small move on select (bell rings, bookmark drops). Same lucide paths, so no second icon set. | M |
| 17 | **Intro disclosure** (Cult UI intro-disclosure / onboarding; React Bits stepper) | One-time "New" tips (review share, End Credits), `onboarding.tsx` | A small dismissible card that steps through a new feature once. | S–M |

**Suggested first wave** (most feel, least risk): 1 Dynamic Island toast, 2 Quick Peek, 4 Highlighter, 7 Decrypt spoilers, 9 Border beam, 10 Edge fade.

## Needs a new package (ask first)

| Package | Unlocks | Cost |
|---|---|---|
| `@react-native-masked-view/masked-view` (Expo-supported, small) | Gradient and shimmer text (Text shimmer, Shiny text, "Rolling the credits…" shimmer), true progressive-blur masks | Tiny; recommended if we want text shimmer |
| `@rive-app/react-native` + `react-native-nitro-modules` | Interactive animations: empty states, mascot, badge unlocks, onboarding | Native module, dev build; someone has to design `.riv` files |
| `@shopify/react-native-skia` | Shader backgrounds (grainient, silk, aurora in lime), liquid metal, real image filters | ~6 MB, GPU cost; only for End Credits / splash moments |
| `expo-glass-effect` | iOS 26 native Liquid Glass for the tab bar and sheets | iOS 26 only; `LiquidTabBar` already gives the look elsewhere |
| `expo-sensors` | Gyroscope tilt for badges (#8) | Small |
| `lottie-react-native` | Playing Jitter/Lottie exports | Only if we pick Lottie over Rive (don't need both) |

## Already in Glix (don't rebuild)

Marquee / poster wall (`PosterWall`), departures-board digits (`RollingText`), count-up (`CountUp`), sliding segmented pill (`SegmentedControl`), liquid tab bar (`LiquidTabBar`), confetti (`CompletionCelebration`), staggered list entrance (`EaseIn`), glows (`AmbientGlow`, `HaloGlow`), blurred artwork backgrounds (`ArtworkWash`), glass (`GlassSurface`, `GlassBlur`), shine sweep (End Credits banner), story progress bars (`EndCreditsStory`), hero carousel (`HeroCarousel`), spoiler cover (`SpoilerOverlay`), toast (`Snackbar`), skeletons (`MediaSkeleton`), press scale (`PressableScale`).

## Skip list (and why)

- **Cursor and hover effects:** spotlight, magnet, cursor trails, target/ghost/splash cursor, dock magnify, glare-hover, direction-aware hover, lens, following pointer, link preview. There's no cursor on a phone.
- **WebGL / 3D scenes:** globes, 3D marquee, dome / circular / infinite galleries, hyperspeed, ballpit, model viewer, lanyard, fluid glass, liquid chrome, every React Bits background, ShaderGradient. These need WebGL, drain battery and are mostly multi-colour.
- **Multi-colour effects:** rainbow / gradient / neon buttons, aurora text, colourful text, meteors, multi-colour sparkles. They break the two-hue rule (single-lime versions are fine).
- **Marketing and SaaS blocks:** hero / feature / bento sections, logo carousels, device mockups (iPhone, Safari, MacBook), testimonials, tweet cards, code blocks, terminals, file trees, AI prompt inputs, kanban, Vercel/Apple navbars, preloaders.
- **Whole UI kits:** shadcn, HeroUI Native, React Native Reusables, Ionic. Each brings its own theme/styling system (Tailwind/NativeWind/Uniwind or web components), which would make a second design system next to our tokens.
