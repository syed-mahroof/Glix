# Discover controls, watch highlights, and performance fixes

## Behavior

- Discover no longer renders play/pause controls. Their imports, state, and styles are removed. Autoplay still stops when the screen is inactive, during dragging, and with Reduce Motion enabled.
- Hold a card for 500 ms to toggle its highlight. Shows and Anime support this in Haven't Started and Haven't Watched for a While. Movies support it in Watch Next.
- List highlights use the existing neon fill with dark text and a visible watch control. Grid highlights preserve poster artwork and add a neon outline and caption surface. Poster and caption share the same interaction area.
- Highlights survive layout changes and app restarts. They are local to the device and keyed by account, media type, and title ID. There are no onboarding messages, placeholders, or extra visible controls. Screen readers have a custom highlight action and selected state.
- The Discover compass moves briefly when selected. It uses the existing Lucide icon and Reanimated runtime, respects system Reduce Motion, and cancels on cleanup. No dependencies or animated image assets are added.

## Bugs and resource use

- A pending grid watch action used to be discarded when its timer was cleared during recycling or unmounting. Deferred commits now execute once on completion or cleanup and release their timers.
- The movie list no longer leaves an uncancelled callback behind after unmounting. Its exit feedback uses opacity and scale instead of animating row height and margin, avoiding per-frame FlashList measurement and fixed-height clipping.
- Persistence now queues one interaction job per store. That job reads the latest pending snapshot instead of retaining multiple superseded library snapshots during scrolling.
- Clearing storage cancels queued interaction work. Background flushes write immediately instead of waiting for an interaction to finish after suspension.
- Achievement glow animation stops when its modal closes and honors Reduce Motion. The modal width now follows window changes.
- Splash pulse cancels on unmount and responds to Reduce Motion changes. A failed native Reduce Motion lookup no longer creates an unhandled rejection.
- Hero slide navigation uses a stable callback so autoplay updates do not defeat slide memoization.
- Grid check targets now occupy 48 points including their hit area.
- Redundant timer state, generation counters, outdated collapse code, and unused carousel controls are removed.

## Verification

- Final TypeScript check: passed with strict unused-variable and unused-parameter checks.
- Full mobile suite: 129 tests passed across 22 suites. This includes long-press release, holding a watch control, per-account isolation, persistence, recycling, commit-on-unmount, timer cancellation, and avoiding unrelated card renders.
- `git diff --check`: passed.
- Full backend suite: 275 tests passed against isolated in-memory SQLite and LocMemCache because local PostgreSQL is unavailable. Production PostgreSQL behavior is not covered by this configuration.

The initial overloaded runs produced test timeouts. The final mobile run used cached transforms, isolated native image/haptic/animation adapters in component tests, and a 120-second test timeout. No dependency versions changed. Component tests verify state and interaction behavior; they do not measure native animation performance.

The source audit covers timer/listener cleanup, looping animations, card recycling, scoped subscriptions, persistence, touch targets, and theme contrast in the changed surfaces. This does not establish that every app flow is free of bugs.

There is no connected Android device. Native visual QA, frame timing, heap profiling, and measured memory or speed improvements remain unverified. The browser preview could not attach. The local mobile-design skill's referenced guidance files are absent; available UI/UX guidance and official SDK documentation were used.

## References

- [Expo SDK 54 Reanimated documentation source](https://github.com/expo/expo/blob/sdk-54/docs/pages/versions/v54.0.0/sdk/reanimated.mdx)
- [React Native 0.81 Pressable](https://reactnative.dev/docs/0.81/pressable)
- [Lucide React Native animation discussion](https://github.com/lucide-icons/lucide/discussions/3159)
- [Reanimated timing and Reduce Motion](https://docs.swmansion.com/react-native-reanimated/docs/animations/withTiming/)
