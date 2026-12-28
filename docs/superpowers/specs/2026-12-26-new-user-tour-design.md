# New-user tour and button guide

Status: built 2026-12-26; approved by the user on 2026-12-26 ("yes build the tour … with all in it for 1st time user … if they need to skip they can … also keep it in settings").
Mockup: `docs/prototypes/2026-12-26-new-user-tour.html`.

## Why
A new user meets four hubs full of unnamed icons. The old onboarding answers with three slides of text,
which people swipe past. The tour has them use the app once; the guide answers "what does this button do?"
at any later moment.

## What is built
- **Tour** (`/tour`, right after "Add a few shows"): welcome → tick an episode → open the hourglass →
  tap Upcoming → Discover, hold a poster, save it → ticket. Skip is on every step, "I'll look around
  myself" on the first screen.
- **Button guide**: a lime dot on every button of the four hubs. Tapping one explains it and never does it.
  "Next" walks through all of them like a manual.
- **Settings → Help**: "Take the tour" and "What every button does".
- Onboarding keeps only "Add a few shows"; its three text slides go.

## Decisions
- **A practice screen, not the live one.** `/tour` draws the hubs with the app's real parts (ShowRow,
  MovieRow, SegmentedControl, IconTabs, LiquidTabBar, CinematicLift) and sample data in local state. Nothing
  is saved or sent, it works offline and with an empty library, and the live hubs stay untouched. Trade-off: a
  hub that gains a button needs that button added to the guide too.
- Rejected: a spotlight over the live hubs. A tick there would write to the user's history, new users have
  empty lists, and 45 buttons in four busy screens would each need tour code.
- On the first run the first rows are the shows the user just picked. From Settings they are always samples, so
  nobody thinks their progress was reset.
- The "?" button of the mockup is not added to the hub headers. The user asked for Settings.
- Holding a poster has a visible alternative ("Open it for me"). With a screen reader on, every step has one and
  nothing moves on by itself.
- Reduce Motion and slow phones: same steps, nothing glides, pulses or flies.

## Plan
1. `__tests__/tour.test.tsx`, plus onboarding and Settings expectations → verify: they fail.
2. `components/tour/content.ts` (steps, guide texts, samples), `Practice.tsx` (four hubs), `Spotlight.tsx`,
   `Scenes.tsx` (welcome, ticket, flying poster), `app/tour.tsx`. `IconTabs`: optional `wrap`.
3. `app/onboarding.tsx` → picker only, then `/tour`. `app/settings.tsx` → Help. `app/_layout.tsx` → route.
4. verify: typecheck, full jest, click-through in the web build (dark, light, 320 wide, still motion).
5. Dated entry in the four state documents.
