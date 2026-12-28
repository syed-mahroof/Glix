# Discover: filter by length

**Date:** 2026-12-29. **Asked for:** an hour and minute filter for movies and shows in the Discover filter sheet. **Picked by the user:** quick choices.

## Approaches
- **Quick choices (picked):** one tap, same buttons as Sort and Genre. No exact length.
- **Exact from and to:** minus and plus buttons in 15-minute steps. More taps.
- **Quick choices plus Custom:** covers both, makes the sheet longer.

## Design
- New group in `DiscoverFilterSheet`, between Sort by and Genre.
  - Movies, "Length": Any length, Under 1h 30m, 1h 30m – 2h, 2h – 2h 30m, Over 2h 30m.
  - Shows, "Episode length": Any length, Under 30m, 30 – 45m, 45m – 1h, Over 1h. TMDB filters shows by the length of one episode, not of the whole series.
- One choice at a time. It combines with every other filter, shows as a chip under "Applied filters", and goes away with Reset and Clear all. Switching between shows and movies clears it, because the choices differ.
- API: `GET /api/discover/filter/` takes optional `runtime_min` and `runtime_max` in minutes and passes them to TMDB as `with_runtime.gte` and `with_runtime.lte`. Without them nothing changes, so older app builds keep working.
- TMDB counts an unknown length as 0, so the lowest choice starts at 1 minute.
- TMDB's trending list cannot filter by length. With a length picked, Trending becomes Popular, as it already does for platforms and New releases.
