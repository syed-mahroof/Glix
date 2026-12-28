# Hub tabs, 50 high, with icons that open

Status: approved by the user on 2026-12-26 ("yes match both with 50 and go with icons that open").
Mockup: `docs/prototypes/2026-12-26-shows-tabs-50.html`, option C.

## Why
Watch list / Upcoming is the main control of the Shows hub and has to catch the eye first. Today its
words are size 12 and two more lime controls sit under it. Discover's Shows / Movies switch does the
same job, so it should look the same.

## Design
- **Main tabs** (Shows hub and Discover): 50 high, corners 14 outside and 11 inside, words 16.5 bold.
  Discover keeps its icons and its blurred glass. Labels on the Shows hub become "Watch list" and "Upcoming".
- **Sub-menu** (Shows hub, Watch list): four icons in one row. The open one stretches into a soft grey
  box and its name slides out: Watch next, Been a while, Not started, History.
- **List / grid**: one button at the end of that row. Hidden on History, where it never did anything.
- **Upcoming** uses the same row: List, Grid, Calendar.
- Touch areas stay 48 high although the boxes are drawn 36 high.
- Reduce Motion and slow phones: the name appears without sliding.

## Approaches considered
1. A `large` option on `SegmentedControl` (chosen): the other eleven places that use it stay as they are.
2. Change `SegmentedControl` for everyone: simpler, but redesigns eleven screens nobody asked about.
3. Move Discover onto `SegmentedControl` too: needs icon and glass options for a single user.

## Not included
The Movies hub's pills, the inside of each section, and the new-user tour (mockup only).

## Plan
1. Failing tests in `client-mobile/__tests__/hubTabs.test.tsx` → verify: they fail for the right reason.
2. `SegmentedControl.tsx`: `large`. `IconTabs.tsx`: new row. → verify: the tests pass.
3. Wire both into `app/(tabs)/index.tsx`; resize `app/(tabs)/discover.tsx`. → verify: typecheck, full jest, web preview in dark and light.
4. Dated entry in the four state documents.
