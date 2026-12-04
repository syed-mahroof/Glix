# Remaining audit fixes, ranked (handoff), 2026-12-04

**Start here in a fresh chat.**

- **Source:** the full audit is in `docs/audit/2026-12-04-full-audit.md`; it has file:line evidence and marks each item ✔ (re-read by Opus) or ◐ (agent-traced only).
- **Already fixed:** the top 12 items, on 2026-12-04. See the "Audit top 12 fixes" entry at the top of `context.md`.
- **Repo state:** nothing is committed (shared working tree).

**Rules for every fix (`CLAUDE.md` §1):**
- Load karpathy-guidelines first.
- Re-confirm each finding against the code before you touch it; the ◐ items most of all.
- Grep every caller.
- Older app builds must keep working: new inputs are optional, and today's behaviour is the fallback.
- Write a test that fails first, then run `npm run typecheck`, `npx jest` and pytest.
- Add a dated entry to the four docs.

**Baseline after the top 12:** typecheck clean, jest 44 suites / 220 tests, pytest see the top-12 entry.

Ranking: what loses or leaks data, or breaks soon, comes first. Then wrong numbers, then UX and accessibility, then performance.

---

## P1: fix next (correctness, security, deadline)

### 1. Weekly stats break on 28 Dec 2026 (ISO week 53) ✔ · backend · small · DEADLINE
- **FIXED 2026-12-05** (small P1 batch, see `context.md`).
- **Where:** `backend/core/analytics_views.py:669-699`, weekly statistics.
- **Problem:** rows are grouped by `watched_at__year` (calendar year) together with `watched_at__week` (ISO week). Week 53 of 2026 (28 Dec – 3 Jan) splits into (2026,53) and (2027,53), and the second sorts after January's weeks.
- **Fix:**
  - Group and sort by `watched_at__iso_year` + `watched_at__week`, in both the main query and the `_rewatch_period_counts(...)` call.
  - Leave the period string `f"{year}-W{week:02d}"` as it is; it is already ISO style.
- **Test:** watches on 2026-12-30 and 2027-01-02 land in one bucket, `2026-W53`, and it sorts before `2027-W01`.

### 2. A comment edit can move the comment to another show or thread ✔ · backend · small · security
- **FIXED 2026-12-05**, together with a bigger bug found in triage: every comment body was saved empty. See the 2026-12-05 entry in `context.md`.
- **Where:** `backend/core/comment_serializers.py` (the `fields` list around line 48) and `comment_views.py:150-160` (the edit view sets `is_reply=True` context, which skips validation).
- **Problem:** `show`, `episode` and `parent` stay writable on PATCH.
- **Fix:** in `CommentSerializer.update()`, drop those keys from `validated_data`. Alternatively, make them read-only when `self.instance` exists (in `get_fields`).
- **Test:** PATCH with another show or parent id. Only the body changes, and the response is 200.

### 3. Follow buttons in follower/following lists can unfollow while showing "Following" ✔ · client · small
- **FIXED 2026-12-05** (small P1 batch, see `context.md`).
- **Where:**
  - `client-mobile/store/socialStore.ts:262-292`: `toggleFollow` guesses `wasFollowing` from caches.
  - `components/FollowButton.tsx`: it ignores its own `isFollowing` prop.
  - The backend endpoint is a flip (`social_views.py:120-128`).
- **Fix:**
  - Add an optional `isFollowing?: boolean` argument to `toggleFollow` and pass it from `FollowButton`. The cache guess stays as the fallback.
  - Patch the matching row in the followers/following lists (and `searchResults`) from the response's `following` value.
- **Test:** with no cached profile, `toggleFollow('x', true)` applies −1 and shows "Follow" afterwards.

### 4. Google account is never signed out on logout ✔ (code) / device behaviour ◐ · client · small
- **FIXED 2026-12-05** (small P1 batch, see `context.md`).
- **Where:** nothing calls `GoogleSignin.signOut()` anywhere. `lib/socialAuth.ts` holds the native module.
- **Fix:**
  - Add a `signOutGoogle()` helper in `lib/socialAuth.ts`. Native only, wrapped in try/catch, a no-op on web and when not signed in.
  - Call it from `lib/sessionReset.ts` `resetAccountStores()`, so both logout and session expiry get it.
- **Test:** `resetAccountStores` calls the mocked `GoogleSignin.signOut`.
- **On a device:** person B tapping "Continue with Google" should now see the account picker.

### 5. Episode page shows US streaming providers to everyone ✔ · client · tiny
- **FIXED 2026-12-05** (small P1 batch, see `context.md`).
- **Where:** `client-mobile/app/episode/[id].tsx:142-144`.
- **Fix:**
  - Pass `{ params: { region: useDiscoverStore.getState().watchRegion } }`, exactly as `app/show/[id].tsx:205` does.
  - Optionally stop awaiting the providers request inside `loadEpisode`, so the page spinner doesn't wait on it.
- **Test:** the request is called with the region param.

### 6. Analytics trend chip always compares December with November ✔ · client · small
- **FIXED 2026-12-05** (small P1 batch, see `context.md`).
- **Where:** `client-mobile/app/analytics.tsx:171-180`. The endpoint returns 12 zero-filled months (`analytics_views.py:1351`).
- **Fix:**
  - Pick the current month (`YYYY-MM` from the local date) and the month before it, by key.
  - If last month was December of the previous year and isn't in this year's payload, return null.
- **Test:** in March, it compares Mar with Feb, not Dec with Nov.

### 7. Watch History only ever loads 20 items ✔ · client · medium
- **FIXED 2026-12-05** (the store already appended; the list lacked `onEndReached`).
- **Where:**
  - `client-mobile/app/(tabs)/index.tsx`, the history list (~line 1115).
  - `store/watchStore.ts` `fetchHistory(page)` replaces the list with page 1.
- **Fix:**
  - `fetchHistory(page)` appends when `page > 1`.
  - The list gets `onEndReached` that loads `current_page + 1` while `current_page < total_pages`, guarded by `isLoadingHistory`.
  - Keep the existing `historyFetchSeq` / `watchMutationVersion` guards.
- **Test:** the store appends page 2, and does not refetch past `total_pages`.

### 8. No unique email in the database ✔ · backend · medium · NEEDS A MIGRATION (ask the user first)
- **SKIPPED 2026-12-05** at the user's request.
- **Where:** only app-level `email__iexact` checks: `auth_views.py:46`, `password_reset.py:55`, `social_auth.py:143`.
- **Fix:**
  - First, query for existing case-insensitive duplicates and report them to the user. A data cleanup may be needed.
  - Then add `UniqueConstraint(Lower("email"), name="unique_user_email_ci")`. It has to go on a proxy or through a migration on `auth_user`, because the User model is Django's built-in one; check `AUTH_USER_MODEL`.
  - Catch `IntegrityError` in register and social sign-up, and return the normal "email already in use" 400.
- **Test:** two concurrent registrations with the same email: one succeeds, the other gets a 400.

---

## P2: wrong data or risky UX (do after P1)

### 9. Spoilers ◐ · client · small
- **FIXED 2026-12-05.**
- **Problem:**
  - Screen readers read hidden spoiler text aloud (`components/SpoilerOverlay.tsx:28-31`).
  - A revealed spoiler stays revealed on recycled FlashList rows (`SpoilerOverlay.tsx:21`, reset in `CommentCard.tsx:88` doesn't reach the overlay).
- **Fix:**
  - While hidden: `importantForAccessibility="no-hide-descendants"` + `accessibilityElementsHidden` on the content, and the Pressable gets its own label ("Spoiler, double tap to reveal").
  - Render `<SpoilerOverlay key={comment.id}>` in `CommentCard`.
- **Test:** a render test that a recycled card with a new id is hidden again.

### 10. Destructive one-taps have no undo ◐ · client · medium
- **PARTLY FIXED 2026-12-05:** review delete confirm and catch-up backdrop/back. Season-unmark Undo still open (needs a user decision).
- **Problem:**
  - Season unmark (season screen "Unmark Season Watched", and the show-page circle) deletes watch records, and re-marking stamps today's date.
  - Review Trash deletes the note in one tap (`RatingReviewCard.tsx` delete button, about 32 pt).
- **Fix:**
  - Season unmark: show an Undo snackbar that re-marks with the original `watched_at`. This needs a backend option to restore timestamps, or a hold-then-commit delay; the simplest is a 5 s delayed commit with Undo, reusing the catch-up undo pattern.
  - Review Trash: add an `Alert` confirm when a note exists.
- **Also related:** closing the catch-up prompt (backdrop or Android back) still marks episodes (`CascadeModal.tsx:78,81`). Make backdrop and back mean cancel.

### 11. Backend hardening ✔/◐ · backend · small each
- **PARTLY FIXED 2026-12-05:** b, c, e done. a, d need a user decision; f not started.
- **a. Proxy throttling ✔ (plausible):**
  - There is no `NUM_PROXIES`, so anonymous throttles key on a spoofable `X-Forwarded-For`.
  - Set `REST_FRAMEWORK["NUM_PROXIES"] = 1` for Render.
  - Verify what Render sends first: log `REMOTE_ADDR` and `HTTP_X_FORWARDED_FOR` once on staging.
- **b. Unbounded season number ✔:**
  - `views.py:1194-1236` catch-up check loops TMDB up to the client's `int(season_number)`.
  - Clamp it to the cached show's `total_seasons` (or 100), and 400 on a non-int.
- **c. `"false"` read as true ✔:** `lists_views.py:155` uses `bool(request.data.get("is_private"))`. Parse with `str(v).lower() in ("1", "true", "yes")`, or use a serializer BooleanField. Grep for other `bool(request.data` uses.
- **d. Admin login unthrottled ✔:**
  - `/admin/` uses Django's default login.
  - Wrap `admin.site.login` with a cache-based rate limit, or move admin to an unguessable path via env.
  - Don't add a dependency without the user's OK.
- **e. Resync drops rewatch minutes ✔:**
  - `profile_views.py:72-81` sums first watches only, but rewatch views add their minutes to `total_time_watched`.
  - Include the rewatch tables in the sum.
  - Afterwards, `F("total_time_watched") - x` on the PositiveIntegerField can go negative and raise IntegrityError. Wrap the subtractions in `Greatest(..., 0)` in `views.py:871`, `rewatch_views.py:115,213,299`.
- **f. ◐ items to re-confirm first:**
  - Import chunks catch `SoftTimeLimitExceeded` (`tasks.py:1095-1124`).
  - OTP attempt counter isn't atomic.
  - OTP timing reveals which emails are registered.
  - Duplicate import jobs.
  - Unbounded bulk payload.
  - 500s on bad ids or years.
  - N+1 on `get_is_watched` (`serializers.py:156`) in watch history.
  - Redis delete storm on show removal.
  - Redis TLS `CERT_NONE`.
  - Review note length not enforced.
  - Analytics stale after bulk mark or import.

### 12. Failures that look like empty screens ◐ · client · small each
- **FIXED 2026-12-05.**
These show "nothing here" instead of an error with Retry:
- **My Lists hub:** "No lists yet" offline; create fails silently.
- **Year in Review:** an error card *and* "nothing logged".
- **Community:** error plus "add shows" empty text.
- **Season screen:** a failed load shows "0 of 0".
- **Discover:** For You errors look empty, and refresh errors are hidden when a cached feed exists.
- **Theater:** the empty state flashes; one loading flag covers every year.
- **My Reviews:** no retry after an error.

**Fix for each:** when there is an error and no data, render the existing `components/ErrorState` with Retry and hide the empty text.

### 13. Other stats still count days in UTC ◐ · backend + client · medium
- **FIXED 2026-12-05**, except the streak counter (still UTC).
- **Where:**
  - Statistics daily/weekly/monthly: `analytics_views.py:639-735`.
  - Monthly summary: `1329-1340`.
  - Movie `by_month` / `this_year_movies`: `1144-1158`.
- **Fix:** reuse today's heatmap pattern:
  - `_viewer_zone(request)` plus `with timezone.override(zone):` and `timezone.localdate()`.
  - The client sends `timezone: deviceTimeZone()` from `store/watchStore.ts` on those fetches.
  - Older builds send nothing and fall back to UTC.
  - Include the zone in any cache key.
- **Also:**
  - Monthly Recap hardcodes `shows_finished: 0` (`analytics_views.py:1377-1381`): compute it or hide the stat.
  - Year in Review's `CURRENT_YEAR` is frozen at module load (`year-review.tsx:27`).
  - The streak *counter* still counts UTC days (`signals._update_watch_streak`); that needs the user's zone stored on the server.

### 14. Other store races ◐ · client · medium
- **FIXED 2026-12-05** (analytics: shared flag kept, now reference-counted).
- Movie toggles have no in-flight guard and no ordering guard on watch time, roll back the whole snapshot, and drop badges (`watchStore.ts:1290-1359`). Mirror the episode path: `pendingIds`, per-id rollback, `fetchProfile` after concurrent mutations.
- Remove show and catch-up preference roll back the whole watchlist on failure (`watchStore.ts`). Roll back by show id instead.
- Search and people search have no stale-response guard (`app/search.tsx:73-91`, `socialStore.ts:175-190`). Add a seq counter like `watchlistFetchSeq`.
- Rewatch ticks before the rewatch detail loads hit the original watch-through (`season/[season].tsx:54,124`, `episode/[id].tsx:117-177`). Fall back to `watchlistEntry.active_rewatch`, or block ticks until the detail loads.
- The 7 analytics fetches share one loading flag and one error (`watchStore.ts:1861-1978`). Give each section its own.
- **FIXED 2026-12-05:** Login while a refresh is in flight can bring the session back: `setTokens` in `performRefresh` has no version check. Compare `tokenCacheVersion`, as `readAccessTokenFromStore` does.

---

## P3: accessibility, motion, polish

### 15. Accessibility ◐ · client · medium (mostly mechanical, good for sonnet-builder)
- **FIXED 2026-12-05** (not tried with a screen reader).
- Give `PressableScale` a default `accessibilityRole="button"`.
- Add `accessibilityLabel` to every icon-only button:
  - back buttons, which are listed per file in the full audit §8;
  - close X, delete, clear search.
- Ticks (`EpisodeRow.tsx:120-136`) get `accessibilityState={{ checked }}`.
- Tabs and pills get `selected`.
- Raise touch targets to 44 pt with `hitSlop`:
  - FilterPill
  - list remove (24 pt)
  - search clear
  - review trash
  - heatmap link
- `BadgeUnlockModal`: add `accessibilityViewIsModal` and Android back.
- Half-star ratings need an `adjustable` action (`RatingReviewCard.tsx:113-125`).

### 16. Reduce Motion ignored in 4 places ◐ · client · small
- **FIXED 2026-12-05:** only the counter needed it; Reanimated already covers the other three.
- **Where:**
  - `CompletionCelebration.tsx:69-78,127-131`
  - `CascadeModal.tsx:57-64`
  - `AddToListSheet.tsx:162`
  - `TimeWatchedCard`'s `AnimatedCounter`
- **Fix:** gate each on `usePrefersReducedMotion()` from `lib/motion.ts`, and render the final state directly.

### 17. Smaller UX items ◐
- **FIXED 2026-12-05** (push tap not device-tested).
- Up to 4 Snackbars stack in one slot on the show page.
- The Snackbar timer doesn't restart when the message changes.
- Tapping the review-share preview closes the sheet.
- `AddToListSheet` ignores Android back.
- Raw axios text in `CommentComposer`; use `extractErrorMessage`.
- `TrailerButton` `openURL` has no catch.
- `new Date('YYYY-MM-DD').getFullYear()` is off by one in US zones:
  - `movie/[id].tsx:427`, `show/[id].tsx:760`, `discover.tsx:285`;
  - use `.slice(0, 4)`.
- Deep-link `?next=` open redirect (`loading.tsx:110`): allow only `/onboarding`.
- Tapping a push notification doesn't open the show: add `addNotificationResponseReceivedListener`.
- The root ErrorBoundary loops on "Try again": add a "Go home" action.

---

## P4: performance (measure first, then fix)

### 18. Performance ◐ · client
- **Upcoming rebuilt 2–3× per tick** (`lib/upcoming.ts`, `index.tsx:555`): compute each item's air instant once, and sort on the cached value. **FIXED 2026-12-05.**
- **Catch-up re-check is O(n²)** (`lib/useCatchupCascade.ts:53-56`): build one `Set` of watched ids. **FIXED 2026-12-05.**
- **End Credits banners and hero autoplay animate off-screen:** pause them with `useScreenActive`. **FIXED 2026-12-05** for the End Credits banner (hero already used `useScreenActive`).
- **The whole watchlist is persisted with every episode,** over 2 MB for big libraries, which Android can't read back:
  - **FIXED 2026-12-05** by splitting large values across rows (`lib/persistStorage.ts`), not by slimming; see `context.md`.
  - persist a slim projection without per-episode arrays;
  - this is the riskiest change here, so plan it on its own with the brainstorming skill;
  - it also affects the widget fallback reader (`widgets/android/WidgetProvider.tsx:18-31`).
- **Smaller:**
  - the show page rebuilds `watchlistEntry` / `displayShow` every render, which defeats `SeasonCard`'s memo;
  - Upcoming rows re-render every second;
  - the heatmap "Full history" rebuilds every render.

---

## Suggested batching for new chats
- **Chat 1:** P1 items 1, 2, 5, 6 (small, independent: backend analytics, comments, episode region, trend chip).
- **Chat 2:** P1 items 3, 4, 7 (client store and session work).
- **Chat 3:** P1 item 8 (migration; ask the user first) and P2 item 11 (backend hardening).
- **Chat 4:** P2 items 9, 10, 12 (UX safety).
- **Chat 5:** P2 items 13, 14.
- **Later:** P3 and P4.
