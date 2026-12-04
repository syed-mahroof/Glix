# Release platform logos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each card on Discover's release rail shows the platform logo(s) it streams on, as a corner tile on the poster (direction A).

**Architecture:** `recent_release_items` enriches every capped rail item with a `providers` list from the existing per-title provider methods (cache first, live TMDB fetch on miss, run in a thread pool). `HorizontalMediaList` draws a corner tile whenever an item has `providers`; only the release rail's items do.

**Tech Stack:** Django/DRF (`backend/core/release_sources.py`), Expo RN (`client-mobile/components/HorizontalMediaList.tsx`), expo-image, pytest, jest + RNTL.

**Spec:** `docs/superpowers/specs/2026-12-04-release-platform-logos-design.md` · Prototype: `docs/prototypes/2026-12-04-release-platform-logos.html`

## Global Constraints
- No new packages. StyleSheet + `useAppTheme`; tile colours are fixed (it sits on the photo, like the rating badge).
- `providers` is optional in the API: old builds ignore it, and the new client treats a missing value as `[]`.
- A provider fetch failure never fails the rail: that item gets `providers: []`.
- Rail cache key `release_rail:v2` → `release_rail:v3` (`:backup` follows).
- Logo URL `https://image.tmdb.org/t/p/w92{logo_path}`.
- Attribution line: `Streaming data: JustWatch` → https://www.justwatch.com.
- Don't commit (shared tree, user hasn't asked). Update the 4 docs at the end.

## Review Focus
- A provider method returns a non-list or raises a non-TMDB error (e.g. a `Mock` in older tests) → item `[]`, rail still returned. *(Task 1 test `test_provider_failure_gives_empty_list`)*
- Active platform filter (provider_ids) → only the selected platforms show on the card, not every platform the title is on. *(Task 1 test `test_providers_respect_filter_and_access`)*
- Monetization `flatrate` only → rent/buy-only platforms are excluded. *(same test)*
- A provider with `logo_path: null` → name pill, never an empty tile. *(Task 2 test)*
- Rails other than releases (For You, trending, analytics) → render exactly as before. *(Task 2 test `no tile without providers`)*

---

### Task 1: Backend — `providers` on release items

**Files:**
- Modify: `backend/core/release_sources.py` (`recent_release_items`, new helper)
- Test: `backend/core/tests/test_release_sources.py`

**Interfaces:**
- Produces: every item in `recent_release_items(...)["items"]` has `providers: list[{"provider_id": int, "provider_name": str, "logo_path": str | None}]`, in `_regional_providers` order (flatrate → free → ads → rent → buy, first-seen access wins; no extra sort needed).

- [ ] **Step 1: Write failing tests** (reuse the file's `isolated_cache` fixture and `item()` helper)

```python
def test_items_carry_regional_providers(settings):
    settings.WATCHMODE_API_KEY = ""
    tmdb = Mock()
    tmdb.discover_movies.return_value = {"results": [item(1)]}
    tmdb.get_movie_watch_providers.return_value = [
        {"provider_id": 8, "provider_name": "Netflix", "logo_path": "/n.jpg", "access_types": ["flatrate"]}]
    data = recent_release_items(tmdb, "movie", "US", (), "flatrate|free|ads|rent|buy")
    assert data["items"][0]["providers"] == [{"provider_id": 8, "provider_name": "Netflix", "logo_path": "/n.jpg"}]
    tmdb.get_movie_watch_providers.assert_called_once_with(1, "US")

def test_providers_respect_filter_and_access(settings):
    # discover_tv path; get_watch_providers returns 8 flatrate, 9 flatrate, 10 rent
    # provider_ids=(9,), monetization="flatrate"  -> providers == [9 only]
    # provider_ids=(),   monetization="flatrate"  -> [8, 9]  (10 rent excluded)

def test_provider_failure_gives_empty_list(settings):
    # get_movie_watch_providers.side_effect = TMDBServiceError("x") -> providers == [], rail returned
    # then side_effect = RuntimeError("x")                          -> providers == []

def test_rail_cache_key_is_v3(settings, isolated_cache):
    # after one call, some key starts with "release_rail:v3:"; none with "release_rail:v2:"
```

- [ ] **Step 2: Run, expect FAIL**
`venv/Scripts/python.exe -m pytest core/tests/test_release_sources.py -q` → the 4 new tests fail (`KeyError: 'providers'` / v2 key).

- [ ] **Step 3: Implement** in `release_sources.py`:
  - `def _item_providers(tmdb, item: dict, region: str, provider_ids: tuple, access: set) -> list[dict]`: call `tmdb.get_movie_watch_providers` or `tmdb.get_watch_providers` by `item["media_type"]` with `(item["tmdb_id"], region)`. Keep entries where `access ∩ access_types` is non-empty and (`not provider_ids` or `provider_id in provider_ids`). Return only `provider_id/provider_name/logo_path`. On any `Exception`, log at debug level and return `[]` (cosmetic field; must never fail the rail).
  - In `recent_release_items`, after `list(unique.values())[:RAIL_CAP]`: `with ThreadPoolExecutor(max_workers=8) as pool:` map `_item_providers` over the capped items and set `item["providers"]` on a copy of each (`{**item, "providers": ...}`). Do this before building `result`, so the cache and backup store enriched items.
  - Key: `release_rail:v3:...`.

- [ ] **Step 4: Run, expect PASS**
Same command → all tests in the file pass (the old tests still pass: their `Mock` providers either iterate to an error → `[]`).

### Task 2: Client — corner tile + attribution

**Files:**
- Modify: `client-mobile/store/discoverStore.ts` (`DiscoverMediaItem`)
- Modify: `client-mobile/components/HorizontalMediaList.tsx` (`MediaItem`, card render, styles)
- Modify: `client-mobile/app/(tabs)/discover.tsx:695-702` (source row)
- Create: `client-mobile/__tests__/releaseProviderTile.test.tsx`

**Interfaces:**
- Consumes: `WatchProvider` (`{ provider_id; provider_name; logo_path }`) from `store/discoverStore.ts`; this is exactly the Task 1 entry shape.
- Produces: `DiscoverMediaItem.providers?: WatchProvider[]`, `MediaItem.providers?: WatchProvider[]`.

- [ ] **Step 1: Write failing test** (mock pattern from `upcomingGroupCard.test.tsx`; also `jest.mock('@shopify/flash-list', () => ({ FlashList: require('react-native').FlatList }))`, `expo-image` Image → View, `./EdgeFade` → View)

```tsx
// one card per case; assert via accessibility label + text
it('1 provider: label "Arcane, on Netflix"', ...)                       // getByLabelText('Arcane, on Netflix')
it('3 providers: two tiles + "+1", label "…on Crunchyroll and 2 more"', ...) // getByText('+1')
it('no-logo provider shows name pill', ...)                              // getByText('Kanopy')
it('no tile without providers, label unchanged', ...)                    // queryByLabelText(/, on /) === null
```

- [ ] **Step 2: Run, expect FAIL**
`npx jest __tests__/releaseProviderTile.test.tsx` → fails (no labels/tile).

- [ ] **Step 3: Implement**
  - `discoverStore.ts`: add `providers?: WatchProvider[]` to `DiscoverMediaItem`.
  - `HorizontalMediaList.tsx`: `MediaItem.providers?: WatchProvider[]` (type-only import). Inside `posterContainer` (after the rating badge), when `item.providers?.length`, render the corner `View` per spec: absolute `top: 6, right: 6`, `flexDirection: 'row-reverse'`. Tiles: up to 2 providers *with* `logo_path`, as expo-image `26×26`, `borderRadius: 7`, ring `borderWidth: 1, borderColor: 'rgba(0,0,0,0.35)'`, shadow; the second tile has `marginRight: -9` and `transform: [{ scale: 0.88 }]`, and is drawn behind the first. `+N` pill (N = `providers.length - shownTiles`) when N > 0, and a name pill (`providers[0].provider_name`, `maxWidth: 84`, `numberOfLines={1}`) when no provider has a logo. Pills reuse the `ratingBadge` scrim, with white 10/800 text. The corner `View` gets `importantForAccessibility="no-hide-descendants"` + `accessibilityElementsHidden`.
  - Card `PressableScale` gets `accessibilityLabel` only when providers exist: `` `${title}, on ${p[0].provider_name}${p.length > 1 ? ` and ${p.length - 1} more` : ''}` ``; otherwise `undefined` (unchanged).
  - `discover.tsx`: render the source row when `releases` has a non-tmdb source **or** any item has providers; add a `Streaming data: JustWatch` link with the same `PressableScale` pattern (`minHeight: 48`, `accessibilityRole="link"`).

- [ ] **Step 4: Run, expect PASS**
`npx jest __tests__/releaseProviderTile.test.tsx` → 4 pass.

### Task 3: Full verification + docs
- [ ] `npm run typecheck` (client-mobile) → 0 errors.
- [ ] `npx jest` → same pass count as baseline + 4 (record baseline before Task 2).
- [ ] `venv/Scripts/python.exe -m pytest` (backend) → baseline + 4, no new failures.
- [ ] Dated `## 2026-12-04 — Platform logos on release rail` entry atop `context.md`, `ROADMAP.md`, `PROJECT_STATUS.md`, `AUDIT.md` (what, files, verification, unverified: on-device look in dark/light, cold-rail latency against live TMDB).
