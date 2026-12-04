# End Credits — Glix's year-end story recap (2026-12-02)

## Intent
A Spotify Wrapped / Apple Replay style year recap for TV and movies: a short seasonal event that feels special, built from the user's real watch history and real TMDB artwork, ending on a shareable card. Picked by the user from `docs/prototypes/2026-12-02-year-wrapped.html` (option A · Stories), named **End Credits**.

## Decided with the user
- Format: full-screen story cards (option A). Tap right / left, hold to pause, auto-advance. Last card = share card + "Full breakdown" (today's Year in Review page stays as the detail view).
- Name: End Credits. Banner "Your {year} End Credits are rolling"; finale "That's a wrap on {year}".
- Window: 1 Dec – 15 Jan. December shows the current year (live, keeps counting); 1–15 Jan shows the previous year. Outside the window: no banner; still reachable any time from Year in Review.
- Entry points: Shows tab (landing tab) banner card in the window, dismissible per year; Profile "Year in Review" row becomes an End Credits card in the window; Year in Review page gets a "Play your End Credits" button for any year.

## Cards (skipped when they have no data)
1. Intro — drifting poster wall, year, "End Credits".
2. Time — hours count-up, days+hours, series/movie split.
3. #1 show — tease line, then poster reveal with halo; episodes, hours, first→last date, share of series time.
4. Top shows — ranked list (≥2 shows).
5. Movies — poster fan, top rated, most rewatched.
6. Big screen — theater visits (listsStore.theaterByYear).
7. Taste — favourite genre + top genre bars.
8. Rhythm — month bars, biggest month, longest streak, favourite weekday, biggest day, prime time.
9. Watcher type — derived archetype + 3 facts.
10. Finale — share card (captured with react-native-view-shot) + Share / Full breakdown.

## Builder calls (mine)
- Backend: `year_review.py` adds `backdrop_path` per title and `hour_counts` (24 local-hour buckets) from the same `values()` pass; no new queries.
- Client pure logic in `lib/endCredits.ts` (window, prime time, watcher type, which cards show) with Jest tests written first.
- Motion: Reanimated entering animations (rise / spring pop / staggered bars), progress bar on the UI thread, drifting poster wall, CountUp. Reduce Motion: no entrances or drift, instant numbers. Screen reader on: no auto-advance.
- Light haptic on card change (expo-haptics, already installed). No new packages.

## Non-goals
Friends comparison, push notifications, video export, mid-year recap.
