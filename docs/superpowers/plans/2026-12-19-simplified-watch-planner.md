# Implement the simplified watch planner

1. Verify the current planner and persisted preferences with their existing Jest suites. Add cases for episode pacing, release timing, pending dates and older preferences.
2. Extend the shared calendar calculation to schedule whole episodes or minutes, and distinguish available, upcoming and undated episodes. Verify finish and catch-up boundaries against fixed dates.
3. Update the show-detail card with the scope picker, pace switch and expandable details. Verify mode and scope switching, rewatch, watch-day protection, and fetching an uncached season with retry.
4. Run the mobile typecheck and Jest suite, inspect the diff and log device checks that remain open.
