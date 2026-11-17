# Glix — Roadmap & Feature Checklist

## 2026-11-17 — Halo memory cut and list row memoisation

- `HaloGlow` blooms are now drawn at 1/4 resolution and scaled back up (`RES` constant), so their SVG bitmaps are about 16x smaller. On a soft glow this isn't visible; set `RES = 2` if banding ever shows. Removed `renderToHardwareTextureAndroid` / `shouldRasterizeIOS`: transform and opacity are already compositor properties, so those flags only kept a second copy of each bitmap in memory.
- `HistoryRow`, `ActivityRow` and `UserRow` (FlashList cells on Shows history, Community feed and user search) are now `React.memo`, so a parent re-render skips rows whose props haven't changed. Their props are primitives or stable callbacks.
- Audit notes (no change needed): the hot lists already use FlashList with scoped Zustand selectors, list images use expo-image with `memory-disk` cache and recycling keys, and the backend caps detail-page cast/crew (top 25/25 for shows; 25 cast + 15 key crew for movies). The remaining `FlatList`s (achievements, lists index, MVP sheet) and `ScrollView` maps hold small, bounded data. Skipped: stripping `console.log` in release and Android R8/resource shrinking, because both need a new build dependency (stack lock); there are only 7 logs, all on rare paths.

## 2026-11-17 — Living light header halo

- `components/HaloGlow.tsx` is no longer static. The lime centre slowly breathes (it swells about 8% from the top edge and dims a little over 7 s), while the green and gold side tints drift in opposite directions over 11 s and 13 s. Because the three loops are out of phase, the pattern never visibly repeats. The `subtle` variant moves at 60% of the `hero` range.
- Performance: each bloom is a static SVG inside an `Animated.View`. Only transform and opacity are animated, on the UI thread through Reanimated (already installed), and each layer is cached as a GPU texture (`renderToHardwareTextureAndroid` / `shouldRasterizeIOS`), so no SVG is redrawn per frame. The loops pause while the screen is unfocused or the app is in the background (`lib/useScreenActive`), and they don't run at all when the OS reduce-motion setting is on. No new package.
- The glow layer extends 40 px past the top, left and right edges, so drifting never exposes a hard edge, and every bloom still fades to zero before list content at the far end of its drift. Same props; all 18 call sites are unchanged. This was picked from a mockup of 3 options (Living light, Aurora sweep, Heartbeat pulse). Still to check on a device.

## 2026-11-06 — Fast watch tick on show rows

- Show list rows (`components/ShowRow.tsx`) showed no tick when an episode was marked. The episode is saved at tap time and the row moves straight to the next episode, and the recycling reset cleared the circle before anything could show. Rows now play a ~0.33 s tick flash: the fill floods in over 80 ms, the tick snaps in with a small overshoot, holds for 120 ms, then clears over 130 ms. A `flashUntil` ref stops the reset from cutting it short. If the row stays on the now-watched episode (a filtered view), it settles filled.
- The flash never blocks the next tap, so a run of episodes can be marked back to back. For comparison, the movie row confirms in ~0.4 s and collapses by ~0.76 s. Reduced motion skips the flash. Un-watching is unchanged.
- Added a `cardInteractions` test: three taps in a row each save immediately while the row advances mid-flash.

## 2026-11-06 — First Light launch animation

- Rebuilt `components/AnimatedSplash.tsx` (used by `app/loading.tsx`, same props). It now opens on the app icon, the same artwork as the native splash (`assets/splash-icon.png`), so there's no cut from the native splash to a different mark. A lime halo (same three-tone light as HaloGlow) blooms behind it. A glass shine sweeps across the icon, clipped to its rounded square. The GLIX letters rise in and catch the light left to right.
- While loading, the halo breathes and the shine repeats every ~3.5 s, so Render cold starts (20–50 s) still feel alive. On exit the icon and wordmark recede and the halo rises off the top edge into the hub tabs' HaloGlow. Reduced motion gets a static composition with short fades. The 1.4 s minimum display time is unchanged.
- JS-only (Reanimated, react-native-svg, expo-linear-gradient, expo-image are all already in the binary), so it ships with `eas update` and needs no new build, as long as `version` in `app.json` (the `runtimeVersion` policy) is unchanged. Lottie/Rive were skipped because each adds a native module and would force an EAS build. Changing the native splash image itself still needs a build.
- Follow-up: the animation shows only the orbit logo, without the app icon's black rounded-square tile. `assets/glix-logo.png` (512px, transparent) is cut from `splash-icon.png`: black turns transparent by brightness, a feathered circle mask removes the tile edge, and colors are un-premultiplied so the glow stays lime. The glint is now a white-tinted copy of the logo (expo-image `tintColor`) seen through three nested moving clip windows, so light lands only on the rings. The native splash still shows the full tile icon until a new EAS build changes `splash.image`.
- Follow-up: the halo used to show through the transparent glass logo, so the rings read poorly. A soft black core (radial SVG, solid to 80% of the radius) now sits behind the logo and keeps its interior black like the app icon. The round 460 px halo stays centred on the logo, so the light reads as an even aura around the rings. A brief under-glow-only version was tried and dropped because the light only showed under the logo.
- Added `__tests__/animatedSplash.test.tsx` (wordmark and status line render; exit fires only after `ready`). Not yet checked on a device: the icon's on-screen size versus the Android 12+ system splash is unverified.

## 2026-11-06 — Premium header halo

- Added `components/HaloGlow.tsx`: a static header glow in the brand lime that sits behind the header. The light source is just above the screen edge, so header text never lands on the brightest part. It layers three soft SVG radial blooms (lime centre, a faint green lean left, a warm gold lean right; the two side tints are used only inside this glow). A dark band behind the status bar keeps system icons legible (dark theme only). The light theme uses a softer wash. No animation and no new package (`react-native-svg` + `expo-linear-gradient`, both already installed).
- Two strengths keep the hierarchy clear. `hero` is on the large-title tab roots: Shows, Movies, Profile. `subtle` is on pushed back-arrow screens: Lists (index and detail), Settings, Statistics, Analytics, Achievements (including its error state), Year in Review, Community, User profile, and Profile Shows/Movies/Anime/Reviews.
- Left without the glow on purpose: Discover and the show/movie/episode detail screens, where poster or backdrop art fills the top, and the focused flows (login, register, forgot password, onboarding, loading, search).
- Verified: `tsc --noEmit` is clean (needs `node --stack-size=16000`; the default stack overflows on this project). Jest: 128/129 passed on the full run; `seriesWatchCalculator` timed out under load and passes on its own. Not yet checked on a device.

## 2026-10-03 — Watch flow, discovery, and profile refinements

- Watched cached episodes now suppress stale TMDB upcoming summaries. Computed watchlist statuses match their buckets; duplicate taps, stale fetches, and failed concurrent updates are reconciled. History totals update even when the affected episode is outside the loaded page. Queued release notifications exclude users who already watched every announced episode.
- Watch Next advances in the same show row and retains queue order. Navigation uses a 200 ms UI-thread indicator. Countdown and hero timers pause offscreen/background; hero autoplay has a pause control and respects reduced motion, rotation, and larger text.
- Discover supports combined media type, genre, platform, country, language, sort, and streaming/rental/purchase access. Filters apply together, provider pickers are searchable, and detail pages show the same region with explicit access labels. Movie rails use recent regional digital release dates; TV rails describe recent episodes, not dates when a title joined an OTT catalogue.
- Added a series watch calculator with known/estimated runtimes, remaining/whole-series modes, daily time budgets, weekdays, and completion-date estimates. Future release dates can extend the estimate.
- Added Classics cast portraits from highly rated films and series, 24 new illustrated avatars, searchable character/title labels, selection previews, and explicit confirmation. TMDB portraits remain credited actors' headshots. Shared controls gained larger touch targets; notification writes restore the prior setting on failure.
- Removed compiler-proven unused declarations and enabled TypeScript unused-local/parameter checks. Existing user/episode and user/watch-time indexes cover the changed queries; no schema migration, app dependency, or production deployment was added.
- Verification: client strict typecheck, Jest 88/88 (14 suites), and Expo production web export pass. Backend full suite passed 259/259 before the final recommendation/release-label changes; the final changed-path run passed 52/52, and the current suite collects 261 tests. Django checks pass with no pending migrations. Browser automation could not initialize (missing runtime assets). Native smoothness, visual appearance, and haptics still require device verification; peak performance has not been benchmarked on hardware.

**Current documentation:** [CONTEXT.md](CONTEXT.md) is the live architecture and feature inventory; [DESIGN.md](DESIGN.md) is the screen, UX, and visual guide. The phase entries below are historical delivery records and should not be used as a substitute for the current source tree.
**Last Updated:** 2026-09-08 (Phase 86 Batch 8 — no roadmap items added or completed (dev-tooling fix, not feature work). Fixed a real, reproducible crash in the client's type-checking command: bare `npx tsc --noEmit` on this Windows machine hit `RangeError: Maximum call stack size exceeded` inside the TypeScript checker itself rather than reporting type errors, most likely triggered by Expo Router's large auto-generated typed-route union hitting Windows' smaller default V8 stack size. Fixed permanently by adding a `typecheck` npm script that runs the checker with an explicitly larger stack (`node --stack-size=8000 ...`); confirmed via a clean `npm run typecheck` → exit 0, 0 errors. Did not touch any route, type, or component to work around it — the fix is entirely in how the checker process itself is invoked. No design skill was relevant to this fix, so none was used, per this session's "only if needed" instruction. See `AUDIT.md`'s Batch 8 entry.)
**Last Updated (prior):** 2026-09-08 (Phase 86 Batch 7 — no roadmap items added or completed (bug-fix/tooling follow-up, not feature work). Closed the accessibility/theme audit gap Batches 4-6 had left open: found and fixed one real bug (error-banner border color hardcoded to the dark-theme red in 17 files, now a proper `negativeBorder` theme token that adapts per mode) and 3 real icon-only accessibility-label gaps (login/register password toggles, forgot-password back button); 11 lower-severity a11y gaps recorded as open P3 rather than silently fixed or silently ignored. Installed 4 user-specified design/UX-audit skills (`mobile-design-ulugbek`, `mobile-design-rubenglez`, `mobile-app-ux-auditor`, `mobile-design-director`); one requested skill (`expo-design-system`) had no real matching repo and was skipped rather than guessed. See `AUDIT.md`'s Batch 7 entry.)
**Last Updated (prior):** 2026-09-08 (Phase 86 closed out — no roadmap items added or completed (audit + hosting recommendation, not feature work). Celery/TMDBService audit came back clean (no P0/P1 findings — both already reflect prior optimization passes). Accessibility/theme spot-check found no real violations in the highest-hit screens (hardcoded colors there are legit icon-on-image cases); a full per-screen re-audit beyond Phase 85's was not done, recorded honestly as still open. Delivered the required Render hosting recommendation: pay the ~$7/mo Starter tier (Option B) to fully eliminate the free-tier cold-start spin-down, over staying free / migrating platforms / an uptime-pinger workaround. See `AUDIT.md`'s Batch 4-6 entry.)
**Last Updated (prior):** 2026-09-07 (Phase 86 — master production audit, in progress; no roadmap items added or completed (performance/bug-fix/infra work, not new features). Fixed a render-cascade memoization bug across the Shows/Movies Hubs (list and grid modes) that was defeating `memo()` on every row on every tap, closed a long-standing 17-error `tsc` baseline (dead `estimatedItemSize` FlashList prop), moved `collectstatic` to Docker build time and reordered `render-start.sh` so gunicorn wins the free-tier cold-start CPU race over Celery, and trimmed a confirmed-dead `show` id field out of the watchlist endpoint's lean per-episode payload shape (measured before/after against a realistic 300-show synthetic library). See `PROJECT_STATUS.md`'s Phase 86 section and `AUDIT.md`'s matching entry — audit still in progress, more batches to follow.)
**Last Updated (prior):** 2026-08-21 (Phase 85 — 10-item user bundle, ALL FIVE BATCHES NOW LANDED. Batch E closes it out: no roadmap items added or completed (accessibility fixes + tests, not feature work). Scoped the "design polish across 10 screens" ask down to its objective half after a checklist audit found the codebase already solid — fixed the 20 real gaps it found (14 icon buttons with no accessibilityLabel, 6 touch targets under 44pt), and explained why the subjective spacing/hierarchy pass needs a screenshot feedback loop this session didn't have rather than delivering it blind. Added 13 backend + 20 client regression tests, one per Batch A-D mechanism that lacked dedicated coverage. Published a 34-item manual QA checklist as an artifact. Backend suite 228→241, client jest 49→69, `tsc --noEmit` clean. See `PROJECT_STATUS.md`'s Phase 85 (Batch E) section and `AUDIT.md`'s matching entry. See Phase 85 (Batch A-D) below.)
**Last Updated (prior):** 2026-08-21 (Phase 85 cont., Batches C+D of the same 10-item user bundle. Batch C — new roadmap-adjacent capability: Movie Analytics gained a language breakdown, a "Watched in {year}" list, a monthly strip, a shortest/longest runtime pairing, and the user's own rating average/distribution, all from data already on hand (no migration). Batch D — measured the real production backend against the user's own real-library account; found and fixed `AnalyticsGenresView` at a flat ~2.1s/call (dead duplicate query + no caching, both fixed), confirmed two other candidates from the plan didn't need touching (already fast / false-positive grep hits), and flagged (without acting on, per the plan's own caution) `/watchlist/`'s 1.5MB payload as the real cost behind its response time. Backend suite 228/228, `tsc --noEmit`/`jest` clean. See `PROJECT_STATUS.md`'s Phase 85 (Batch C/D) sections and `AUDIT.md`'s matching entries. Batch E still to come. See Phase 85 (Batch A/B) below.)
**Last Updated (prior):** 2026-08-21 (Phase 85 cont., Batch B of the same 10-item user bundle — no roadmap items added or completed (UI fix + redesign, not new feature work). Discover Hub grid-gap fix (uniform card height for FlashList v2's `numColumns` grid, plus a pagination dedupe fix), and a full-bleed hero + glassmorphic header redesign (hero now renders behind the floating header instead of below a hardcoded gap; search bar/filter button upgraded to real `GlassBlur` + `glassFillStrong` blur, matching the recipe already used elsewhere in the app). `tsc --noEmit` clean, `jest` 49/49, no backend changes. See `PROJECT_STATUS.md`'s Phase 85 (Batch B) section and `AUDIT.md`'s matching entry. Batches C/D/E of the same bundle still to come. See Phase 85 (Batch A) below.)
**Last Updated (prior):** 2026-08-21 (Phase 85, Batch A of a 10-item user bundle — 6 device-reported bugs fixed, no roadmap items added or completed (bug fixes, not feature work — see `PROJECT_STATUS.md`'s Phase 85 section and `AUDIT.md`'s matching entry for the full fix list). Fixed: Default Layout reset on relaunch (root cause beyond Phase 84's fix — the preference shared an AsyncStorage row with the whole watchlist; moved to its own store), a stale Catch-Up modal reappearing after a show already reads complete (client re-validation + a new server-side aired-date grace period closing a UTC-vs-local-timezone gap), Watch List showing a different weekday than Upcoming for the same episode (Watch List was formatting TMDB's raw network-local date instead of resolving the real air instant), a season-marking race that could show 0% watched right after marking episodes (`fetchWatchlist()` had no last-write-wins guard), and a show reading "Series Complete" + confetti while later untracked seasons remain (completion now requires full season coverage, not just a cached-episode ratio, plus a background task to backfill the missing season). Backend suite 222/222, `jest` 49/49, `tsc --noEmit` clean (pre-existing FlashList typing noise only). See Phase 84 below.)
**Last Updated (prior):** 2026-08-07 (Phase 84 — client-mobile bug/perf pass, no roadmap items added or completed (no new feature work — see `PROJECT_STATUS.md`'s Phase 84 section and `AUDIT.md`'s matching entry for the full fix list). Fixed a grid-mode mark-watched lag caused by an unawaited network call sitting in front of the store commit, a wire-race that fix exposed in `bulkToggleWatchState`, two silent-tap-swallow animation bugs in `ShowRow`/`MovieRow`, an intermittent Default Layout reset on relaunch (pre-hydration write racing zustand's rehydration, fixed across all four persisted stores), a `HeroCarousel` Rules-of-Hooks violation, and a general tab-switch/navigation responsiveness pass (`Intl.DateTimeFormat` caching, an optimistic tab-bar pill, four unnecessary FlashList remounts removed, a dead worklets dependency removed). `tsc --noEmit` clean, `jest` 47/47. See Phase 76 below.)
**Last Updated (prior):** 2026-08-03 (Phase 76 — root-caused and fixed a fatal Phase 75.8 regression that made the app freeze and get killed: `(tabs)/profile.tsx`'s new focus-refetch staleness guard fed itself, because `analyticsDirtyAt` was a `useCallback` dependency of the `useFocusEffect` while `fetchProfile()` bumps `analyticsDirtyAt` synchronously as its first statement — an unterminating focus→fetch→bump→re-run cycle firing 4 requests per turn. The resulting storm also backed up `lib/api.ts`'s per-request `SecureStore` interceptor, hanging other screens' requests *before* axios's timeout clock started — which is why Discover spun forever with no error. Fixed by making the flag non-reactive plus a 2s minimum-refetch floor; `analytics.tsx` hardened identically; every `useFocusEffect` in the repo swept. This supersedes the same phase's earlier "no code regression found" conclusion, which is retained in the docs rather than deleted. Also shipped: a "waking up the server" hint on Discover/Community's loading states, the app's first-ever error boundary, and the missing `profile/anime` `<Stack.Screen>` registration. `tsc --noEmit` clean, `jest` 12/12. See Phase 75 below.)
**Last Updated (prior):** 2026-08-03 (Phase 75 — 9-phase user-approved plan in one continuous pass: real per-episode air times via TVmaze `airstamp` (migration `0017`), a first-class Shows/Anime split + "My Anime" profile screen, reviews gated on watched, context-aware Lists defaults, a default-layout preference system (global + per-screen override), Community's Activity feed switched from watch history to real reviews (+ a self-follow-button-400s fix + Discussions 8→1 request collapse), a rewatch system (`ShowRewatch`/`RewatchEpisodeState`/`MovieRewatch`, migration `0018`, parallel to `WatchState` by design), a Celery/Redis cost pass (gossip/mingle/heartbeat off, throttling off Redis, wider polling) plus 5 cartesian-join query fixes and 2 N+1 fixes, and a closing sweep (shared `FilterPill`, dead-code removal). Plus a user-reported auto-logout bug fixed via two independent root causes in the token-refresh/auth-boot path, outside the plan's scope. Backend suite 148→192 (+44), `tsc --noEmit` clean, `jest` 12/12, `manage.py check` clean, two new additive migrations applied. Render redeploy (for the infra savings to take effect) not yet triggered. See Phase 74 below.)
**Last Updated (prior):** 2026-08-01 (Phase 74 — 14-item user bundle in one continuous pass, performance deliberately last: unreleased-content gating extended to movies (was TV-only), half-star ratings (`DecimalField` + `CheckConstraint`, migration `0015`), a full social layer — follow graph, search, public profiles, friends activity feed (`Follow` model + `UserProfile.is_private`, migration `0016`) — Watch Activity full-history heatmap (`?range=all` on the existing endpoint, fixed-threshold intensity normalization replacing a scheme that broke at multi-year scale), a Movies analytics segment (existing TV numbers explicitly unchanged), avatar picker expanded 2→3 tabs, a backend/client performance pass (real TMDB timeout budget fix — prior "3.5s bound" comment only counted backoff sleep, not timeout×attempts; thread-pooled TMDB calls; `CONN_MAX_AGE`; Redis socket timeouts; client request dedup+abort), and a mid-session ad hoc "everything should be snappy" follow-up (React.memo on 4 previously-unmemoized list row/card components + two watchStore optimistic-update fixes that were rebuilding the user's entire library on a single-show toggle). Security/audit pass closed a real username-uniqueness race (case-insensitive app check vs. case-sensitive DB constraint) and confirmed private-account enumeration is genuinely blocked. Backend suite 118→148 (+30), `tsc --noEmit` clean, `manage.py check` clean, two new additive migrations. See Phase 73 below.)
**Last Updated (prior):** 2026-07-31 (Phase 73 — widget countdown restored + a genuine TVmaze-sourced local release time (TMDB has none), "For You" recommendations split into independent tv/movie feeds (`?type=` param), 3 push-notification bugs fixed (a foreground-display regression, a fresh-login token-registration gap, a new-episode alert condition that could essentially never fire), and one more real bug found via a broad sweep (Cascade Catch-Up's `bulk_create` silently skipping badges/streak/cache invalidation, same class of gap `run_tvtime_import` already worked around for its own `bulk_create`). New migration `0014` (`CachedEpisode.notified_at`, `CachedShow.airs_time`/`airs_timezone`/`airtime_checked_at`). Backend suite 93→118 (+25), jest 3→7 (+4), `tsc --noEmit` clean, `manage.py check` clean. See Phase 72 below.)
**Last Updated (prior):** 2026-07-29 (Phase 71 — Achievements screen silent-failure bug + 3 new features, user-reported: badges genuinely earned weren't appearing ("0 / 0, No badges in this category"). Root cause: `achievements.tsx` (and, once audited, the 3 other analytics screens — `analytics.tsx`, `statistics.tsx`, `year-review.tsx`) fetched via `fetchX()` actions that already caught errors into `analyticsError`, but none of the four screens ever read that state — a failed/slow request (the exact "Can't reach Glix" class Phase 70 targeted) silently rendered an indistinguishable-from-genuinely-empty state instead of an error. Backend always returns all `BADGE_ORDER` entries regardless of earned status, so a real empty state is never actually "0 / 0" — that fraction was proof of a swallowed fetch failure, not zero badges. Fixed by extracting the existing show/movie-detail retry-card pattern into a shared `ErrorState.tsx` component and wiring `analyticsError` into all four screens. New features: (1) shareable Year in Review image export — `react-native-view-shot` (new native dependency, needs a native rebuild) captures an enriched hero card (brand label, top show, favorite genre) to PNG, shared via `expo-sharing`; (2) smarter weekly push digest — `send_weekly_digest` now reports movies watched (previously never counted at all), the week's top show by name, and episodes airing in the next 7 days, instead of a single raw episode count; (3) real cross-library "For You" recommendations — new `GET /api/recommendations/for-you/`, seeds from the user's own top-watched shows/movies, merges TMDB's per-title `/recommendations` across seeds and ranks by cross-seed frequency (distinct from the existing single-title passthrough), 6h per-user cache, new Discover Hub row with a "Because you watched X" reason line. Added 8 new backend tests (digest content, upcoming-count Watchlist-archived-row exclusion correctness, recommendations exclusion/caching) — backend suite 93/93 passing, `tsc --noEmit` clean, both jest suites passing, `manage.py check` clean, no migration drift. See Phase 70 below.)
**Last Updated (prior):** 2026-07-29 (Phase 70 — multi-user performance/stability + 3 new features + 4 confirmed bug fixes, prompted by the app's first real multi-user usage (owner + brother + a friend, one importing 300+ shows) surfacing intermittent "Can't reach Glix right now" failures on Render's single free-tier container. Root-caused to two real, fixable things (not the already-solved cold-start path from Phase 69): (1) gunicorn running `--workers 1` with no threads, so one slow/blocked request serialized every other user's request behind it, especially during a big import chunk sharing the same container's CPU with the Celery worker — fixed via `--threads 4 --worker-class gthread` (no extra process memory) + `--max-requests`/jitter recycling; (2) `WatchlistView`'s `page_size=all` path (the Shows Hub's always-used fetch mode) and `MovieWatchlistView` re-running their full annotate+prefetch query on every load regardless of whether anything changed — fixed with a short-TTL (25s) per-user Redis cache, invalidated primarily via new `post_save`/`post_delete` signal receivers on Watchlist/WatchState/MovieWatchlist/MovieWatchState (covers every view-layer mutation site without threading manual busts through ~11 call sites) plus one explicit bust in `run_tvtime_import` (the one path that bypasses signals by design, via `bulk_create`). Added a lock around `TMDBService`'s shared-session lazy-init (Phase 69's fix), now genuinely reachable under real thread concurrency. New: a stats resync endpoint/action (`POST /api/profile/resync-stats/`, recomputes `total_time_watched` from a true aggregate SUM over WatchState/MovieWatchState rather than trusting the incrementally-maintained counter) with tap-to-sync UI on both Profile Hub stat cards; a "Last Watched" pill on Movies Hub (new `watch_state_watched_at` subquery annotation + serializer field, sorted client-side); a full "Add to List" feature (`CustomList`/`CustomListItem` models + migration `0012`, `lists_views.py`/`lists_urls.py`, `listsStore.ts`, `AddToListSheet.tsx`, new `/lists` + `/lists/[id]` screens, entry point on the movie detail screen, Movies Hub's old Discover-shortcut header icon repurposed to open it — Discover stays one tap away via the bottom tab bar). Android's Upcoming widget row was silently dropping the `countdown` string the payload already computed (iOS showed it, Android didn't) — now shown on both, matching format; confirmed TMDB has no per-episode time-of-day, only a calendar date, so this is the real ceiling on "release time" precision. Fixed 4 confirmed-live bugs: `AnalyticsAchievementsView` compared an int `Count()` annotation against the string literal `"watched"` (a bogus `models_aired()` helper) — this 500'd on every real call on Postgres; deleted the dead/broken block. `AnalyticsDashboardView` computed `shows_completed` twice, discarding the first (a wasted query). Deleted the unused `IsOwner` permission class and a dead local var in `CommentSerializer.validate()`. Added focused backend tests for all of the above (analytics regression, cache-invalidation with `django_db(transaction=True)` to genuinely exercise `on_commit`, stats resync, the full Lists CRUD/ownership surface) — backend suite 65→85 passing. Fixed a pre-existing gap that silently no-op'd `__tests__/watchStore.test.ts` (AsyncStorage has no native module under Jest; added the package's own documented mock via a new `jest.setup.js`). `tsc --noEmit` zero errors, both jest suites passing, backend 85/85 — all verified inside the `watchtracker_backend` container (the host venv still can't reach the right Postgres — a native Windows postgres.exe squats on port 5432 alongside Docker's mapping, same pre-existing machine quirk Phase 69 first hit, worked around not fixed). See Phase 69 below.)
**Last Updated (prior):** 2026-07-28 (Phase 69 — user-reported bundle: 9 items across Upcoming's Overdue section (real recency bound this time, gated on the episode's own air date not the show's activity), both home-screen widgets (headless render fix verified against the native module's own source, multi-item day grouping, flat black redesign, resize-envelope widening), Render cold-start UX (new `/health/` endpoint + client warmup poll + real error/retry state — previously `ready` flipped true unconditionally even on total failure), detail-screen action buttons (found correctly wired, added real busy-state feedback), My Movies "Last Watched" (real filter-bucket fix), Discover/Watchlist filter sheets (Trending highlight reverted to normal pill behavior, defensive scroll padding, new `glassFillStrong` opacity token), and new Trailer + Share features on both detail screens — plus a backend perf fix (TMDB `requests.Session` now shared per-process instead of rebuilt on every call). `tsc --noEmit` zero errors, backend trio clean/65-65 (run inside the container after finding the host venv's Postgres was hitting a stray native Windows service on the same port). Full detail in `context.md`/`AUDIT.md`'s Phase 69 entries. Also resolved a previously-open Remaining/Future Work item: `achievements.tsx`/`year-review.tsx` turned out to be root-Stack routes that remount fresh every visit, not sharing Profile/Analytics' frozen-tab staleness class after all — removed from the table below. See Phase 68 below.)
**Last Updated (prior):** 2026-07-24 (Phase 68 — Batch 3 closing pass: cross-checked every reported bug against the phase list (see `AUDIT.md`'s Phase 68 table), corrected the Phase 57/58/60 table rows and their `PROJECT_STATUS.md`/`AUDIT.md` sections to reflect that Batch 2's own "Fixed" claims for them didn't hold on-device, and re-confirmed via a bootstrap pass that Phases 54/55/56/59/61 genuinely do hold. No new bugs found beyond what the batch's own bootstrap/Phase 63-67 work already covered. `tsc --noEmit` stayed at zero errors (first achieved Phase 62) through every phase this batch — full detail in `AUDIT.md`/`PROJECT_STATUS.md`. See Phase 67 below (completion celebration, new feature), then 66 (movies remove/add — investigated, doesn't reproduce, no code change), 65 (profile stats — real fix this time), 64 (Discover filter sheet — real fix this time), 63 (My Shows/My Movies filter sheet — full rework).)
**Last Updated (prior):** 2026-07-24 (Phase 62 — Final closing pass for the master fix prompt's Batch 2 (Phases 54–61): verification, quality re-check, and documentation consolidation, no new feature work (master fix prompt Batch 2, Phase 62, closing phase). Grep-swept every file touched across Phases 54–61 for hardcoded colors, raw `TouchableOpacity` in place of the established `Pressable`/`PressableScale` pattern, `console.log`/`TODO`/`FIXME`/`XXX` debug scaffolding, and backend `permission_classes` gaps — found nothing to fix; the two Phase 57 components (`FloatingFilterButton.tsx`, `WatchlistFilterSheet.tsx`) already correctly use `PressableScale` and `useAppTheme()`, and `FloatingFilterButton.tsx`'s `shadowColor: '#000'` is the platform-universal RN shadow convention, not a themed color needing extraction. Closed both `tsc --noEmit` baseline errors that had carried unchanged across every phase this session (and the session before it): `__tests__/watchStore.test.ts` asserted a stale `state.isLoading` field no longer on `WatchStoreState` (superseded, at an unrecorded earlier point, by five separate per-resource flags — `isLoadingWatchlist`/`isLoadingMovies`/`isLoadingHistory`/`isLoadingProfile`/`isLoadingAnalytics`) — fixed the assertion to `state.isLoadingWatchlist`. `HeroCarousel.tsx`'s internal `useAutoPlay()` typed its `scrollRef` parameter as the non-nullable `React.RefObject<Animated.ScrollView>`, while the caller's own `useRef<Animated.ScrollView>(null)` produces `RefObject<Animated.ScrollView | null>` under the installed TypeScript's `RefObject` typing — widened the parameter type to accept the nullable ref. `tsc --noEmit` now passes with zero errors for the first time across this entire multi-phase engagement (previously 2, and 11 before that in earlier phases). Ran the full backend verification trio: `manage.py check` clean, `makemigrations --check --dry-run` reports no changes, `pytest` inside `watchtracker_backend` — 65/65 passing, unchanged from Phase 60 (no backend files touched since). Confirmed `git status --short` shows exactly the expected touched-file set across the whole batch plus this phase's two fix files, nothing stray. Consolidated one previously-deferred item into `ROADMAP.md`'s Remaining/Future Work table rather than leaving it buried only in Phase 60's prose: `achievements.tsx`/`year-review.tsx` share the identical mount-only fetch staleness Phase 56/60 fixed elsewhere, one hop from Analytics under the same frozen tab stack, still unfixed. No new bugs beyond the two baseline type/test issues just closed — this was an audit-and-verify phase, not a feature phase. See Phase 61 below.)
**Last Updated (prior):** 2026-07-24 (Phase 61 — Widget reliability (offline/empty) audit: audited every `syncWidgetData()` call site (`fetchWatchlist`, `toggleWatchState`, `bulkToggleWatchState`, `addShowToWatchlist`, `removeShowFromWatchlist` in `store/watchStore.ts`) and confirmed each only fires after its own API call actually succeeds — never on the optimistic-update or rollback paths — so a failed or offline mutation never pushes stale/incorrect data to the widget; no gap found there (master fix prompt Batch 2, Phase 61). Re-confirmed the existing offline-resilience path is genuinely sound: Android persists the last successful sync to `SharedPreferences`'s `widgetData` key, and `widgets/android/WidgetProvider.tsx`'s `widgetTaskHandler` independently re-reads it on every OS-triggered redraw (resize, `updatePeriodMillis` tick) with no network dependency; iOS relies on WidgetKit's own snapshot persistence via `updateSnapshot()`; `app/_layout.tsx`'s `AppState` background-flush effect and the `registerWidgetTaskHandler` wiring were both re-verified correct (guarded per-platform, wrapped in try/catch, registered at module scope). Real gap found: the widgets' "nothing to show" branch collapsed three genuinely different states into one identical message — never synced yet (fresh install/cleared storage: Android reads back `null` from `SharedPreferences`, iOS props are `undefined` before the first snapshot), explicitly logged out (`clearWidgetData()`, called from `app/settings.tsx` on sign-out, wrote an indistinguishable `{watchlist: [], upcoming: []}` — its own comment says the intent was purely privacy, "Otherwise the home-screen widgets keep showing this account's watchlist to whoever uses the device next," but the resulting copy then told the next person "your watchlist is empty" instead of prompting them to log in), and a genuinely-synced, genuinely-empty account. Fixed by adding a `loggedOut: true` marker to `clearWidgetData()`'s payload (both platforms) and branching all four widget files' empty-state copy on it: "Open Glix to sync your watchlist/shows." (never synced) / "Log in to see your watchlist/upcoming episodes." (logged out) / the original empty copy (genuinely empty), unchanged otherwise. Deliberately did not add an explicit retry mechanism to `syncWidgetData()`'s own try/catch (still a single best-effort attempt, logging and swallowing on failure) — the codebase already has three independent self-healing refresh paths (the next successful mutation's own `syncWidgetData()` call, Android's OS-driven periodic redraw re-reading the last-good cache, and the `AppState` background-flush effect), so a bespoke retry/backoff would have been an unneeded abstraction duplicating coverage that already exists. Files: `store/watchStore.ts`, `widgets/android/WatchlistWidget.tsx`, `widgets/android/UpcomingWidget.tsx`, `widgets/ios/WatchlistWidget.tsx`, `widgets/ios/UpcomingWidget.tsx`. Verified: `tsc --noEmit` — 2 errors, same pre-existing baseline, zero new. Not verifiable this session: no device — actual on-screen copy/behavior across a real logout, a real fresh install, and Android's periodic redraw picking up the new `loggedOut` flag.)
**Last Updated (older):** 2026-07-24 (Phase 60 — audited every `total_time_watched` mutation path and the streak recalculation safety net for correctness, and traced the frontend's actual refresh triggers rather than assuming the existing fetch-on-mount calls were sufficient (master fix prompt Batch 2, Phase 60). Backend: confirmed every mutation site — single episode toggle, cascade bulk toggle, single movie toggle, remove-show-from-watchlist, remove-movie-from-watchlist, TV Time import completion — uses the same F()-expression atomic update with a consistent non-negative floor guard; found no gap. Frontend: confirmed `watchStore.ts`'s episode/movie toggle actions already do the correct optimistic-then-authoritative-reconcile dance on `state.profile.total_time_watched`, with rollback to the pre-optimistic snapshot on failure — no drift risk found there either. Found a real, previously-unaddressed gap: no admin tool existed to recover a profile whose `total_time_watched` has drifted from actual watch history (only `WatchStreak` had an idempotent Celery recalculation task as a safety net) — added a new Django admin action, "Recalculate total watch time from history", on `UserProfileAdmin` that re-sums every `WatchState`/`MovieWatchState` row's current runtime, documented as a drift-correction tool (not routine maintenance, since a title's runtime_minutes can shift on TMDB after it was originally credited) — sanity-checked the exact aggregation against the real dev database and it correctly surfaced genuine drift on an existing profile (8413 stored vs 8683 recomputed minutes), confirming both that the tool works and that this gap was real, not hypothetical. Also added a companion admin action on `WatchStreakAdmin` to manually queue the existing `recalculate_watch_streak` Celery task per user — re-verified that task's post-Phase-40 logic is still correct and idempotent, but confirmed it is not on `CELERY_BEAT_SCHEDULE` and only ever fires automatically after a TV Time import completes, so the new admin action is the only manual trigger available for the ordinary day-to-day case. Separately found and fixed a real staleness bug in `app/analytics.tsx`: its dashboard/streak/heatmap/genres/completion/monthly-recap fetches only ran once on mount, and because this screen's stack is frozen (not unmounted) when the user switches tabs, watching something on another tab and switching back to Profile left every one of these server-computed aggregates stale with no refetch trigger — the same staleness class Phase 56 fixed for the Watch History tab, but unlike `total_time_watched`/history there, these aggregates aren't cheap to patch from the mutation site, so the minimal correct fix was `useFocusEffect` (first use of this hook in the codebase; it's a standard `@react-navigation/native` hook, already a direct dependency, not a new one). Flagged, not fixed this phase: `achievements.tsx` and `year-review.tsx` have the identical mount-only fetch pattern and are one hop from Analytics under the same frozen tab stack — same latent bug class, out of this phase's bounded scope, worth a dedicated look later.)
**Last Updated (older):** 2026-07-24 (Phase 59 — the rating/review card (`RatingReviewCard.tsx`, shared by both show and movie detail screens) saved every rating and note silently, with no confirmation the save actually happened, no explicit way to save a note beyond an implicit blur, a placeholder whose "only visible to you" reassurance vanished the instant the user started typing (placeholders disappear on non-empty input), and no tap feedback distinguishing a real rating change from the component's generic press-in/out scale (master fix prompt Batch 2, Phase 59). Added an `onSaved` callback prop, wired at both `app/show/[id].tsx` and `app/movie/[id].tsx` into a new dedicated `reviewSnackbarMessage` state and a third `Snackbar` instance alongside each screen's existing added/removed-from-watchlist ones (same root-level-Snackbar convention, not a toast nested inside scrolling content) — fires "Rating saved" / "Note saved" / "Review deleted" after each round-trip succeeds. Added an explicit "Save note" button (disabled unless the note actually differs from what's persisted, tracked via new `savedNote` state) alongside the pre-existing save-on-blur. Moved the privacy reassurance out of the placeholder into a persistent caption above the input ("Private — only visible to you"), shortening the placeholder itself to "Share your thoughts...". Gave each star a real per-tap pop animation via a new internal `AnimatedStar` sub-component (Reanimated `withSequence`/`withSpring`, staggered by position so jumping from 1 to 5 stars ripples left-to-right instead of popping in unison), firing only on the false-to-true activation transition so the initial load of an existing rating doesn't animate. See Phase 60 below.)
**Last Updated (older):** 2026-07-24 (Phase 58 — Discover's filter sheet, and as of Phase 57 this same batch the new My Shows/My Movies filter sheet, clipped their tail content once it exceeded the sheet's fixed height, with no way to scroll to it (master fix prompt Batch 2, Phase 58). Root cause: each sheet's `ScrollView` had no `style` (only `contentContainerStyle`), so it sized itself to its full content instead of the sheet's remaining space, and Android's implicit clip-on-borderRadius silently ate the tail with no scroll affordance. Fixed `DiscoverFilterSheet.tsx` and `WatchlistFilterSheet.tsx` with `flex: 1` on the ScrollView (both use a fixed pixel sheet height); `LanguageFilterModal.tsx` uses `maxHeight` instead so got `flexShrink: 1` there (flex:1 would have collapsed short lists to zero height). Also gave every single-select filter pill — including Discover's "Trending" sort and the new Status pills in `WatchlistFilterSheet` — real toggle-off support, matching genre/anime/language which already had it. Regression audit: confirmed genre, language, anime, and `fetchFilteredResults`/`loadMoreFilteredResults` pagination all untouched. See Phase 57 below.)
**Last Updated (older):** 2026-07-24 (Phase 57 — My Shows / My Movies filter-pill row kept absorbing new pills (status, Language, Anime) with no shared layout budget, which is what actually drove the pill-row height regression — each addition just made the row's intrinsic content a little taller with nothing checking the total (master fix prompt Batch 2, Phase 57). Replaced the horizontal pill row entirely with a floating "FILTERS" button (`FloatingFilterButton.tsx`) opening a new bottom sheet (`WatchlistFilterSheet.tsx`, modeled on `DiscoverFilterSheet`'s Reanimated spring sheet) shared by both screens. Tab-set change: dropped the "Up to Date" status filter in favor of a "Last Watched" sort toggle (sorts by `WatchlistEntry.last_watched_at` descending, nulls last) — added to both My Shows and My Movies, where Movies has no equivalent timestamp field so `MovieWatchlistItem.updated_at` doubles as one, now bumped client-side on mark-watched only inside `toggleMovieWatchState`. Also added a new "Animation" tag filter for Movies (`hasAnimationGenreString()`, new in `lib/anime.ts`) — Animation genre in any language, deliberately broader than the existing Anime filter which additionally requires Japanese. See Phase 56 below.)
**Last Updated (older):** 2026-07-24 (Phase 56 — Watch History tab desynced from real watch activity, only ever refreshing on mount/pull-to-refresh (master fix prompt Batch 2, Phase 56). Root cause: neither `toggleWatchState()` nor `bulkToggleWatchState()` touched `history` state at all. Fix: both now update `history` optimistically (prepend on watch, filter-out on unwatch) in the same `set()` as the watchlist update, with the same snapshot-and-revert-on-error convention already used for `watchlist`/`profile`. Audited every other Shows Hub tab — WATCH NEXT/HAVEN'T WATCHED FOR A WHILE/HAVEN'T STARTED already recompute correctly via `useMemo` on `watchlist`; Watch History was the only tab with separately-fetched state. See Phase 55 below.)
**Last Updated (older):** 2026-07-24 (Phase 55 — Widget's "AIRING SOON" list re-flooded with the same backlog Phase 54 just bounded in-app (master fix prompt Batch 2, Phase 55). Root cause: `syncWidgetData()`'s upcoming filter only bounded the future end (`airDate <= windowEndIso`), no lower bound, so Overdue items sailed straight through — added `airDate >= todayIso`. Also redesigned both platforms' Upcoming widget rows: bigger right-aligned day-count badge (`formatDayBadge()`), real glassmorphism card styling matching `lib/theme.ts`'s dark tokens. See Phase 54 below.)
**Last Updated (older):** 2026-07-24 (Phase 54 — Upcoming tab flooded with backlog, not scoped to true upcoming/overdue (master fix prompt Batch 2, Phase 54). Bounded `buildUpcomingItems()`'s overdue item to started shows watched-or-aired within the last 14 days (reusing `buildRows()`'s existing recency window), and made the OVERDUE section a collapsible "OVERDUE (N)" header defaulting closed. See Phase 53 below for the prior batch's closing pass.)

Legend: ✅ Complete · 🟨 Partial · ⬜ Not Started

---

## Phases Completed

| Phase | Name | Date |
|-------|------|------|
| 1 | JWT Auth + Watchlist Core | 2026-07 |
| 2 | Shows Hub V2 (FlashList, Cascade, Calendar) | 2026-07 |
| 2.5 | Animated Checkmark Micro-interactions | 2026-07 |
| 3 | Movies Hub + MovieCache model | 2026-07 |
| 4 | Discover Hub (HeroCarousel, TMDB Feed) | 2026-07 |
| 5 | Profile Hub + TV Time Import | 2026-07 |
| 6 | Home Screen Widgets (iOS + Android) | 2026-07 |
| 7 | TMDB Architecture Audit & Hardening | 2026-07 |
| 8 | Movie Details Screen + Search Engine | 2026-07 |
| 9 | Shows Hub Dual-Tab Refactor (TV Time-style WATCH LIST / UPCOMING) | 2026-07 |
| 10 | Search → Add → Route → Categorize Flow | 2026-07 |
| 11 | Catch-Up Modal & Chronological Tracking | 2026-07 |
| 12 | Adaptive Light/Dark Theming + Premium Polish | 2026-07 ✅ |
| 13 | Global List/Grid Layout Toggle | 2026-07 ✅ |
| 14 | Profile Avatar Picker + Badge-System Fixes | 2026-07 ✅ |
| 15 | New/Announced Seasons Surface in Upcoming | 2026-07 ✅ |
| 16 | Avatar Picker "Cast" Tab → Real Characters | 2026-07 ✅ |
| 17 | Catch-Up Check Server-Side + Mark/Unmark Season Toggle | 2026-07 ✅ |
| 18 | Upcoming Tab Day-Wise Section Grouping | 2026-07 ✅ |
| 19 | UX Audit Bundle (Undo, Watchlist Search, Onboarding Quick-Add) | 2026-07 ✅ |
| 20 | Profile Hub Deep QA Audit | 2026-07 ✅ |
| 21 | Discover Hub Deep QA Audit + "Network Error" Root Cause | 2026-07 ✅ |
| 22 | Movies Hub Deep QA Audit | 2026-07 ✅ |
| 23 | Shows Hub Deep QA Audit | 2026-07 ✅ |
| 24 | TV Time GDPR Import Pipeline (Celery-backed) | 2026-07 ✅ |
| 25 | Pre-deployment DevSecOps/API/UI/UX Audit | 2026-07 ⚠️ CONDITIONAL |
| 26 | Django Admin Modernization (django-unfold) | 2026-07 ✅ |
| 27 | Sign in with Google/Apple (ID-token verification, not django-allauth) | 2026-07 🟨 |
| 28 | Forgot Password via email OTP + EAS Android build fix | 2026-07 🟨 |
| 29 | Rapid Pre-Deployment Audit + Language Filter & Analytics Back Button | 2026-07 ✅ |
| 30 | Glix Rebrand + Categorized Language Filter + Shows Hub Default Tab | 2026-07 ✅ |
| 31 | Push Notifications Actually Wired End-to-End | 2026-07 🟨 |
| 32 | Premium Animated Splash | 2026-07 🟨 |
| 33 | Final Pre-Deployment Sweep + Render Deployment Readiness | 2026-07-20 ✅ |
| 34 | Import Reliability + Widget/Google-Sign-In/Navigation-Perf Fixes | 2026-07-21 🟨 |
| 35 | Watchlist Under-Fetch Fix (`page_size=all`) — Profile/Hub/Upcoming/Widget | 2026-07-22 🟨 |
| 36 | Deep-Link Back-Nav Dead End Fix + Widget UI/Empty-State Re-Verification | 2026-07-22 🟨 |
| 37 | Season/Episode Load Latency + Discover Feed TMDB Throughput Fixes | 2026-07-22 🟨 |
| 38 | Backup/Export Two-File Rework (Shows + Movies, mirroring TV Time import) | 2026-07-22 🟨 |
| 39 | Card-Size Polish (FlashList `estimatedItemSize` Audit — 2 Fixed, 7 Deferred) | 2026-07-22 🟨 |
| 40 | Google Sign-In Final Audit (No Code Change) + Overall Pre-Push Verification (Celery SSL Crash-Loop Found & Fixed) | 2026-07-22 ✅ |
| 41 | Shows Hub Status-Pill Correctness (`last_watched_at` recency fix) + Per-Second Re-render Gate | 2026-07-23 ✅ |
| 42 | TV Time Import: Chunked/Resumable Processing + Diff-Aware Re-Import | 2026-07-23 ✅ |
| 43 | Home-Screen Widget Reliability, Episode Tap-Through, Countdown, 2-Week Window + iOS Widget Rewrite | 2026-07-23 🟨 |
| 44 | Outside-Row Mark/Unmark Season Watched (SeasonCard checkmark, reuses Catch-Up cascade) | 2026-07-23 ✅ |
| 45 | Dynamic FlashList Card Sizing — removed dead `estimatedItemSize` (FlashList v2 auto-sizes), fixed real 2→3 column oversized-card cause | 2026-07-23 ✅ |
| 46 | Remove/Undo "Add to Watchlist" — full-delete `DELETE` endpoints (show + movie), snapshot-based Undo via `Snackbar` | 2026-07-23 ✅ |
| 47 | Upcoming Tab Aired-But-Untracked Episodes — "OVERDUE" items stay visible past their air date with inline mark-watched | 2026-07-23 ✅ |
| 48 | My Shows/My Movies Filter Pill Scroll Fix + Anime Filter — scrollable pill row, shared Animation+`ja` heuristic (`lib/anime.ts`) | 2026-07-23 ✅ |
| 49 | Add-to-Watchlist No Longer Force-Navigates — in-place pill flip + Snackbar confirmation, onboarding's bulk-add flow intentionally exempted | 2026-07-23 ✅ |
| 50 | Logout Modal Polish + Login Logo + "Akony" Font Branding — new `LogoutConfirmModal`, `expo-font` infra added, wordmark on login + splash | 2026-07-23 ✅ |
| 51 | Discover Hub Filters/Sort/Language/Anime/Pagination — Critically Acclaimed sort, language + anime filters, real infinite-scroll | 2026-07-23 ✅ |
| 52 | Review/Rating System — `ShowReview`/`MovieReview` models, private-by-default 5-star + note, new `RatingReviewCard` on both detail screens | 2026-07-23 ✅ |
| 53 | Final Performance Pass + Pre-Push Audit + Docs Consolidation — season-screen latency re-confirmed fresh, full color/Pressable/auth/dependency audit, zero regressions | 2026-07-23 ✅ |
| 54 | Upcoming Tab Flood Bounded — overdue items now gated to started-and-recently-behind shows (14-day window, reused from `buildRows()`), collapsible "OVERDUE (N)" section defaulting closed | 2026-07-24 ✅ |
| 55 | Widget Flood Fix + Redesign — `syncWidgetData()` now excludes Overdue items from the widget entirely (strictly-future only), Upcoming widget rows redesigned with a bigger right-aligned day-count badge + glassmorphism card styling (Android + iOS) | 2026-07-24 ✅ |
| 56 | Watch History Live Sync — `toggleWatchState()`/`bulkToggleWatchState()` now update the Watch History tab optimistically (prepend/filter, snapshot-and-revert on error), matching the existing watchlist convention; audited every other Shows Hub tab, all already correct | 2026-07-24 ✅ |
| 57 | My Shows/My Movies Filter Overhaul — pill row replaced with a floating "FILTERS" button + bottom sheet (`WatchlistFilterSheet.tsx`), fixing the pill-row height regression; "Up to Date" filter replaced with a "Last Watched" sort on both screens; new "Animation" tag filter for Movies | 2026-07-24 ⚠️→✅ redone Phase 63 (shipped rendering inline behind the list — mount-order bug) |
| 58 | Filter Sheet Scroll-Clipping + Full Toggle-Off — fixed `DiscoverFilterSheet`/`WatchlistFilterSheet`/`LanguageFilterModal` all clipping tail content past their fixed/max height with no scroll; every single-select filter pill (incl. "Trending", Status) now supports toggle-off; genre/language/anime/pagination re-verified clean | 2026-07-24 ⚠️→✅ redone Phase 64 (safe-area padding + Trending highlight-by-default bug) |
| 59 | Rating/Review Save Confirmation + Star Animation — `onSaved` callback wired to a new screen-level Snackbar ("Rating saved"/"Note saved"/"Review deleted"), explicit "Save note" button, privacy caption moved out of the placeholder, per-star Reanimated pop animation | 2026-07-24 ✅ |
| 60 | Profile Stats Sync Correctness — audited every `total_time_watched` mutation path (clean), added `recalculate_total_time_watched`/`recalculate_streak_action` admin recovery tools, fixed Analytics dashboard/streak/heatmap staleness on Profile-tab refocus (`useFocusEffect`) | 2026-07-24 ⚠️→✅ this audit was real but targeted the wrong screen — redone Phase 65 for the actual Profile Hub tab |
| 61 | Widget Reliability (Offline/Empty) — audited every `syncWidgetData()` call site (all correctly success-gated), re-confirmed Android SharedPreferences cache + `WidgetProvider.tsx`/iOS WidgetKit snapshot offline resilience, fixed widgets showing "empty" instead of "log in"/"syncing" after logout or before first sync (`loggedOut` marker) | 2026-07-24 ✅ |
| 62 | Final Closing Pass — closed both standing `tsc --noEmit` baseline errors (zero errors for the first time this engagement), full backend/grep/git-status verification, deferred item consolidated into Remaining/Future Work | 2026-07-24 ✅ |
| 63 | My Shows/My Movies Filter Sheet Rework — fixed real mount-order bug (sheet painted behind the list despite correct `position: absolute`), status tabs restored to a top pill row, sheet trimmed to Language + tags only, `FloatingFilterButton` rebuilt bottom-centered/safe-area-aware/always-accent | 2026-07-24 ✅ |
| 64 | Discover Filter Sheet Real Fix — safe-area-aware bottom padding (was clipped under gesture-nav insets), Trending sort pill no longer renders as falsely "active" by default, always-visible scrollbar | 2026-07-24 ✅ |
| 65 | Profile Hub Watch-Time Stats Real Fix — Months/Days/Hours/Mins now derived client-side from `total_time_watched` (backend never returned the 3 derived fields in any toggle response, so they were permanently frozen), `useFocusEffect` added to the actual Profile tab | 2026-07-24 ✅ |
| 66 | Movies Remove/Add-to-Watchlist — investigated, does not reproduce; appears already fixed by Phase 46, predating this batch's bug list | 2026-07-24 🟢 no code change |
| 67 | Completion Celebration — confetti + non-blocking banner when a show's final episode is marked watched and the show has fully ended, trigger computed from the toggle action's own before/after state (never a refetch), Reanimated-only | 2026-07-24 ✅ |
| 68 | Batch 3 Closing Pass — cross-checked every reported bug against the phase list, corrected Phase 57/58/60's "Fixed" claims in place, re-confirmed Phases 54/55/56/59/61 genuinely hold, full quality/performance re-check | 2026-07-24 ✅ |
| 69 | User-Reported Bundle — Overdue real recency bound (episode air date, not show activity), widget headless-render fix + multi-item day grouping + flat redesign + resize-envelope widening, Render cold-start health-check/warmup/retry UX, detail-screen action-button busy states, My Movies Last Watched real fix, Discover Trending highlight reverted + defensive scroll padding, Watchlist sheet opacity token, new Trailer + Share features, shared TMDB session perf fix | 2026-07-28 ✅ |
| 70 | Multi-User Performance & Stability + Add-to-List — gunicorn gthread concurrency + `max-requests` recycling, short-TTL per-user response cache with signal-based invalidation for Watchlist/Movie endpoints, stats resync endpoint + tap-to-sync UI, Android widget countdown parity fix, Movies Hub "Last Watched" pill, new user-created Lists feature (models/API/store/screens/sheet), 4 confirmed bug fixes (AnalyticsAchievementsView 500, duplicate query, dead permission class, dead local var), Jest AsyncStorage mock fix | 2026-07-29 ✅ |
| 71 | Achievements Silent-Failure Fix + Recommendations/Digest/Share — shared `ErrorState.tsx` wired into all 4 analytics screens (failed fetch no longer looks like "0 badges earned"), shareable Year in Review image export (`react-native-view-shot` + `expo-sharing`), content-rich weekly push digest (movies + top show + upcoming count), real cross-library "For You" recommendations (`GET /api/recommendations/for-you/`, new Discover row) | 2026-07-29 ✅ |
| 72 | TV Time Import Overhaul + Free-Tier Hardening — cached external-id resolution, bulk episode upsert, `ImportJob.payload_fingerprint`, self-healing stalled-import beat task, progress-based client polling, `WatchlistView` payload slimming (~25k model instances → 2 flat queries), gzip, Celery/gunicorn free-tier tuning, widget countdown → date-only label | 2026-07-31 ✅ |
| 73 | Widget Countdown+Real Air-Time Restore + Per-Segment Recommendations + Push-Notification Fixes — countdown restored + new TVmaze-sourced local release time, "For You" split into independent tv/movie feeds, 3 push bugs fixed (foreground display, fresh-login token registration, new-episode alert condition), Cascade Catch-Up badge/streak/cache-bust gap found and fixed | 2026-07-31 ✅ |
| 74 | 14-Item Bundle: Unreleased-Content Gating (Movies) + Half-Star Ratings + Full Social Layer + Watch-Activity Full History + Movie Analytics + Avatar Picker Expansion + Performance Pass + Security/Polish Audit — `Follow` model/`is_private` (migration `0016`), half-star `DecimalField`+`CheckConstraint` (migration `0015`), `?range=all` heatmap with fixed-threshold intensity, `AnalyticsMoviesView`, TMDB timeout-budget fix + thread-pooled calls, `CONN_MAX_AGE`/Redis timeouts, request dedup+abort, list-row `React.memo` + watchStore rebuild-scope fixes (user-reported "laggy" follow-up), username-race fix | 2026-08-01 ✅ |
| 75 | Air-Time Truth + Anime Split + Rewatch + Community Reviews + Performance — real per-episode air times via TVmaze `airstamp` (`CachedEpisode.air_datetime`, migration `0017`) + countdown removed from the widget, first-class Shows/Anime split (`HubHeadingSwitch`, new "My Anime" profile screen), reviews gated on watched, context-aware Lists defaults, default-layout preference system (global + per-screen override), Community Activity feed switched to real reviews (+ self-follow-button fix + Discussions 8→1 request collapse), rewatch system (`ShowRewatch`/`RewatchEpisodeState`/`MovieRewatch`, migration `0018`, parallel to `WatchState`), Celery/Redis cost pass + 5 cartesian-join query fixes + 2 N+1 fixes, closing sweep (`FilterPill` extraction, dead-code removal); plus a user-reported auto-logout bug fixed via 2 independent root causes in the token-refresh/auth-boot path | 2026-08-03 ✅ |
| 76 | Post-Update "Everything Blank" Investigation — user reported Discover/Profile/most tabs broken right after Phase 75's EAS update + backend redeploy; exhaustive investigation (git diff, `tsc`, live production backend testing against fresh + fully populated accounts across every Phase 75 endpoint) found no code or backend regression. Most plausible cause: Render free-tier cold-start window coinciding with the fresh redeploy, compounded by the returning-user boot path skipping the cold-start-aware wait the login path already has. Shipped `useColdStartHint()` "waking up the server" messaging on Discover/Community, plus the app's first-ever `ErrorBoundary` (confirmed completely absent before this) | 2026-08-03 ✅ |

---

## Phase 34 — Import Reliability, Android Widget, Google Sign-In Diagnostics, Navigation Perf

User (relaying a real-world test by their brother, the app's first outside user) reported the TV Time import undercounting/showing "Import Failed" despite the backend actually succeeding, the Android home-screen widget stuck at a tiny 2x2 with no tap-through, Google Sign-In failing with a generic error, general intermittent "Network Error" banners, and laggy navigation between tabs/screens. Full root-cause writeup in `AUDIT.md`.

### Done
- ✅ Import poll resilience (`pollImportJob`), idempotent import-job creation (`TVTimeImportView`), orphaned-job self-healing (`ImportJob.updated_at`, migration `0009`), bounded worker time (`soft_time_limit`), negative TMDB-404 caching (`get_season_episodes`), and always-refetch-on-settle in `profile.tsx`.
- ✅ Android widget resized (resizable 4x2 default), background auto-refresh (`updatePeriodMillis`), scrollable multi-row list, tap-through deep link to the specific show (`watchtracker://show/<id>`), missing `id` on the Upcoming widget payload added.
- ✅ `extractErrorMessage` no longer discards real error messages; GoogleSignin native error codes mapped to plain explanations.
- ✅ Real navigation-lag bug found and fixed: 6 files subscribed to the entire Zustand store with no selector, `app/_layout.tsx` worst of all since it wraps the whole app.
- 🟡 Google Sign-In's most likely real-world blocker (Android OAuth client's SHA-1 in Google Cloud Console) is outside the repo — flagged with exact next step, not something code alone can fix.
- 🟡 Not verifiable this session: no Android device/emulator attached, so widget resize/scroll/tap-through and the navigation-perf improvement are unconfirmed on real hardware.
- ✅ `backend/.env.prod` untracked from git per the user's decision (secrets in git history still need rotating by hand, on the user's own schedule).
- ✅ EAS Update (OTA) configured (`expo-updates` + `eas update:configure`) so future JS-only fixes can ship instantly without a full APK rebuild — takes effect starting with the next build after this one, not the in-flight `preview` build.

---

## Phase 29 — Rapid Pre-Deployment Audit + Language Filter & Analytics Back Button

User requested a rapid pre-deployment audit (security/config, API health, UI/UX polish, layout diagnostics), then mid-audit asked for two feature additions: a language filter on Profile > My Shows/My Movies, and a missing back button on the Analytics screen. Full findings in new `DEPLOYMENT_READY.md` (root of repo).

### Done
- ✅ **CRITICAL bug found and fixed:** `MovieRow.tsx`/`ShowRow.tsx`'s animated watched-checkmark used `c.edgeLight` for its unselected border — resolves to `rgba(255,255,255,0.95)` in the light theme (`lib/theme.ts`), invisible against the row's own light background. `edgeLight` is a glass rim-light token (correct use in `GlassSurface.tsx`/`LiquidTabBar.tsx`), not a general border color; switched both to `c.hairline`. A visually similar `discover.tsx` usage was checked and left alone — that one floats over a photo backdrop, a documented legitimate exception.
- ✅ 12 files converted from plain `Pressable` + manual pressed-opacity to `PressableScale`: `login.tsx`/`register.tsx`/`forgot-password.tsx` submit buttons, `settings.tsx` logout, `search.tsx`/`profile/shows.tsx`/`profile/movies.tsx` rows + back buttons, `ContinueWatchingCard.tsx`/`SeasonCard.tsx` whole-card, `MVPVotingSheet.tsx` cast row, `EmotionPicker.tsx` chips.
- ✅ `loading.tsx` upgraded to `SafeAreaView` for full consistency (22/26 screens already had it).
- ✅ Everything else audited clean, no fix needed: `DEBUG`/`SECRET_KEY`/`ALLOWED_HOSTS`/HSTS already fail-closed in `prod.py`; TMDB key already log-masked; `FlashList estimatedItemSize` already set everywhere; `app.json` bundle IDs/assets already correct; `KeyboardAvoidingView` already correct on all 3 auth screens; `numberOfLines` already applied everywhere it matters.
- 🟨 **Confirmed with the user, left as a documented blocker, not guessed:** `eas.json`'s `production` build profile has no `EXPO_PUBLIC_API_URL` — a production build would fall through to `localhost`. No production backend exists yet, so this stays open until one does.
- ✅ **Language filter — the request's own premise was wrong, fixed anyway:** it assumed `original_language` already existed on `ShowCache`/`MovieCache`. Neither the field nor a model named `ShowCache` existed (the real model is `CachedShow`). Added end-to-end: new `original_language` field + migration `0008_add_original_language` on both `CachedShow`/`MovieCache`, populated from TMDB in the only 2 call sites that write these models (`TMDBService.get_show_details()`/`get_movie_details()`), serialized through `CachedShowSerializer`/`MovieCacheSerializer`. New shared `selectedLanguage`/`setLanguageFilter()` in `watchStore.ts` (persisted, mirrors `preferredLayout`). New `components/LanguageFilterModal.tsx`, wired into both `profile/shows.tsx` and `profile/movies.tsx` as a "Language" pill — filtering is 100% client-side against the already-fetched cache, no new API request. Existing cached rows show blank language until next TMDB refresh (expected, non-breaking). Both screens' empty-state copy corrected for the language-filter-empties-the-list case.
- ✅ **Analytics back button — confirmed missing by reading the file, not assumed:** `app/analytics.tsx`'s header had no back button at all. Added `PressableScale` + `ArrowLeft` + `router.back()`, matching `achievements.tsx`'s exact bare-icon treatment (its closest sibling screen shape).
- ✅ Verified: `manage.py check` clean, `makemigrations --check` clean, `tsc --noEmit` shows only pre-existing baseline errors (FlashList v2 type mismatch, SDK-57 `@expo/ui` widget type mismatch, 1 pre-existing test file, 1 pre-existing `HeroCarousel` ref issue) — none touching any file this pass changed.
- 🟨 Not run this session: on-device manual smoke test of the language filter UI and the new back button (no device/emulator attached).

---

## Phase 32 — Premium Animated Splash

User supplied a full execution prompt — choreography table, locked design tokens, a ready-to-drop-in `AnimatedSplash.tsx` reference component — asking for the static splash-icon → static loading screen hand-off to become one seamless animated sequence: native flat-black splash → Reanimated/SVG logo-draw-on → crossfade into the app once `loading.tsx`'s existing prefetch gate resolves.

### Done
- ✅ **New `components/AnimatedSplash.tsx`:** glass disc fade/scale-in, SVG ring draws clockwise via `strokeDashoffset`, core dot spring-bounces in, "GLIX" wordmark reveals letter-by-letter staggered, breathing glow loop until `ready`, 1400ms-floor + 380ms scale+fade exit. Only already-installed deps (`react-native-reanimated`, `react-native-svg`) — no new native module. Respects `useReducedMotion()`.
- ✅ **One real bug in the reference component caught and fixed:** `Easing.inOut(Easing.sine)` doesn't exist on Reanimated's `Easing` (only `Easing.sin`) — `tsc --noEmit` flagged it as 2 new errors; fixed, not filed as pre-existing.
- ✅ **`loading.tsx` rewritten:** dropped its own redundant 600ms min-display wait (superseded by the new component's 1400ms floor), dropped the static wordmark/spinner, kept the exact same `Promise.all([fetchProfile(), fetchWatchlist()])` gate and `params.next` fallback, now driving `<AnimatedSplash ready={...} onExitComplete={...} />`.
- ✅ **`_layout.tsx`:** added `expo-splash-screen` (not a dependency before this pass) — `preventAutoHideAsync()` at module scope, `hideAsync()` on first JS paint.
- ✅ **`app.json`:** `splash.image`/`resizeMode` (static logo on white) removed, `backgroundColor` set to `#000000` — logo now only ever renders via the animated JS layer. `splash-icon.png` left on disk untouched.
- ✅ Verified: `tsc --noEmit` zero new errors after the `Easing` fix — same 4 pre-existing baseline categories as Phase 31. Grepped all touched files for stray branding — only pre-existing, unrelated bundle-identifier/scheme strings matched, nothing new.
- 🟨 **Flagged, not fixed — scope decision:** the execution prompt models `loading.tsx` as the cold-boot splash gate; it isn't for an already-logged-in user, who skips `/loading` entirely via `_layout.tsx`'s own separate boot gate straight into `(tabs)`. This pass covers the post-login/register/reset transition only — covering the warm-session cold boot too would mean lifting the splash above the `Stack` as an always-mounted overlay, a materially bigger change than requested.
- 🟨 **Not verifiable without a device/emulator:** no-flash-at-cold-start, reduced-motion collapse, and exit-crossfade feel are all unconfirmed on-device claims.

---

## Phase 31 — Push Notifications Actually Wired End-to-End

User pointed at the Settings screen (New episode alerts / Weekly digest toggles) and asked if push notifications actually work. They didn't, past storing a preference — `NotificationPreference` existed with `push_token`/`notify_new_episode`/`notify_weekly_digest`, and the client registered a token and PATCHed the toggles, but nothing on the backend ever read those fields to send anything, and no Celery Beat process existed to run anything on a schedule anyway.

### Done
- ✅ **New `core/push_notifications.py`:** `notify_users()` batches Expo push messages (100/request) to `https://exp.host/--/api/v2/push/send` via the already-pinned `requests` lib. Clears any token Expo reports `DeviceNotRegistered` for.
- ✅ **New-episode detection wired into `refresh_show_cache`:** diffs each show's cached episode ids before/after resync; an episode that's both new and airing today dispatches `notify_watchers_of_new_episodes`, pushing to every non-archived Watchlist owner with `notify_new_episode=True`.
- ✅ **New `send_weekly_digest` task:** per-user trailing-7-day watched-episode count, pushed to everyone with `notify_weekly_digest=True`; skips users with nothing watched that week.
- ✅ **Root cause of "nothing happens at all": no Celery Beat service.** `docker-compose.yml` only ran a `celery` worker (executes tasks it's told to, never schedules anything itself). Added a `celery-beat` service + `CELERY_BEAT_SCHEDULE` in `config/settings/base.py` (`sync_active_shows` every 6h, `send_weekly_digest` Mondays 9am).
- ✅ **Client bug fixed in passing:** `lib/notifications.ts` declared a `projectId` but never passed it to `getExpoPushTokenAsync()`. Now passes the real EAS project id from `Constants.expoConfig?.extra?.eas?.projectId`.
- ✅ Verified: `manage.py check` clean, new tasks/module import cleanly under `config.settings.dev`, `CELERY_BEAT_SCHEDULE` resolves to real `crontab` objects, `tsc --noEmit` shows zero new errors (same pre-existing baseline as Phase 30).
- ✅ **Container rebuild done, same session:** `docker compose up -d --build` run after explicit user confirmation — all 5 containers (`backend`/`celery`/`celery-beat`/`db`/`redis`) confirmed `Up`, `celery-beat` logs confirmed clean startup + Redis broker connection.
- 🟨 **Not verifiable without a real device:** an actual push landing on a phone needs a permission-granted physical device / real EAS dev-client build and either a show airing a genuinely new episode or the Monday digest firing. The send path itself is unit-verified; the last mile is standard for push work and is on the user's device.
- 🔴 **Phase 73 correction — three real bugs found in this "done" feature, all fixed:** (1) the new-episode alert's "was this episode already known" check ran *before* that day's re-fetch, but the 6-hourly `sync_active_shows` sweep plus TMDB publishing episodes weeks ahead meant an episode was *always* already cached by the time its air date arrived — the condition could essentially never be true in practice, not just in an edge case. Fixed via a new `CachedEpisode.notified_at` gate. (2) a token registered at cold-start only — a fresh login/register never called `registerForPushNotificationsAsync()` at all (`loading.tsx`, the actual post-auth boot screen, never did), so a brand-new user's push token was never set until an incidental force-quit-and-relaunch. Fixed by registering from `loading.tsx` too. (3) `lib/notifications.ts`'s foreground handler only set the now-deprecated `shouldShowAlert` field; the installed `expo-notifications` version needs `shouldShowBanner`/`shouldShowList` to actually display anything while the app is open. Fixed by adding both. See `AUDIT.md`'s Phase 73 entry for the full table.

---

## Phase 30 — Glix Rebrand + Categorized Language Filter + Shows Hub Default Tab

User supplied the real logo (`client-mobile/assets/Glix.png`) and asked for a full "WatchTracker" → "Glix" rebrand, an upgrade of the Phase 29 flat language filter into categorized sections, and a fix so the Shows Hub always opens on WATCH NEXT.

### Done
- ✅ **Rebrand, case-sensitive, repo-wide:** 5 docs (`context.md`/`PROJECT_STATUS.md`/`ROADMAP.md`/`AUDIT.md`/`DEPLOYMENT_READY.md`), `app.json` (`name`/`slug`, `eas.projectId` untouched), all 4 icon/splash/favicon assets resized from `Glix.png`, frontend text (`lib/errors.ts`, `lib/migration.ts`'s `exportWatchTrackerData`→`exportGlixData` rename + 2 call sites, `loading.tsx`, all 4 widget titles), backend text (password-reset email, `DEFAULT_FROM_EMAIL`, Unfold `SITE_TITLE`/`SITE_HEADER`, `WatchTrackerTokenObtainSerializer`→`GlixTokenObtainSerializer` rename + usage). `README.md` doesn't exist in the repo. Also updated for consistency (not explicitly asked): `WATCHTRACKER_AI_PLAYBOOK/AI_RULES.md` body text.
- 🟨 **Deliberately left unrenamed, flagged not silently skipped:** Zustand persist keys `watchtracker-store`/`watchtracker-theme` (renaming would silently reset every existing user's local preferences on next launch) and the `WATCHTRACKER_AI_PLAYBOOK` folder name itself (riskier structural rename, out of explicit scope).
- ✅ **Language filter categorized:** `components/LanguageFilterModal.tsx` rewritten to sectioned sections — "All languages" always first/standalone (default), "Major Indian Languages" (Malayalam/Tamil/Telugu/Kannada/Hindi) shown when present, "Global Languages" (everything else) shown when present. `LANGUAGE_NAMES` extended with `ml`/`ta`/`te`/`kn`. No caller-side changes needed (`profile/shows.tsx`/`profile/movies.tsx` unchanged) — filtering remains 100% client-side.
- ✅ **Shows Hub default tab fixed:** `app/(tabs)/index.tsx`'s initial filter changed `'ATTENTION'` → `'WATCH_NEXT'` per user screenshot, matching the Movies Hub's existing default.
- ✅ Verified: `tsc --noEmit` zero new errors (same 4 pre-existing baseline categories as Phase 29). `analytics.tsx` back button re-confirmed present. No new hardcoded colors introduced.

---

## Phase 28 — Forgot Password via email OTP

User asked what a forgot-password feature needed (OTP generation, mail sending), then chose Gmail SMTP + an App Password over a transactional provider (Resend/SendGrid) after those were confirmed to require domain verification the user doesn't have. Full rationale in `context.md`'s Phase 28 section.

### Done
- ✅ `core/password_reset.py` — OTP codes + one-time reset tokens both live in Django's cache framework (Redis-backed since Phase 25), no new model/migration
- ✅ `POST /auth/password-reset/request/`, `/verify/`, `/confirm/` — enumeration-safe (always 200 regardless of whether the email exists), 60s resend cooldown, 5-attempt lockout, single-use codes/tokens
- ✅ Gmail SMTP wired via new `EMAIL_*` settings (`config/settings/base.py`, real credentials in `.env`, placeholders in `.env.prod`)
- ✅ Styled HTML OTP email — branded `multipart/alternative` message (accent `#E4FA1A` + dark surfaces) via `send_mail`'s `html_message`, with a plain-text fallback, instead of a bare-text code
- ✅ 12 new backend tests (`test_password_reset.py`) — real Redis cache, `locmem` email backend per-test so nothing hits real Gmail. Full suite now 33/33 passing
- ✅ Live-verified past the test suite: hit the real endpoint against the user's actual Gmail address through the real SMTP relay, confirmed the App Password authenticates, zero errors in logs
- ✅ Frontend: new `app/forgot-password.tsx` (3-step single screen: email → code → new password), "Forgot password?" link added to `login.tsx`
- ✅ `tsc --noEmit` — same pre-existing baseline, zero new errors
- ✅ Also fixed, same session: `RNGoogleSignin` native-module-missing crash (stale dev-client APK predating the Phase 27 google-signin dependency) — needed a new EAS dev-client build, plus a missing `expo-dev-client` package dependency that was blocking `eas build --profile development` outright
- 🟨 That rebuild then surfaced **two** independent Gradle failures, both root-caused via local Gradle and fixed in one plugin `plugins/withExcludeLegacySupportLibs.js` (replaced the deleted version-force plugin). **(1)** `:app:mergeDebugResources` `Duplicate value for resource 'attr/actionBarSize'` — first mis-blamed on a google-signin material/appcompat version conflict (three version-force builds failed; the graph already resolves to a unified appcompat 1.7.0/material 1.12.0), actually a vestigial `com.android.support:appcompat-v7:23.0.1` dragged in by `react-native-shared-preferences@1.0.2`; fixed by injecting `exclude group: 'com.android.support'` (safe since the app is fully AndroidX). **(2)** `:app:checkDebugDuplicateClasses` `Duplicate class androidx.work.*Kt` (surfaced only after fix 1 unblocked the merge, via build `da8a089d`'s raw log) — `react-native-android-widget`'s stale `work-runtime-ktx:2.7.1` colliding with the classes WorkManager 2.8.0 merged into `work-runtime:2.8.1`; fixed by forcing both `androidx.work` artifacts to 2.8.1. Verified locally: support-group refs → 0, `mergeDebugResources` **and** `checkDebugDuplicateClasses` both BUILD SUCCESSFUL, plugin confirmed injecting the exclude + both forces on a fresh `expo prebuild --clean`. ✅ EAS build `4f7be02b` FINISHED green.
- 🟨 **(3) Third blocker — a RUNTIME crash after that APK installed** (not Gradle): app launched then died with `Failed resolution of AnyTypeCache` from `@expo/ui`'s native module. Three **SDK-57** packages (`@expo/ui@57`, `expo-widgets@57` which hard-depends `@expo/ui@~57`, `expo-haptics@57`) had been `npm install`ed into this **SDK-54** app; SDK-57 `@expo/ui` references `AnyTypeCache`, absent from SDK-54's `expo-modules-core@3.0.30`. Fix 3a: `expo-haptics` → SDK-54 `15.0.8` (`npx expo install`, it's used on Android). Fix 3b: `@expo/ui`+`expo-widgets` are the iOS-only widget pair with **no SDK-54 release** — excluded from **Android** native autolinking via `package.json` `expo.autolinking.android.exclude`, verified absent with `expo-modules-autolinking resolve -p android`; iOS untouched, pair parked until an SDK 55+ bump. ✅ Rebuild `356c46ca` FINISHED green — APK `https://expo.dev/artifacts/eas/lLJUarYd_BPkeTxPQrO_hHjxAJvaqUOhkhKPGKD6nAc.apk`.
- 🟨 Still pending (device-only): install the dev-client APK from build `356c46ca` (`https://expo.dev/artifacts/eas/lLJUarYd_BPkeTxPQrO_hHjxAJvaqUOhkhKPGKD6nAc.apk`), then test Google sign-in + the OTP flow + the styled email on a real device.

---

## Phase 27 — Sign in with Google/Apple

User asked whether `django-allauth` was the best approach for SSO. **Decision: no** — implemented as direct ID-token verification instead (allauth is an OAuth-client-with-sessions architecture, wrong shape for a JWT-only mobile backend). Full rationale in `context.md`'s Phase 27 section.

### Done
- ✅ `SocialAccount` model + migration `0007_socialaccount`, applied to both the real docker DB and native Postgres
- ✅ `core/social_auth.py` — PyJWT/`PyJWKClient` JWKS verification for Google + Apple ID tokens (`cryptography` added as PyJWT's RS256 backend, the only new dependency)
- ✅ Get-or-create/link logic: links by stable `sub` claim first, falls back to verified-email match only, unusable password on new social accounts
- ✅ `GoogleLoginView`/`AppleLoginView` at `/api/auth/google/`, `/api/auth/apple/` — same `{access, refresh, profile}` envelope plus new `created` field
- ✅ `SocialAccount` registered in admin (Unfold `ModelAdmin` + sidebar entry)
- ✅ 15 new backend tests (`test_social_auth.py`) — locally-crafted RSA-signed JWTs, zero real network calls, explicitly covers the unverified-email-must-not-link security case. Full suite 21/21 passing — first time the complete suite has run end-to-end (docker Postgres has the `CREATEDB` grant the native instance still lacks)
- ✅ Live-verified against the real running container: migration applied, `manage.py check` clean, both endpoints return correct `{detail, code}` envelopes for missing/malformed tokens, zero server errors in logs
- ✅ Frontend: `lib/socialAuth.ts`, `components/SocialSignInButtons.tsx` (official `GoogleSigninButton`/`AppleAuthenticationButton`, not a hand-built brand mark), wired into `login.tsx`/`register.tsx`, `app.json` plugins + `usesAppleSignIn`
- ✅ `tsc --noEmit` — exact 62-line baseline, zero new errors
- 🟨 **Not verifiable in this environment:** the real on-device OAuth handshake needs Google Cloud Console client IDs and an Apple Developer "Sign In with Apple" capability + fresh EAS Build — both require the user's own paid/authenticated accounts. See `AUDIT.md` for the full external-blocker checklist.

---

## Phase 26 — Django Admin Modernization (django-unfold)

User asked whether a Django superuser existed (surfaced it was created against the wrong — native, unreachable — Postgres instance in Phase 25; created a working one directly in the live container instead) then asked for the admin UI itself to be modernized specifically with `django-unfold`.

### Done
- ✅ `django-unfold==0.100.0` installed, added to `INSTALLED_APPS` before `django.contrib.admin`, pinned exact in `requirements.txt`
- ✅ `UNFOLD` config in `config/settings/base.py`: brand-derived OKLCH color ramp (converted from the app's own `#E4FA1A` accent, not the package default purple), grouped sidebar navigation (4 sections, Material icons, links to all 15 models)
- ✅ `core/admin.py` fully rewritten — every `ModelAdmin` now inherits `unfold.admin.ModelAdmin`; `auth.User`/`auth.Group` re-registered with Unfold's styled forms
- ✅ **Found and closed a real pre-existing gap:** 7 of 15 models had never been admin-registered (`Comment`, `CommentLike`, `CommentReport`, `NotificationPreference`, `MovieCache`, `MovieWatchState`, `MovieWatchlist`, `ImportJob`) — all now registered
- ✅ Verified live against the real running container: rebuilt Docker images (pip installs happen at build time, not via the bind-mounted volume), full scripted login, all 12 model changelist pages + dashboard → `200`, zero server errors
- 🟢 Found, not acted on: an orphaned second `docker compose` stack (`backend-*-1`, port 8000/5433) running alongside the real one — flagged in `AUDIT.md`, not torn down (out of scope for this pass)

---

## Phase 23 — Shows Hub Deep QA Audit

Same audit pattern as Phases 20–22, scoped to the Shows Hub (`app/(tabs)/index.tsx`), show detail (`app/show/[id].tsx`), season screen, episode screen, and connected components.

### Done
- ✅ **KNOWN BUG FIXED:** `buildRows()` silently dropped any watchlist entry with 0 cached episodes ("zombie"/invisible rows) — closes the item tracked in `AUDIT.md`'s Known Issues table. `ShowEpisodeRow.episode` is now `Episode | null`; List view renders a new `ZombieRow` fallback (tap-through re-triggers a real TMDB fetch), Grid view renders `ShowPosterCard` with a "NO DATA" badge instead of silently dropping the entry.
- ✅ **Real bug:** `todayIso` computed via `toISOString()` (UTC) while every other date check in the same files anchors on local midnight — for positive-UTC-offset timezones during early-morning hours, an already-aired episode could be wrongly marked unaired. Fixed with new `lib/dateFormat.ts::todayLocalIso()`, applied at all 9 repo-wide call sites found via grep (Shows Hub's scope: `buildRows()`, `pickNextEpisode()`/`buildUpcomingItems()`, `formatUpcomingHeaderLabel()`, season screen, episode screen ×2, `EpisodeRow.tsx`, `CalendarGrid.tsx`).
- ✅ **Real bug:** show-side `TMDBService.get_recommendations()` had the identical `backdrop_path`/`overview` gap Phase 22 fixed on the movie side (deferred here at the time) — fixed, plus 2 more zero-param tap-through sites found in the same pass (`UpcomingRow`, `CalendarGrid.tsx`'s episode row) that Phase 22's movie-side fix didn't cover.
- ✅ `FilterPill` (index.tsx) — removed the same hand-rolled press-scale animation pattern Phase 22 fixed on movies.tsx, switched to `PressableScale`
- ✅ Converted every remaining plain `Pressable` to `PressableScale` across all 4 screens + `EpisodeRow.tsx`/`CalendarGrid.tsx`
- ✅ All 3 Watch List/History/Upcoming empty states now render inside a `GlassSurface` card; show/season "progress" stat cards converted from raw tinted `View`s to `GlassSurface`
- ✅ `episode/[id].tsx`'s error state upgraded to the established `GlassSurface`/`WifiOff`/`PressableScale` pattern (last of the 3 detail screens missing it)
- ✅ `estimatedItemSize` corrected from `100` to `108`/`110` (measured against actual row footprints) — Phase 22's `movies.tsx` had already measured the identical row shape correctly
- ✅ Dead code purged: `ShowCard.tsx` (zero usages repo-wide, superseded by `ShowPosterCard.tsx`), 3 duplicate local `pad()` helpers deduped to `lib/dateFormat.ts`
- ✅ Confirmed clean: `ShowRow.tsx`/`ShowPosterCard.tsx` (bespoke checkmark animation intentionally bypasses `PressableScale`), Catch-Up modal + Undo Snackbar wiring on season/episode screens (matches Phase 17/19, no regressions)
- ✅ Verified: `tsc --noEmit` zero new errors (62-line baseline unchanged), Django check clean, 6/6 pytest, live-verified recommendations fix against real TMDB

---

## Phase 22 — Movies Hub Deep QA Audit

Same audit pattern as Phase 20 (Profile) / Phase 21 (Discover), scoped to the Movies Hub and its detail screen.

### Done
- ✅ **Real bug:** `TMDBService.get_movie_recommendations()` silently dropped `backdrop_path`/`overview` (TMDB always includes them) — "More Like This" cards on `movie/[id].tsx` couldn't pass a complete optimistic-routing param set to the next movie screen. Fixed backend + `RecItem` type + card params.
- ✅ **Dead code purged:** `movies.tsx`'s `collapsingIds` ref — declared with a stated purpose, never actually populated (`.add()` never called anywhere), only a permanent no-op `.delete()`. Removed entirely; the real anti-jump mechanism (deferred Zustand update) already worked without it.
- ✅ `FilterPill` (movies.tsx) — removed ~15 lines of hand-rolled press-scale animation duplicating `PressableScale`, switched to the shared component
- ✅ Converted every remaining plain `Pressable` to `PressableScale`: movies.tsx (header icon, error banner, browse button), movie/[id].tsx (sticky header back, backdrop back, backdrop action button, hero watch button, recommendation cards)
- ✅ movies.tsx empty state now renders inside a `GlassSurface` card
- ✅ Confirmed clean: `MovieRow.tsx`/`MoviePosterCard.tsx` (bespoke checkmark animation intentionally bypasses `PressableScale`, matches `ShowRow.tsx`'s identical established pattern), FlashList `estimatedItemSize` values match `MovieRow.ROW_HEIGHT` exactly
- ✅ Watch state & caching traced end-to-end (`MovieAddView`, `MovieWatchlistView`, `watchStore.ts`'s movie actions) — no bugs found, confirms Phase 14's badge-system audit findings still hold
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest, live-verified recommendations fix against real TMDB

### Deliberately deferred (found, not fixed)
- ✅ `get_recommendations()` (TV show side) had the identical `backdrop_path`/`overview` gap — fixed in Phase 23's Shows Hub audit

---

## Phase 21 — Discover Hub Deep QA Audit + "Network Error" Root Cause

User-reported: intermittent raw "Network Error" text across the app, especially tapping into movie/show detail. Full Discover Hub + TMDB pipeline audit requested.

### Done
- ✅ **Root cause found and fixed:** `lib/errors.ts::extractErrorMessage` fell through to axios's raw `error.message` (literally the string "Network Error" for a no-response failure) — now returns friendly, actionable messages for timeout (`ECONNABORTED`) and no-response cases
- ✅ Backend `TMDBService` retry strategy tightened (`total=4/backoff_factor=1` → `total=3/backoff_factor=0.5`, worst-case backoff 15s → 3.5s) — was compounding with multi-call endpoints to exceed the frontend timeout
- ✅ Frontend axios timeout raised 10s → 15s, tuned together with the backend change
- ✅ `discoverStore.ts`'s 3 fetch actions switched to the shared `extractErrorMessage` (were duplicating extraction inline, an AI_RULES §3.2 rule-11 violation)
- ✅ Live-verified: real `DiscoverFeedView` 3-call TMDB sequence timed at 1.34s, comfortably inside new timeout
- ✅ **2nd bug found:** inconsistent optimistic-routing params — `HeroCarousel`/`HorizontalMediaList`/`SearchResultCard` each passed a different partial subset of the 5 fields both detail screens read; now all 3 pass the full set
- ✅ **Dead code purged:** `HorizontalMediaList.tsx`'s `onAddPress`/`[+]` button — never passed by its only caller, permanently dead
- ✅ Phase 12 compliance: `GenreGrid.tsx` hardcoded `#1E1E1E` → `c.glassFill`; `DiscoverFilterSheet.tsx` emoji sort labels → lucide icons; every remaining plain `Pressable` across `discover.tsx` + 4 components → `PressableScale`; error states wrapped in `GlassSurface` with a `WifiOff` icon (discover.tsx feed/filtered errors, movie/show detail primary-load errors)
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest

### Deliberately deferred (found, not fixed — future dedicated pass)
- ⬜ `movie/[id].tsx`/`show/[id].tsx` still have plain `Pressable`s elsewhere (back/action buttons) beyond the error state fixed here — full-screen PressableScale conversion is a separate scope, same treatment as Phase 20's Profile Hub audit

---

## Phase 20 — Profile Hub Deep QA Audit

Full page-wise QA/refactor/polish of `app/(tabs)/profile.tsx` + every connected component, checked strictly against Phase 12's adaptive-theming rules.

### Done
- ✅ Fixed real desync bug — Social Bar "Movies" count vs "My Movies" row badge showed two different numbers on the same screen; unified into one `totalMovies` memo
- ✅ Replaced 3 hard-coded `#FFB800` occurrences with `c.negative` (was a 3rd hue outside the locked accent+error palette)
- ✅ Normalized the profile page's own modal-scrim opacity (0.85 → 0.6) to match the app-wide convention
- ✅ Converted 3 remaining plain `Pressable`s (header icons, "See all" link) to `PressableScale`; removed now-unused `Pressable` import
- ✅ `lib/typography.ts`'s new `monoValueStyle` (tabular-nums, no caption transforms) applied to all 6 numeric stat displays on the page — user-requested "JetBrains Mono for stat numbers," previously only the captions had mono styling
- ✅ Confirmed clean: null/empty-state handling, `GlassSurface` coverage, all navigation routes, `community.tsx` wiring — no dead code or "coming soon" placeholders found
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest

---

## Phase 19 — UX Audit Bundle

Full-app feature audit (Explore-agent survey, code-verified). 8 real gaps found; user picked the 3 smallest/most contained to ship now, deferred the rest.

### Done
- ✅ `components/Snackbar.tsx` (new, generic) — Undo toast wired into the Catch-Up cascade via `useCatchupCascade`'s new `(ids, watched)` `onFinalize` signature, all 3 call sites
- ✅ Search box on `profile/shows.tsx` / `profile/movies.tsx` — client-side title filter composed with existing pills
- ✅ Onboarding quick-add — 4th page, 12-title poster grid from `DiscoverFeedView`'s existing `popular_shows` section, multi-select, `addShowToWatchlist()` on Get Started
- ✅ Verified: `tsc --noEmit` zero new errors, Django check clean, 6/6 pytest

### Deferred (found during the same audit, explicitly not started)
- ⬜ Push notification delivery — `notify_new_episode`/`push_token` exist, no Celery task sends anything
- ⬜ Personal rating system — only emotion emoji + MVP vote exist, no star/numeric rating
- ⬜ Rewatch tracking — `WatchState` is a single presence row per episode, no repeat-watch logging
- ⬜ Social graph (follow/followers) — comments are show-scoped only, no user-to-user model
- ⬜ Calendar/.ics export for Upcoming episodes

---

## Phase 18 — Upcoming Tab Day-Wise Section Grouping

User-requested: group the UPCOMING tab's List/Grid views by release day, so episodes from different shows landing on the same date sit under one shared header.

### Done
- ✅ `lib/dateFormat.ts`'s `formatUpcomingHeaderLabel()` — TODAY/TOMORROW/weekday (2–6 days)/absolute date (7–30 days)/`LATER` (30+ days) bucketing
- ✅ `lib/upcoming.ts`'s `groupUpcomingItemsByDate()` — flattens the sorted upcoming list into header/item entries, same-date items from different shows naturally share one header
- ✅ `app/(tabs)/index.tsx` — new `UpcomingSectionHeader` component; List and Grid FlashLists both render the grouped entries; Grid headers span the full row via FlashList v2's `overrideItemLayout`
- ✅ Verified: `tsc --noEmit` zero new errors; bucketing logic sanity-checked against sample dates in a scratch script

### Not live-tested
- ⬜ On-device/Expo session verification — no device/emulator available in this pass

---

## Phase 17 — Catch-Up Check Server-Side + Mark/Unmark Season Toggle

User-reported: marking a later episode (e.g. #6 of 8) with earlier ones unwatched showed no Catch-Up modal at all. User asked for correctness regardless of order/season/episode, plus a Mark/Unmark toggle on "Mark Season Watched."

### Done
- ✅ `CatchupCheckView` (`POST /api/watch-state/catchup-check/`) — server-authoritative, eager-caches any missing earlier season via `TMDBService.get_season_episodes()` before answering; episode mode + season mode
- ✅ Removed client-side `watchStore.hasPreviousUnwatched`/`hasPreviousUnwatchedForSeason` (bounded by whatever the client happened to have cached — root cause of the bug)
- ✅ `lib/useCatchupCascade.ts`'s `checkEpisode`/`checkSeason` now async, call the new endpoint
- ✅ All 5 call sites updated (Shows Hub row + grid, season screen episode + season-mark, episode detail)
- ✅ Mark/Unmark Season Watched dynamic toggle (`app/show/[id]/season/[season].tsx`) — un-watch direction skips the Catch-Up check (same rule as everywhere else)
- ✅ Live-verified via rolled-back DB transactions: same-season jump (the exact reported bug), cross-season jump on a real show (Reacher) with 2 seasons never opened — correctly auto-cached and counted 18 previous unwatched, season-mode isolation, `ignore_catchup` short-circuit
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

---

## Phase 16 — Avatar Picker "Cast" Tab → Real Characters

User feedback: Phase 14's "Cast" tab showed generic trending celebrities, not characters. TMDB has no character-portrait asset or `/character/popular` endpoint, so this is the closest TMDB-backed approximation.

### Done
- ✅ `TMDBService.get_popular_characters(limit)` replaces `get_popular_people()` — top-billed cast from trending TV + popular movies, labeled by `character` name (via existing `get_show_credits()`/`get_movie_credits()`, which already returned `character`, just unused by the picker before)
- ✅ `AvatarOptionsView` response shape updated (`{character, show_title, profile_path}`), cache key renamed
- ✅ `AvatarPickerModal.tsx`'s `CastCharacter` type updated to match
- ✅ Live-verified against real TMDB: real character names returned (Daemon Targaryen, Alicent Hightower, Juliette Nichols), not actor names
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

---

## Phase 15 — New/Announced Seasons Surface in Upcoming

Requested: a watchlisted show (even unstarted) with a newly-announced season/episode should show up chronologically in the UPCOMING tab, sourced from TMDB, the same way a reference tracking app does.

### Done
- ✅ `CachedShow.next_episode_air_date`/`next_episode_season_number`/`next_episode_number`/`next_episode_name` (migration `0005`) — from TMDB's `next_episode_to_air`
- ✅ `TMDBService.get_show_details()` extracts it on every fetch/refresh (including the periodic Celery `refresh_show_cache` sweep, no separate wiring)
- ✅ `CachedShowSerializer` exposes the 4 fields through `GET /api/watchlist/`
- ✅ `lib/upcoming.ts`'s `buildUpcomingItems()` emits a synthetic upcoming item from it when the season isn't otherwise cached yet, deduped against real cached episodes — shared by the UPCOMING List view, `CalendarGrid.tsx`, and the widget data bridge
- ✅ Live-verified against real TMDB (Reacher's actual Season 4 Episode 1, 2026-08-12) — full pipeline round-tripped correctly, and the dev DB's real Reacher row was refreshed as part of verification
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

---

## Phase 14 — Profile Avatar Picker + Badge-System Fixes

Requested: Profile "EDIT" avatar functionality, plus an audit of the Profile hub's badges and other rows for anything wired-looking but not actually working.

### Done
- ✅ `components/AvatarPickerModal.tsx` — two-tab picker: "Cast" (real TMDB `/person/popular` headshots via new `GET /api/profile/avatar-options/`) / "Cartoon" (illustrated DiceBear avatars, client-side seed list, no new dependency)
- ✅ Backend: `TMDBService.get_popular_people()`, `AvatarOptionsView` (24h cached), route wired
- ✅ `store/watchStore.ts` — `updateProfilePicture(url)` (optimistic PATCH `/profile/`)
- ✅ `profile.tsx` — avatar image + "EDIT" pill now open the picker (previously routed to Settings, which has no avatar/edit UI at all)
- ✅ Fixed `BadgeUnlockModal` showing a raw un-capitalized slug + a hard-coded generic description for every badge — now reads real label/description from `lib/badges.ts`'s `BADGE_META`
- ✅ Fixed `movie_lover` badge — declared and displayed since early phases but never awarded by any code path (no signal, no safety-net check); added real-time signal, safety-net check, and progress computation, live-verified via a rolled-back DB transaction
- ✅ Verified: Django check clean, 6/6 pytest, `tsc --noEmit` zero new errors

### Not live-tested
- ⬜ On-device/Expo session verification — no device/emulator available in this pass; verified via `tsc`/Django check/pytest/rolled-back-transaction only

---

## Phase 13 — Global List/Grid Layout Toggle

Mirrors premium tracking-app UX (TV Time-style list/poster-grid switch) across every primary media list, backed by one shared persisted preference rather than a per-screen setting.

### Done
- ✅ `store/watchStore.ts` — persisted `preferredLayout: 'list' | 'grid'` + `toggleLayout()`
- ✅ `components/LayoutToggle.tsx` — reusable icon-only toggle (lucide `List`/`LayoutGrid`, `PressableScale`, fully theme-token driven)
- ✅ `components/ShowPosterCard.tsx` / `components/MoviePosterCard.tsx` — new large poster-first grid cards (2:3 posters, 16px radius, photo-caption badge overlays, `accentFill`/`onAccent` checkmark)
- ✅ Wired into all 4 targeted screens: `app/(tabs)/index.tsx` (WATCH LIST + UPCOMING List sections), `app/(tabs)/movies.tsx`, `app/profile/shows.tsx`, `app/profile/movies.tsx`
- ✅ FlashList `numColumns`/`extraData`/keyed-remount handling per screen to avoid layout thrashing when switching layouts — **correction, Phase 84 (2026-08-07):** the "keyed-remount" half of this turned out to be unnecessary and was removed. Verified directly against `@shopify/flash-list`'s `RecyclerViewManager.js` source that a `numColumns` change is handled by `updateLayoutParams()` on the existing layout-manager instance (only `horizontal` toggling is unsupported without a remount) — the `key={...-${layout}}` props at all 7 of these call sites were forcing a full FlashList unmount+remount (destroying every visible row/card, expo-image instance, and Reanimated shared value) on every list/grid toggle for no correctness reason; `extraData`, already present at every site, was already sufficient on its own. See `AUDIT.md`'s Phase 84 entry.
- ✅ Verified: `tsc --noEmit` (stack-size workaround) — zero new errors; only the pre-existing repo-wide FlashList `estimatedItemSize` typing gap, now also present at the new grid `FlashList` call sites (same tracked issue, not a new one)

---

## Phase 12 — Adaptive Theming & Polish

Design plan lives in a published artifact ("Glix · Phase 9 · Design System & Premium Polish"). Renegotiates two "locked" tokens (pitch-black bg, yellow-only foreground) — intentional brand expansion, `AI_RULES.md` §2 amended (§2a) with the sign-off + rationale.

### Done
- ✅ Theme foundation — `lib/theme.ts`, `store/themeStore.ts`, `app/_layout.tsx`, `(tabs)/_layout.tsx` + `LiquidTabBar.tsx` (Discover `Search`→`Compass` icon fix, filled active icons)
- ✅ Settings Appearance control (System/Light/Dark, `SegmentedControl`)
- ✅ Dead-weight audit fixes — Profile header Search button removed, "Create a New List" removed, social bar collapsed to real Shows/Movies
- ✅ New shared components — `GlassSurface`, `PressableScale`, `AmbientGlow`, `TrendChip`
- ✅ New shared libs — `lib/typography.ts` (mono precision labels), `lib/motion.ts` (entrance stagger)
- ✅ Fully migrated to theme tokens — `profile.tsx`, `settings.tsx`, `SegmentedControl.tsx`, `StatsCard.tsx`, `analytics.tsx` (+ hero `AmbientGlow`, quick-stats entrance stagger, hours-watched `TrendChip`)

- ✅ Full screen/component migration — all ~54 remaining screens/components off hard-coded dark-only constants, every color read from `useAppTheme().theme.colors` (2026-07-14, user-reported light-theme breakage)
- ✅ `achievements.tsx`/`year-review.tsx` entrance stagger + `AmbientGlow` (TrendChip intentionally omitted — no prior-period data to compare)
- ✅ `ProgressRing.tsx`/`SpoilerOverlay.tsx` made genuinely theme-aware (AUDIT.md/docs previously claimed done, actual files weren't)
- ✅ `ShowCard.tsx` forked SVG ring removed, now uses shared `ProgressRing.tsx`

### Not started
- ⬜ Real JetBrains Mono (currently a `monospace` generic substitute — see `AUDIT.md`)

- ✅ `lib/theme.ts` — token system, `AppThemeProvider`, `useAppTheme()`, split `accentFill`/`accentInk`, premium light theme
- ✅ `store/themeStore.ts` — persisted System/Light/Dark preference
- ✅ Root layout wired to tokens (StatusBar, nav theme, backgrounds)
- ✅ Tab bar migrated (Compass for Discover, active-fill icons)
- ✅ Migrate remaining ~54 screens/components off hard-coded color constants
- ✅ Settings Appearance control (System/Light/Dark)
- ✅ Polish: `GlassSurface`, `PressableScale`, mono labels, entrance stagger, `AmbientGlow`, `TrendChip`
- ✅ Dead-weight fixes: remove Profile Search btn + dead "Create a New List"; collapse fake Following/Followers

---

## Screens

- ✅ Login (`login.tsx`)
- ✅ Register (`register.tsx`)
- ✅ Onboarding (`onboarding.tsx`)
- ✅ Loading/prefetch gate (`loading.tsx`)
- ✅ Shows Hub (`(tabs)/index.tsx`) — **Phase 9: dual-tab** WATCH LIST (FlashList + pill filters) / UPCOMING (nested List↔Calendar toggle via `CalendarGrid.tsx`, inline — `CalendarHeaderModal.tsx` retired)
- ✅ Movies Hub (`(tabs)/movies.tsx`)
- ✅ Discover Hub (`(tabs)/discover.tsx`) — Hero carousel, sections, genre grid, universal search
- ✅ Profile Hub (`(tabs)/profile.tsx`) — Stats, badges, social bar, migration tools
- ✅ Profile > My Shows (`profile/shows.tsx`) — **Phase 75:** anime removed (moved to My Anime)
- ✅ Profile > My Movies (`profile/movies.tsx`) — **Phase 75:** anime movies removed (moved to My Anime)
- ✅ Profile > My Anime (`profile/anime.tsx`) — **NEW Phase 75** — Shows/Movies segmented anime hub
- ✅ Profile > Reviews (`profile/reviews.tsx`) — **NEW Phase 74** — consumes the pre-existing review list endpoints
- ✅ Public Profile (`user/[username].tsx`) + Connections (`user/[username]/connections.tsx`) — **NEW Phase 74**
- ✅ Lists (`lists/index.tsx`) + List Detail (`lists/[id].tsx`) — **NEW Phase 70**
- ✅ Search (`search.tsx`) — debounced, universal
- ✅ Settings (`settings.tsx`)
- ✅ Show Details (`show/[id].tsx`) — Optimistic UI, cast, seasons, providers
- ✅ Movie Details (`movie/[id].tsx`) — **Phase 8: Full implementation** (was placeholder)
- ✅ Season Details (`show/[id]/season/[season].tsx`) — **Phase 11:** "Mark Season Watched" now batches via `bulkToggleWatchState` (was N individual requests) and triggers the Catch-Up modal for unwatched earlier seasons
- ✅ Episode Details (`episode/[id].tsx`) — Emotion picker, MVP voting, credits
- ✅ Comments (`show/[id]/comments.tsx`) — Thread with spoiler support
- ✅ Community Feed (`community.tsx`)
- ✅ Achievements (`achievements.tsx`)
- ✅ Analytics Hub (`analytics.tsx`)
- ✅ Detailed Statistics (`statistics.tsx`)
- ✅ Year in Review (`year-review.tsx`)

---

## Backend APIs

### Auth
- ✅ POST `/api/auth/register/`
- ✅ POST `/api/auth/login/`
- ✅ POST `/api/auth/logout/`
- ✅ POST `/api/auth/refresh/`
- ✅ POST `/api/auth/google/` — **NEW Phase 27** — Sign in with Google, ID-token verification
- ✅ POST `/api/auth/apple/` — **NEW Phase 27** — Sign in with Apple, ID-token verification
- ✅ POST `/api/auth/password-reset/request/` — **NEW Phase 28** — email OTP request, enumeration-safe
- ✅ POST `/api/auth/password-reset/verify/` — **NEW Phase 28** — OTP verification, returns reset_token
- ✅ POST `/api/auth/password-reset/confirm/` — **NEW Phase 28** — sets new password, logs user back in

### Watchlist & Tracking
- ✅ GET `/api/watchlist/` — paginated, buckets; **NEW** `last_watched_at` per entry for recency-sorted pills
- ✅ POST `/api/watchlist/add/` — **NEW Phase 10** — adds show, eager-caches season 1
- ✅ GET `/api/continue-watching/`
- ✅ POST `/api/watch-state/toggle/`
- ✅ POST `/api/watch-state/bulk-toggle/`
- ✅ POST `/api/watch-state/catchup-check/` — **NEW Phase 17** — server-authoritative Catch-Up check
- ✅ POST `/api/watchlist/favorite/`
- ✅ POST `/api/watchlist/catchup-preference/` — **NEW Phase 11** — "Never for this show"
- ✅ POST `/api/watchlist/archive/`
- ✅ POST `/api/episode/interaction/`

### Profile
- ✅ GET/PATCH `/api/profile/`
- ✅ GET `/api/profile/avatar-options/` — **NEW Phase 14** — TMDB cast headshots for the avatar picker
- ✅ GET/PATCH `/api/notifications/preferences/`

### Movies
- ✅ GET `/api/movies/watchlist/`
- ✅ POST `/api/movies/watch-state/toggle/`
- ✅ POST `/api/movies/add/`
- ✅ GET `/api/movies/<id>/detail/` — **NEW Phase 8**
- ✅ GET `/api/movies/<id>/credits/` — **NEW Phase 8**
- ✅ GET `/api/movies/<id>/watch-providers/` — **NEW Phase 8**
- ✅ GET `/api/movies/<id>/recommendations/` — **NEW Phase 8**

### Search & Discovery
- ✅ GET `/api/discover/feed/?type=tv|movie`
- ✅ GET `/api/discover/filter/?type=&genre=&sort=&page=` — **NEW** — Filter & Sort sheet, real TMDB `/discover` + genre-filtered trending
- ✅ GET `/api/discover/genres/?type=` — **NEW** — real TMDB cover image per genre for GenreGrid tiles (24h cache)
- 🟨 GET `/api/search/shows/` — works, no pagination (legacy)
- ✅ GET `/api/search/universal/` — **Phase 8: Relevancy engine + fallback**
- ✅ GET `/api/shows/<id>/`
- ✅ GET `/api/shows/<id>/season/<n>/`
- ✅ GET `/api/shows/<id>/credits/`
- ✅ GET `/api/shows/<id>/watch-providers/`
- ✅ GET `/api/shows/<id>/recommendations/`
- ✅ GET `/api/episodes/<id>/`
- ✅ GET `/api/episodes/<id>/credits/`

### Community
- ✅ GET/POST `/api/comments/`
- ✅ GET `/api/comments/feed/` — **NEW Phase 75** — one paginated feed of recent comments across the viewer's tracked shows, replacing Discussions' old 8-parallel-request client-side fan-out
- ✅ GET/POST `/api/comments/<id>/replies/`
- ✅ GET/PATCH/DELETE `/api/comments/<id>/`
- ✅ POST `/api/comments/<id>/like/`
- ✅ POST `/api/comments/<id>/report/`
- ✅ GET `/api/moderation/reports/`
- ✅ POST `/api/moderation/reports/<id>/resolve/`

### Reviews & Ratings (Phase L / 52; half-star upgrade Phase 74)
- ✅ GET `/api/reviews/shows/` / GET `/api/reviews/movies/` — paginated, own reviews
- ✅ GET/POST/DELETE `/api/reviews/shows/<tmdb_id>/` / `/api/reviews/movies/<tmdb_id>/` — **Phase 75:** POST now 403s unless ≥1 episode (or the movie) is marked watched; DELETE stays ungated

### Social — follow graph, search, public profiles, activity feed (NEW Phase 74)
- ✅ GET `/api/users/search/`
- ✅ POST `/api/users/<username>/follow/` — **Phase 75:** `is_self` now on the edge serializer, fixing a confirmed 400 when your own row rendered a tappable "Follow" button
- ✅ GET `/api/users/<username>/followers/` / GET `/api/users/<username>/following/`
- ✅ GET `/api/users/<username>/` — public profile blob
- ✅ GET `/api/feed/activity/` — **Phase 75:** rewritten from a `WatchState`/`MovieWatchState` union to real `ShowReview`/`MovieReview` rows from followees; fixed a confirmed cache-key bug where every page returned page 1's payload for the full TTL

### Rewatch (NEW Phase 75)
- ✅ GET `/api/rewatch/shows/<tmdb_id>/` — active round + its watched episode ids
- ✅ POST `/api/rewatch/shows/<tmdb_id>/start/` — 400 unless every aired episode is already watched and no round is already active
- ✅ POST `/api/rewatch/episodes/<episode_tmdb_id>/toggle/` — presence toggle within the active round
- ✅ POST/DELETE `/api/rewatch/movies/<tmdb_id>/` — +1 / remove-most-recent movie rewatch counter

### Analytics (11 endpoints)
- ✅ GET `/api/analytics/dashboard/`
- ✅ GET `/api/analytics/statistics/`
- ✅ GET `/api/analytics/genres/`
- ✅ GET `/api/analytics/actors/`
- 🟨 GET `/api/analytics/providers/` — stub (no per-user data)
- ✅ GET `/api/analytics/completion/`
- ✅ GET `/api/analytics/heatmap/`
- ✅ GET `/api/analytics/streak/`
- ✅ GET `/api/analytics/year-review/`
- ✅ GET `/api/analytics/monthly-summary/`
- ✅ GET `/api/analytics/achievements/`

### Import/Export
- ✅ POST `/api/import/tvtime/` — enqueues an `ImportJob`, returns `202 {job_id, total, status}`. **Phase 72:** resume-match against a `FAILED` job now keyed on a stored `payload_fingerprint` (sha256, computed once at creation) instead of deep-comparing the full multi-MB `payload` on every retry request
- ✅ GET `/api/import/status/<job_id>/` — progress + final counts, polled by the client
- ✅ `core/tasks.py::run_tvtime_import` — Celery task; resolves tvdb/imdb → TMDB via `/find/`, preserves `watched_at`, bulk-creates `WatchState`. **Phase 72:** `TMDBService.find_by_external_id()` now cached 30 days (was live-hit on every item, every submission); `get_season_episodes()` writes a season via one `bulk_create(update_conflicts=True)` instead of a SELECT+UPSERT per episode
- ✅ `core/tasks.py::resume_stalled_imports` — **NEW Phase 72** — Celery beat task (every 5 min) that re-enqueues a `PENDING`/`RUNNING` `ImportJob` whose `updated_at` has gone quiet for 6+ minutes, self-healing a job orphaned by a mid-chunk container restart instead of leaving it stuck forever

> **Doc drift corrected (2026-07-16):** this section previously marked
> `POST /api/import/tvtime/` as ✅ complete. The endpoint existed but had
> never worked — it read `season_number`/`episode_number` while the real
> export nests both under `number`, so every episode resolved to 0 and
> zero watch state was ever written, while still reporting success. See
> `AUDIT.md` for the full entry.

---

## Database Models

- ✅ `UserProfile` (auto-created by signal) — **Phase 74:** added `is_private` (migration `0016`, "ghost mode"). **Phase 75:** added `total_rewatch_time_watched` (migration `0018`)
- ✅ `CachedShow` — **Phase 73:** added `airs_time`/`airs_timezone`/`airtime_checked_at` (migration `0014`) — TVmaze-sourced broadcast slot, since TMDB carries no time-of-day at all. **Phase 75:** added `tvmaze_id`/`next_episode_air_datetime` (migration `0017`)
- ✅ `CachedEpisode` — **Phase 73:** added `notified_at` (migration `0014`) — gates the "new episode" push alert so it fires exactly once per episode instead of a condition that could essentially never trigger (see `AUDIT.md`). **Phase 75:** added `air_datetime` (migration `0017`) — exact UTC instant from TVmaze's per-episode `airstamp`, the fix for missing release times on slot-less streaming shows
- ✅ `Watchlist` — **Phase 11:** added `ignore_catchup` field
- ✅ `WatchState`
- ✅ `EpisodeInteraction`
- ✅ `Comment` / `CommentLike` / `CommentReport`
- ✅ `ShowReview` / `MovieReview` — **NEW Phase 52** — private-by-default 5-star + note. **Phase 74:** rating changed `int` → `DecimalField(max_digits=2, decimal_places=1)` + `CheckConstraint` for half-star ratings (migration `0015`)
- ✅ `WatchStreak`
- ✅ `NotificationPreference`
- ✅ `MovieCache`
- ✅ `MovieWatchState`
- ✅ `MovieWatchlist`
- ✅ `ImportJob` — **Phase 24** — TV Time GDPR import job tracking. **Phase 72:** added `payload_fingerprint` (sha256, migration `0013`)
- ✅ `SocialAccount` — **NEW Phase 27** — links a User to a verified Google/Apple identity
- ✅ `CustomList` / `CustomListItem` — **NEW Phase 70** — user-created lists (e.g. "Movies2026"), distinct from Watchlist/MovieWatchlist's built-in trackers
- ✅ `Follow` — **NEW Phase 74** (migration `0016`) — presence-based follow graph (mirrors `CommentLike`/`WatchState`), `UniqueConstraint(follower, following)` + a self-follow `CheckConstraint`
- ✅ `ShowRewatch` / `RewatchEpisodeState` / `MovieRewatch` — **NEW Phase 75** (migration `0018`) — a parallel presence-based rewatch system, deliberately not a change to `WatchState`'s own `UNIQUE(user, episode)` (load-bearing across badges/analytics/the "already watched" check). `ShowRewatch` is a "round" (`UNIQUE(user, show, round_number)`); `RewatchEpisodeState` is the per-episode tick within a round; `MovieRewatch` is append-only (no unique constraint — a rewatch can happen more than once a day)

---

## TMDBService Methods

- ✅ `get_show_details()` — append_to_response, DB cached
- ✅ `get_movie_details()` — append_to_response, DB cached
- ✅ `get_movie_credits()` — **NEW Phase 8** — from cached block
- ✅ `get_movie_watch_providers()` — **NEW Phase 8** — from cached block
- ✅ `get_movie_recommendations()` — **NEW Phase 8**
- ✅ `get_show_credits()` — aggregate, from Django cache
- ✅ `get_watch_providers()` — from Django cache
- ✅ `search_shows()` — `use_cache=True`
- ✅ `search_multi()` — `use_cache=True` + **Phase 8: includes `popularity` field**
- ✅ `get_season_episodes()` — DB cached
- ✅ `get_trending()` / `get_trending_shows()`
- ✅ `get_popular_shows()` / `get_popular_movies()`
- ✅ `get_anticipated_movies()` / `get_top_rated_movies()`
- ✅ `get_airing_today_shows()`
- ✅ `discover_tv()` / `discover_movies()` — **NEW** — real TMDB `/discover` with genre + sort
- ✅ `get_recommendations()`
- ✅ `get_episode_credits()` / `get_episode_full_credits()`
- ✅ `find_by_external_id()`
- ✅ `get_external_ids()` — **NEW Phase 73** — `/tv/{id}/external_ids`, cached 30 days; feeds `core/airtime.py`'s TVmaze lookup (TMDB itself has no time-of-day data at all)

---

## Frontend Components

- ✅ HeroCarousel — parallax backdrop + auto-scroll
- ✅ HorizontalMediaList — FlashList horizontal rows
- ✅ GenreGrid — masonry genre cards
- ✅ DiscoverFilterSheet — Reanimated bottom sheet
- ✅ ShowCard / ShowRow / MovieRow
- ✅ LayoutToggle / ShowPosterCard / MoviePosterCard — **NEW Phase 13** — global List/Grid layout switch
- ✅ Snackbar — **NEW Phase 19** — generic Undo toast, first used by the Catch-Up cascade
- ✅ CastCard / ProviderBadge / SeasonCard
- ✅ EpisodeRow / ContinueWatchingCard
- ✅ EmotionPicker / MVPVotingSheet
- ✅ CommentCard / ReplyCard / CommentComposer / CommentActions
- ✅ LikeButton / ReactionSummary / SpoilerOverlay
- ✅ BadgeUnlockModal (global, mounted in `_layout.tsx`)
- ✅ ProgressRing / SegmentedControl / LiquidTabBar
- ✅ CascadeModal / CalendarGrid
- ✅ StatsCard / WatchHeatmap / GenreChart / ActorChart
- ✅ CompletionRateCard / WatchStreakCard / AchievementCard
- ✅ MilestoneCard / YearReviewCard / MonthlySummaryCard
- ✅ StarRatingDisplay — **NEW Phase 74** — read-only half-star display
- ✅ UserRow / FollowButton / ActivityRow — **NEW Phase 74** — social layer
- ✅ HubHeadingSwitch — **NEW Phase 75** — large Shows/Anime word-toggle on the Shows Hub header
- ✅ FilterPill — **NEW Phase 75** — extracted from byte-duplicated copies in `(tabs)/index.tsx`/`(tabs)/movies.tsx`
- ✅ ErrorBoundary — **NEW Phase 76** — the app's first render-crash safety net; wraps the root `<Stack>` in `_layout.tsx`, themed "Something went wrong / Try again" fallback

---

## Infrastructure

- ✅ Docker Compose (backend + postgres)
- ✅ Celery app instance (`config/celery.py`)
- ✅ Django settings split (dev/prod)
- 🟨 GitHub Actions CI (backend pytest + frontend jest) — not yet wired as an actual CI pipeline. pytest itself confirmed running end-to-end 2026-07-16 (21/21 passing) against the docker Postgres instance, which has `CREATEDB` granted; the *native* Postgres role host-run tests default to still lacks it and remains blocked on the user's action (see `AUDIT.md` Phase 25/27)
- ✅ CORS configured
- ✅ Redis cache backend (`CACHES`, native Django 6 Redis backend) — added 2026-07-16; previously unset, silently defaulting to per-process `LocMemCache`, which had also broken `TMDBService`'s response caching
- ✅ Global DRF rate limiting (`AnonRateThrottle`/`UserRateThrottle`) — added 2026-07-16, previously nonexistent anywhere in the project
- ✅ `requirements.txt` + `.env.example` + `.env.prod` — `.env.prod`'s variable names corrected 2026-07-16 (previously didn't match what `settings/base.py`/`prod.py` actually read; no secrets were exposed, but a real deploy following it would have silently misconfigured)
- ✅ `eas.json` for EAS mobile builds
- ✅ `app.json`'s `ios.bundleIdentifier`/`android.package` (`com.watchtracker.app`) — set 2026-07-16, previously missing (blocked EAS/native builds, tracked in `AUDIT.md` since Phase 6)
- ✅ Django admin themed (`django-unfold`) — added 2026-07-16, brand-derived OKLCH color ramp, all 15 models registered, grouped sidebar nav, live-verified against the real running container (see Phase 26)
- 🟢 Two Docker Compose stacks currently running simultaneously (`watchtracker_*`, the real one, and an orphaned `backend-*-1`) — found 2026-07-16, not torn down, see `AUDIT.md` Phase 26
- ✅ `pytest.ini` for backend testing
- 🟨 Sign in with Google/Apple (`core/social_auth.py`, `django-allauth` deliberately not used) — added 2026-07-16, backend fully verified, blocked on external Google Cloud/Apple Developer credentials for real device testing (see Phase 27)
- ✅ Forgot password via email OTP (`core/password_reset.py`, Django cache/Redis, Gmail SMTP) — added 2026-07-18, backend fully verified (33/33 pytest, live Gmail send confirmed), no new model/migration needed (see Phase 28)
- 🟨 EAS Android dev-client build (`plugins/withExcludeLegacySupportLibs.js`) — added 2026-07-19; fixes **two** independent Gradle duplicates (replaced the ineffective `withAndroidMaterialResolutionFix.js` version-force plugin). (1) `:app:mergeDebugResources` `attr/actionBarSize` duplicate — excludes the vestigial `com.android.support` group `react-native-shared-preferences` drags in. (2) `:app:checkDebugDuplicateClasses` `androidx.work.*Kt` duplicate — forces both `androidx.work` artifacts to 2.8.1 so `react-native-android-widget`'s stale `work-runtime-ktx:2.7.1` can't collide with the classes WorkManager 2.8.0 merged into `work-runtime`. Both verified locally (both tasks BUILD SUCCESSFUL); ✅ EAS build `4f7be02b` FINISHED green. (3) Installing that APK exposed a **runtime** crash — `Failed resolution of AnyTypeCache` from the SDK-57 `@expo/ui` native module; three SDK-57 packages had been `npm install`ed into this SDK-54 app. Fixed by pinning `expo-haptics` back to `15.0.8` and excluding the iOS-only `@expo/ui`+`expo-widgets` pair (no SDK-54 release) from **Android** autolinking via `package.json` `expo.autolinking.android.exclude`. ✅ Rebuild `356c46ca` FINISHED green; on-device confirmation pending (see Phase 28)
- ✅ Free-tier resource hardening — **NEW Phase 72** — `GZipMiddleware` (every response is JSON), `DATA_UPLOAD_MAX_MEMORY_SIZE` raised 2.5MB→25MB (a large TV Time export's body exceeded Django's default), `CELERY_TASK_ACKS_LATE`/`CELERY_WORKER_PREFETCH_MULTIPLIER=1`/`CELERY_WORKER_MAX_TASKS_PER_CHILD=40` — render-start.sh runs gunicorn + celery worker + beat in one free-tier container, and an unbounded prefetch or a lost-on-restart unacked task were both real contributors to the reported "Instance failed"/502 events during a big import

---

## Completion Percentages

| Area | % |
|------|---|
| Backend Core | 100% |
| Movie Features | 100% |
| Search & Discovery | 100% (Phase K, 2026-07-23: Critically Acclaimed sort, language + anime filters, real infinite-scroll pagination on both the filtered grid and universal search — previously single-page only despite the backend already supporting more) |
| Frontend UX / Optimistic UI | 100% |
| Community & Social | 100% |
| Reviews & Ratings | 100% (Phase L, 2026-07-23: private-by-default 5-star + note per show/movie, new `ShowReview`/`MovieReview` models) |
| Analytics & Insights | 100% |
| Widgets | 95% (Phase 69: fixed the actual Android render bug — the headless handler was calling the wrong native API — plus a persisted-store fallback data source, multi-item day grouping, flat redesign, and a widened resize envelope; Phase 72/73: Upcoming widgets' subtitle round-tripped from countdown → date-only label → countdown restored + a new real local release time sourced from TVmaze (TMDB itself carries no time-of-day), with nothing precomputed at sync time anymore so a widget redraw while the app is closed still resolves correctly. Both platforms still need an EAS build for on-device verification — the one remaining gap) |
| Infrastructure | 100% (Phase 72: gzip + free-tier Celery/gunicorn hardening; Phase 75: gossip/mingle/heartbeat disabled, throttling moved off Redis to local memory, wider Celery polling interval — **inert until the next Render redeploy**, not yet triggered) |
| Push Notifications | 100% (Phase 31: end-to-end send path wired; Phase 73: 3 real bugs found and fixed — a new-episode alert condition that could essentially never fire, a fresh-login token-registration gap, and a foreground-display regression from an `expo-notifications` API change — see AUDIT.md) |
| Recommendations | 100% (Phase 71: real cross-library "For You" feed; Phase 73: split into fully independent tv/movie feeds — was one shared pool, so the Series/Movies tabs showed the identical list) |
| Rewatch | 100% (Phase 75: show-level rounds with per-episode ticks + a movie "watch again" counter, parallel presence-based tables, `WatchState`/badges/streaks/history untouched by design) |
| Testing | 95% (backend `pytest` suite at 192 as of Phase 75 (up from 148; +44), `tsc --noEmit` fully clean, frontend `jest` 12/12 (up from 7) — remaining gap is frontend test-suite breadth, not correctness) |
| Documentation | 100% |
| **Overall** | **99%** (the one real remaining gap across every recent phase is on-device widget/UI/rewatch confirmation — no physical device or emulator has been available this engagement; everything device-independent, including a fully clean `tsc --noEmit` baseline, is genuinely complete) |

---

## Remaining / Future Work

| Task | Priority |
|------|----------|
| EAS Build for iOS widget testing (now also needed for the Phase 69 widget-config changes — Android size envelope, headless render fix — the Trailer/Share buttons, Phase 75's countdown-removed widget layout, and every new rewatch/anime-split UI surface) | High |
| `app/_layout.tsx`'s returning-user boot path (token already in SecureStore) never runs the cold-start-aware `waitForBackend()` wait/message loop that `app/loading.tsx` already has for login/register — found Phase 76 while investigating a post-redeploy "everything blank" report; deliberately not fixed this phase (would add a wait to every cold app open, not just right after a redeploy) in favor of the narrower `useColdStartHint()` messaging on Discover/Community | Medium |
| Verify `backend/.env.prod`'s malformed `CELERY_BROKER_URL`/`CELERY_RESULT_BACKEND`/`REDIS_CACHE_URL` (each literally contains `REDIS_URL="..."` as a wrapper, and all three are identical despite a comment saying they must differ) against Render's actual live dashboard config — found Phase 74, deliberately not touched since this file may be a stale template rather than the live config (see AUDIT.md Phase 74) | High |
| Trigger the Render redeploy for Phase 75's Celery/Redis infra savings to take effect, then confirm the Upstash daily command count actually drops over the following 24h — nothing about this is checkable locally | High |
| Live Django-shell verification of `fetch_episode_airstamps()` against a real network show and a real slot-less streaming show (the Phase 75 plan's own suggested extra check) — not performed this session; covered instead by `test_airtime.py`'s TVmaze-response-branch tests | Medium |
| Discover Hub's `isLoadingFeed`/`isSearching`/`isLoadingFiltered` are single booleans, not per-segment — switching tabs mid-load can show the wrong spinner state momentarily (flagged Phase 74, not fixed — data itself is never wrong, just a transient loading-indicator flash) | Low |
| `analytics.tsx` (6 endpoints) / `profile.tsx` (3 endpoints, 2 heavy) refetch unconditionally on every focus rather than gating on staleness — flagged Phase 74 as a real perf item; **Phase 75 added a `analyticsDirtyAt` staleness guard to both**, and **Phase 76 fixed that guard's fatal self-triggering loop on `profile.tsx`** (see AUDIT.md Phase 76) | Resolved (Phase 75, corrected Phase 76) |
| No test harness exists for hook/screen behavior — jest has no `@testing-library/react-native` and no navigation harness, so `useFocusEffect` interactions like Phase 76's refetch loop cannot be regression-tested and are covered only by code inspection. Adding one would have caught this class of bug | Medium |
| The Movies Hub tab still mixes anime movies in with everything else — only the Shows Hub and My Movies were asked to split into a dedicated Anime surface (Phase 75's own explicitly stated scope boundary) | Low |
| Analytics: per-user streaming provider tracking | Low |
| Analytics: director charts (requires crew data per WatchState) | Low |
