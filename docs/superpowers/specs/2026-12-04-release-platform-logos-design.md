# Platform logos on the new-release rails — design

Date: 2026-12-04 · Status: **approved by user 2026-12-04 (direction A, live fetch)** · Prototype: `docs/prototypes/2026-12-04-release-platform-logos.html` (+ `.png`)

## Intent
On Discover's "New on Streaming" (shows) and "New Digital Releases" (movies) rails, show at a glance *where* each new title is streaming (Netflix, Prime Video, Apple TV+, Disney+, …).

## Today
- `HorizontalMediaList` card: 130 × 195 poster, rating badge bottom-left, title (2 lines), optional `reason` line.
- `/discover/releases/` (`DiscoverReleasesView` → `release_sources.recent_release_items`) returns items from TMDB discover, cached TVmaze shows, and Watchmode. **No item has provider or logo data**; TMDB discover results don't include it.
- Per-title provider payloads already exist: `TMDBService.get_watch_providers` / `get_movie_watch_providers` (cache keys `tmdb_show_providers_{id}` / `tmdb_movie_providers_{id}`) → `_regional_providers` gives `{provider_id, provider_name, logo_path, access_types}`.
- `ProviderBadge` (logo + name pill) exists for the detail screens.

## Goals / non-goals
- Goal: the platform is visible on each release card in both themes; the card size doesn't change.
- Non-goal: dates such as "added 3 days ago". TMDB doesn't give the date a title joined a platform, so that would be wrong.
- Anti-goal: slowing down the rail or breaking older app builds.

## Approaches (prototype shows all three, dark + light, plus edge cases)
| | What | Trade-off |
|---|---|---|
| **A · Corner logo tile** (recommended) | 26 pt TMDB logo tile in the poster's top-right corner; at most 2 overlapping, then a `+N` scrim pill; no logo → name pill; no data → nothing | Glanceable, no layout change, looks the same in both themes (sits on the photo like the rating badge). The name is only shown as a logo. |
| B · Logo + name line under the title | 16 pt logos (up to 3) + first name + `+N` | Most readable; the card grows by about 18 px and gets busy with 2-line titles; needs a hairline ring on light so white tiles (Prime, Hotstar) don't disappear |
| C · Platform chips above the rail | Chips counted from the rail's items; tapping one filters on the device | Cards show nothing; repeats the existing Discover platform filter; best as an add-on to A |

**Picked:** A · corner logo tile (user, 2026-12-04). B and C are not built.

## Data plan (any direction)
1. Backend: in `recent_release_items`, add an optional `providers` list to each item, with every matching entry as `{provider_id, provider_name, logo_path}` (uncapped so the `+N` count and screen-reader label are true; plan-time call 2026-12-04). Order them flatrate → free/ads → rent/buy, and restrict to the selected providers when a filter is active. Fill them from the per-title provider cache. On a cache miss, fetch through the existing `get_*_watch_providers` methods (they write that cache). If a fetch fails, the item gets an empty list and the rail still works. Bump the rail cache key `release_rail:v2` → `v3`.
2. Cost: a cold rail costs up to 40 extra TMDB calls, once per 30-min rail cache, after which the per-title cache serves them. **Decided (user, 2026-12-04): fetch live.** Misses are fetched on the request path with a small bounded thread pool; a failed fetch gives that item `[]`.
3. Client: add optional `providers?` to the feed item type. `HorizontalMediaList` draws the corner tile only when an item has `providers` (only release items do, so other rails don't change; no flag needed, plan-time call 2026-12-04). Old builds ignore the new field.
   Tile spec (A): 26 × 26, radius 7, `top: 6, right: 6`, ring `rgba(0,0,0,.35)` + soft shadow; second tile overlaps 9 pt to the left at 0.88 scale; `+N` and no-logo name pill reuse the rating-badge scrim (`rgba(0,0,0,.75)`, white 10 pt / 800, name max 84 pt with ellipsis); fixed colors in both themes; logo via expo-image `https://image.tmdb.org/t/p/w92{logo_path}`. Not a separate tap target; the card's accessibility label gains ", on Netflix" / ", on Crunchyroll and 2 more".
4. Attribution: TMDB's terms require crediting JustWatch for provider data. Add "Streaming data: JustWatch" to the existing `Data: …` source line.

## Checks (when built)
- pytest: items carry `providers`; a provider fetch failure → `[]` with the rail still returned; provider filter respected; old v2 cache not read.
- jest: tile renders for 1 / 2 / 3+ / no-logo / none; other rails render unchanged; accessibility label includes "on Netflix" / "and N more".
- Typecheck; visual check in dark + light on device.
