# Glix performance review, 23 December 2026

## Watchlist benchmark

I ran the actual Django Watchlist endpoint against a disposable PostgreSQL 16 database and Django's local memory cache. Each synthetic show had 30 episodes with half marked watched. Cold response times are medians of four local runs with cleared caches. The full-response allocation peaks came from separate runs with Python's `tracemalloc` enabled. These figures measure Python allocations, not process RSS.

| Library | Request | Cold SQL queries | Cold time | Raw JSON | gzip estimate |
| --- | --- | ---: | ---: | ---: | ---: |
| 40 shows | Default page | 7 | 23 ms | 116 KB | 3.3 KB |
| 40 shows | Full | 7 | 23 ms | 231 KB | 5.6 KB |
| 400 shows | Default page | 7 | 82 ms | 117 KB | 3.3 KB |
| 400 shows | Full | 7 | 106 ms | 2.32 MB | 47.5 KB |

The full response peaked at 1.40 MiB of traced Python allocations for 40 shows and 12.17 MiB for 400. Warm full responses made zero SQL queries and took 4 ms and 24 ms in single local samples. The 400-show response took about 9 ms each to parse and serialize in desktop Node. The synthetic titles and episode descriptions compress easily. Network and mobile timings will vary with the library and device.

## Priorities

1. **Reduce the data carried by the full-library request.** The default paged endpoint still reads episode detail rows for every tracked show before paginating. Move that read after bucket pagination while keeping the count and season coverage queries across the library. For the full-library client, add an opt-in summary with counts, next-up and upcoming data. Load episode detail for the shows that need it. Episode arrays accounted for roughly 87% of the 400-show JSON. Removing just those arrays yielded a 312 KB lower-bound summary before adding fields for Upcoming and the widget. The existing response should remain available to older clients. Verify parity for the Shows Hub, Upcoming, widgets, optimistic ticks, export and offline startup. See `backend/core/views.py` and `client-mobile/store/watchStore.ts`.
2. **Avoid loading the same data twice.** The login loader fetches the full library, then the Shows tab's first focus fetches it again. Share a session-scoped freshness check and preserve explicit refresh after mutations. A focused Discover Jest probe observed two recommendation API invocations on an uncached segment switch, with the first signal aborted. That test counts client-side invocations. It does not measure how many reach Django. Use one owner for segment refresh and preserve invalidation after watch changes. Verify cold sign-in, background return, switching segments, logout and retry behavior.
3. **Conserve backend capacity during TMDB cooldowns.** The prior QA pass reproduced a cold genre request making 15 upstream calls. Glix mapped upstream 429s to 500 for feed and genre covers and to 502 for filters, triggering up to three client attempts. Preserve the source and retry delay first, then measure how much upstream work stale fallbacks and coalescing concurrent cache misses save. An upstream request count is the acceptance check. See [the app QA report](2026-12-23-app-check.md).
4. **Keep persistent caches small.** Activity pagination appends each page to the same array persisted by `socialStore`. Persist only the first page, as the store's startup policy already describes. The Watchlist snapshot is debounced and chunked, but still parses and serializes the full object. A smaller offline summary would reduce the work and memory on both paths. Keep widget and account reset behavior in the coverage.
5. **Profile Discover hero images on Android and iOS.** The carousel mounts an image for every slide using the 1280-pixel backdrop tier. The existing blur layers already mount only near the current slide. Test limiting full artwork to the current and neighboring slides while preserving paging, autoplay and Reduce Motion. Eight full 1280×720 RGBA images would occupy 28.1 MiB if all decoded at source size. That is an illustration. Actual native downsampling, decoded memory and frame timing need a device trace. See `client-mobile/components/HeroCarousel.tsx`.

No application code changed. The benchmarks did not run on Render, against Redis, or on a physical device.
