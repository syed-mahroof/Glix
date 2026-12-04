# Glix full app audit, 2026-12-04

Read-only: no code was changed for this audit. Six audit agents read the code (tabs, detail screens, lists/stats, auth/shell, stores/lib, backend). I re-read the code for every item marked ✔. Items marked ◐ were traced by an agent but not re-read by me. Line numbers are as of today's uncommitted tree.

Severity: **Blocker** = data loss or wrong data, likely to happen · **Major** = broken feature or a real risk · **Minor** = wrong in edge cases, or UX friction · **Cosmetic**.

## 0. What changed since the last commit (d3b415c, 2026-11-18)

- 107 files changed (58 modified, 49 new), +2908 / −1129 lines.
- Features and fixes in the doc entries for 2026-12-01 to 12-04:
  - theater watches, and copy to list
  - ambient wash
  - air-time mark gate
  - watch planner
  - End Credits banner
  - review share card
  - premium motion pass (15 items)
  - header blur tiers
  - heart pop
  - instant season tick
  - karpathy hook
  - dead-code cleanup
  - heatmap time-zone fix
  - platform logos on the release rail (built in a side session)
- Fresh checks today:
  - `npm run typecheck`: clean
  - `npx jest`: 38 suites, 202 tests passed
  - pytest: 297 passed
  - `manage.py check`: no issues
  - `makemigrations --check`: no changes
- Nothing is committed.

## 1. Fix first (top 12): all 12 FIXED 2026-12-04, see the "Audit top 12 fixes" entry in context.md

The remaining items are ranked, with fixes, in `docs/audit/2026-12-04-remaining-fixes.md`.

| # | Sev | Where | Problem | ✔/◐ |
|---|---|---|---|---|
| 1 | Blocker | `app/show/[id].tsx:354-414` | Season card's empty circle can **unmark the whole season**. The card counts progress by date (`hasAired`), but the tap uses the exact air time (`hasAiredAt`). On the day a new episode airs, before it airs, the card shows "5 of 6" with an empty circle. Tapping it sees all aired episodes watched and calls `finalizeSeasonWatch(ids, false)`. There is no confirm and no undo, and the original watch dates are lost. | ✔ |
| 2 | Blocker | `components/RatingReviewCard.tsx:186-194` | Any failed review GET (offline, 500, cold start) is treated as "no review". The next star tap POSTs `note: ''`, and the backend's `update_or_create` **wipes the saved note**. | ✔ |
| 3 | Blocker | `app/settings.tsx:137-167` | **Logout does not clear the watch store.** The in-memory watchStore is never reset, and its persisted blob (watchlist, movies, profile, dashboard, streak) is never cleared. The discover, social and lists stores only clear disk, and the next `set()` writes them back. On a shared phone, the next account sees the previous account's library, and ticks made before B's fetch lands can send A's episode ids under B's account. The session-expired path clears nothing. | ✔ |
| 4 | Blocker | `app/lists/[id].tsx:44,79,182-206` | Open list A, then list B: until B loads (or for good if offline) B shows **A's name and posters**. Tapping X on one of them toggles it into list B, which *adds* it. Delete names list A. | ✔ |
| 5 | Major | `store/listsStore.ts:222-235` | Removing an item from the list screen moves the hub's count the **wrong way** (5 becomes 6). The "was it in the list" check reads a membership cache that only AddToListSheet fills. | ✔ |
| 6 | Major | `store/watchStore.ts` add (1441), remove (1493), catch-up pref (1619) | They never bump `watchMutationVersion`, so an older `fetchWatchlist` response that lands later **undoes an add or remove**. The show page fires that fetch on mount, so a quick tap on Add flips back to "Add". | ✔ |
| 7 | Major | `lib/api.ts:208-310` | Token refresh can **lock up for good**: the refresh-token read is outside the try with no timeout, the refresh POST has no timeout, and `isRefreshing=false` is not in a `finally`. After one hang or throw, every later 401 waits forever. Seen live on web. | ✔ |
| 8 | Major | backend `LogoutView` + client logout | The **push token is never cleared** on logout. A's new-episode alerts and weekly digest keep arriving on the phone B is now using. | ✔ |
| 9 | Major | backend `password_reset.confirm_reset` | A password reset **does not end existing sessions**: only `set_password` runs and refresh tokens are not blacklisted. A stolen session survives the reset. | ✔ |
| 10 | Major | `store/watchStore.ts:1259-1271` + 969 | A failed tick's error is cleared straight away by the reconciliation `fetchWatchlist()` (`error: null`), so **failed ticks show no error**. The season and episode screens never roll back their local copy after a failed bulk mark. | ✔ / ◐ |
| 11 | Major | `client-mobile/app.json:9` | `userInterfaceStyle: "light"` means **"System" appearance never goes dark on iOS** (the default setting). | ✔ |
| 12 | Major | `app/statistics.tsx:47` | Bar labels are cut with `.slice(0,5)`: "Dec 04" becomes "Dec 0", and "Week 49" becomes "Week ". All daily and weekly labels are unreadable. | ✔ |

## 2. Auth, session, settings

- **Major ✔** Google account is never signed out (no `GoogleSignin.signOut()` anywhere). On Android, the next person tapping "Continue with Google" may be signed in silently as the previous user. The on-device behaviour is ◐.
- **Major ◐** Logging out while a token refresh is in flight can bring the session back. `setTokens` after the refresh has no version check, so R2 is saved after `clearTokens`.
- **Minor ✔** Deep-link open redirect: `loading.tsx:110` passes `?next=` straight to `router.replace`, so `watchtracker://loading?next=https://…` opens an outside URL. Only allow `/onboarding`.
- **Minor ✔** Tapping a push notification does not open the show: there is no response listener.
- **Minor ◐** Notifications:
  - Permission is asked at launch with no explanation.
  - The Settings switches show "on" when the OS permission is denied.
  - `_layout.tsx:141` has a `.then` with no `.catch`.
- **Minor ◐** Sign-in calls (login, register, forgot, social) use bare axios with no timeout and show raw "Network Error" text. They have their own `extractErrorMessage` copies instead of `lib/errors.ts`.
- **Minor ◐** One root ErrorBoundary: a render crash on any screen loops on "Try again", with no way out.
- **Minor ◐** Keyboard covers inputs: EditProfileSheet has no KeyboardAvoidingView, and login/forgot on Android 15 edge-to-edge.
- **Minor ◐** Onboarding:
  - Skip can be tapped twice, giving duplicate adds.
  - Skip on the last page still adds the picks.
  - Failed adds are silent.
- **Minor ◐** TV Time import:
  - The upload uses the 15 s timeout, so a large file on a slow uplink fails even though the server may have received it.
  - The raw error message tempts a retry, which starts a second job.
  - `console.log` of the file URI.
- **Web only ✔** Sign-in is impossible on web (no SecureStore on web), and the "or continue with" divider shows with no buttons under it.
- **Improvement ◐** A deep link is lost through login: the user always lands on tabs.

## 3. Data sync and stores

- **Major ✔** Follow buttons in follower/following lists can unfollow on the server while still showing "Following". `toggleFollow` ignores the row's `isFollowing` prop and guesses from caches (`socialStore.ts:267`).
- **Major ◐** Movie toggles have no concurrency handling:
  - watch time can be set out of order;
  - no in-flight guard;
  - rollback restores the whole snapshot, reverting other movies;
  - badges are dropped while episode ticks are pending.
- **Major ◐** Rewatch ticks before the rewatch detail loads, or if it fails, go to the normal path and **unwatch the original episode**.
- **Medium ◐** The full watchlist, with every episode, is persisted. Big libraries are over 2 MB, which fails to read on Android (CursorWindow). It is also stringified on every tick.
- **Minor ◐** Remove show and catch-up preference roll back the whole watchlist on failure, erasing ticks made while the request ran.
- **Minor ◐** A watchlist fetch dropped because of a concurrent tick is never retried.
- **Minor ✔** Search (title and people) has no stale-response guard, so a slow "brea" can replace "breaking".
- **Minor ◐** The 7 analytics fetches share one loading flag and one error. An error from one fetch can show under another section.
- **Minor ◐** Logout race: a late watchlist fetch writes A's data back onto the home-screen widget.

## 4. Show, season, episode and movie pages

- **Major ✔** The episode page asks for streaming providers with no region, so the backend defaults to US. The show and movie pages pass `watchRegion`.
- **Major ◐** Load errors are hidden when a page was opened with fallback params. A movie already in the watchlist shows "Not released yet" until the detail loads (`release_date` is null).
- **Major ◐** Spoilers:
  - screen readers read hidden spoiler comments aloud (`SpoilerOverlay` Pressable);
  - a revealed spoiler stays revealed on recycled FlashList rows.
- **Major ◐** One tap unmarks a whole season with no undo. Re-marking stamps today's date, which breaks history, streaks and Year Review.
- **Minor ◐** Closing the catch-up prompt (backdrop or Android back) still marks the episodes. From the season toggle, that is the whole season.
- **Minor ✔** The year is off by one in US time zones: `new Date('2024-01-01').getFullYear()` returns 2023. Seen at `movie/[id].tsx:427`, `show/[id].tsx:760` and `discover.tsx:285`.
- **Minor ◐** Trash deletes a review and its note in one tap with no confirm, on a target of about 32 pt.
- **Minor ◐**
  - Up to 4 Snackbars stack in one slot.
  - The Snackbar timer does not restart when the message changes.
  - Tapping the review-share preview closes the sheet.
  - AddToListSheet ignores Android back.
- **Minor ◐** Raw axios error text in `CommentComposer`; `TrailerButton` `openURL` has no catch.

## 5. Lists, profile pages, stats

- **Major ✔** The Analytics trend chip always compares December with November. The endpoint returns 12 zero-filled months and the code takes the last two.
- **Major ✔** Weekly statistics group by calendar year plus ISO week. Week 53 (28 Dec 2026 – 3 Jan 2027) splits in two and sorts wrongly. Use `__iso_year`. This hits in 3 weeks.
- **Minor ◐** Statistics, monthly summary and movie by-month still count UTC days. Only the heatmap and streak were fixed today.
- **Minor ◐** Monthly Recap always shows "0 Finished" (the backend hardcodes `shows_finished: 0`).
- **Minor ◐** Year in Review:
  - It shows an error card plus "nothing logged" together.
  - `CURRENT_YEAR` is frozen at app start.
- **Minor ◐** My Anime can be emptied by a language filter picked in My Shows: the filter is shared and persisted.
- **Minor ◐** Heatmap:
  - It opens on the oldest weeks.
  - "Full history" is never refreshed in a session, and it rebuilds every render.
- **Minor ◐** My Reviews:
  - The load-more guard can double-load.
  - There is no retry after an error.
  - There is no pull-to-refresh.
- **Minor ◐** Theater:
  - One loading flag covers all years, so the empty state flashes.
  - The refresh spinner never shows.
- **Minor ◐** The Lists hub never shows errors: offline it says "No lists yet", and a failed create is silent.
- **Minor ◐** On the list screen, remove has no in-flight guard (a double tap removes and re-adds) and failures are silent.
- **Minor ◐** Status pill border colour is invalid for Ended/Stopped shows (`rgba(…)55`).
- **Cosmetic ◐** The badge unlock modal always shows the generic Award icon.

## 6. Tabs (Home, Discover, Profile)

- **Major ✔** Watch History has no pagination: it only loads page 1 (20 items) and has no `onEndReached`.
- **Minor ✔** `UpcomingGroupCard.tsx:138` uses a `FadeInUp` entering animation inside a FlashList cell, so it re-animates on recycle.
- **Minor ◐** Discover `scrollY` goes stale after a search or filter unmounts.
- **Minor ◐**
  - For You is refetched after visiting Profile.
  - A refresh error is hidden when a cached feed exists.
  - Fetch errors look like empty states.
- **Minor ◐**
  - Watchmode items show "★ 0.0".
  - The whitespace-only search message is wrong.
  - The Import modal has no `onRequestClose`.
  - EdgeFade strips sit over the hero wash.

## 7. Backend and security

- **Major ✔** `CommentSerializer` leaves show, episode and parent writable on edit, so an edit can move a comment to another show or thread.
- **Major ✔** catch-up check: `int(season_number)` from the client is not bounded, and the code loops TMDB calls up to it. A large number means many outbound calls.
- **Major ✔ (plausible)** There is no `NUM_PROXIES`, so anonymous throttles key on a spoofable `X-Forwarded-For` behind Render's proxy.
- **Major ✔** No unique email in the database: there are only app-level `iexact` checks, so two sign-ups racing each other can create a duplicate email.
- **Minor ✔** Resync recomputes watch time from first watches only, so rewatch minutes are lost.
- **Minor ◐** After that, `F("total_time_watched") - runtime` can go below 0 on a PositiveIntegerField, which gives an IntegrityError (500).
- **Minor ✔** `lists_views.py:155`: `bool(request.data.get("is_private"))` turns the string "false" into True.
- **Minor ✔** `/admin/` login has no throttle.
- **Minor ◐**
  - Import chunks catch `SoftTimeLimitExceeded` and lose runtime.
  - The OTP attempt counter isn't atomic.
  - OTP timing reveals which emails are registered.
  - Duplicate import jobs are possible.
  - Bulk payload size is unbounded.
  - Bad ids or years give 500s.
  - N+1 on `get_is_watched` in watch history.
  - The Redis delete storm on show removal.
  - Redis TLS uses `CERT_NONE`.
  - The review note length isn't enforced.
  - Analytics goes stale after bulk mark or import.

## 8. Accessibility (◐, consistent across all agents)

- Many icon-only back, close, delete and clear buttons have no `accessibilityLabel`. `PressableScale` sets no default role.
- Ticks have no checked state.
- Tabs and pills have no selected state.
- Half-star ratings can't be set with a screen reader.
- Targets under 44 pt:
  - FilterPill, about 28 pt
  - list remove, 24 pt
  - search clear, about 34 pt
  - review trash, about 32 pt
  - heatmap link
- Reduce Motion is ignored by CompletionCelebration, CascadeModal, AddToListSheet and TimeWatchedCard's counter.
- `BadgeUnlockModal` has no `accessibilityViewIsModal` and no Android back.

## 9. Performance (◐)

- Upcoming is rebuilt over the whole library 2–3 times per tick, and the sort comparator recomputes air times on every comparison.
- The catch-up re-check is O(n²): `isEpisodeWatched` scans the whole library for each id.
- End Credits banners and hero autoplay keep animating off-screen and in frozen tabs.
- Upcoming rows re-render every second.
- The favourite toggle and every season-screen tick wait for a full `page_size=all` watchlist refetch.
- The show page rebuilds `watchlistEntry` and `displayShow` every render, which defeats `SeasonCard`'s memo.

## 10. Recommendations

1. **Logout reset:** one `resetForLogout()` that resets every store in memory and on disk, clears the push token on the server, signs out of Google, and is also called on session expiry. Fixes 1.3, 1.8 and the Google item.
2. **One air-time gate:** use the same gate for what a control shows and what it does. Fixes 1.1.
3. **Actions report back:** watch actions return ok or fail; screens roll back and show the error. Mutation errors get their own field. Fixes 1.10 and the silent bulk failures.
4. **State-based list removal:** remove with an explicit add or remove, not a blind toggle. Fixes 1.4, 1.5 and the double tap.
5. **Undo for destructive one-taps:** season unmark and review trash.
6. **Hardening `api.ts` refresh:** try/finally plus timeouts.
7. **Backend:**
   - Blacklist tokens on reset.
   - Make comment fields read-only on edit.
   - Bound `season_number`.
   - Set `NUM_PROXIES`.
   - Add a unique email constraint (needs a data check first).
   - Use `__iso_year`.
   - Parse booleans properly.
8. **Accessibility sweep:** a default role in `PressableScale`, plus labels on icon buttons.
9. **Persist a slim watchlist:** no per-episode arrays.

## Not checked

- Nothing was run on a device or simulator. The signed-in screens could not be opened on web.
- Timing races (refresh during logout, fetch ordering) were traced in code only.
- Google auto-select and keyboard insets need a device.
