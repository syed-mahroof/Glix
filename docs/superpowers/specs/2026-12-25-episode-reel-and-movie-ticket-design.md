# Episode reel (Shows) and movie ticket (Movies): short design

**Status:** direction approved by the user on 2026-12-25 ("go with refined version of this S1 episode reel and then for movies page go with ticket thing").
**Mockup:** `docs/prototypes/2026-12-25-movie-ticket-show-cards.html` (S1, and the Movies page)

## Why

The Watch List row had an empty middle, showed no season progress, and wrote dates like "4304 DAYS AGO". Movies are one ticket; shows are a run of episodes. Each page gets the card that fits it, in Glix graphite and neon.

## Approaches

1. **One ticket for both pages.** Consistent, but a tear-off stub says "one visit", which does not fit a season.
2. **S2 Dial / S3 Deck for shows.** The dial's check is less obvious as a button; the deck is the tallest, with the busiest animation.
3. **S1 Episode reel for shows, ticket for movies (picked by the user).**

## Episode reel: refinements over the mockup

- Two-line titles fit. The mockup cut long titles to one line.
- The season ("S02") stands still at the left of the reel, so it is always readable.
- Only whole episode chips are shown; none is cut off at the edge.
- Row: 100 px at default text size, poster 56 x 84, inset 8, radius 16.
- Chips: seen = lime tint, next = neon frame, aired = grey, not aired = outline.
- The frame rests on the second chip, so the last seen episode stays visible. On episode 1 it rests on the first chip.
- Meta line: episode title, then the date: New today, Yesterday, 5 days ago, 3 weeks ago, Mar 2015; Airs today, Airs tomorrow, Airs in 7 days, Airs Mar 2027.

## Movie ticket

- 92 px at default text size, poster 51 x 76, inset 8. Body plus a 68 px stub, all of the stub tappable.
- Watch Next: the stub has the year, running time and check. No neon "next" stub.
- Watched and Last Watched: the stub is gone. The dashed gap holds a neon tick and the watched date (Dec 12, or Dec 2024 for earlier years). Tapping it undoes.
- The outline is drawn from the measured size, so large system text makes the ticket taller instead of cutting text.

## Motion

- Tick (both): disc 0-130 ms, tick draws 40-190, ripple 70-400, clears 290-420.
- Reel: slides one episode in 300 ms, ease-out. The episode is saved at tap time, as today.
- Ticket: tick, seam opens from the top, stub drops and is gone by 520 ms, then the row leaves and the movie is saved at 660 ms (760 ms today).
- Undo: the stub slides back in, then the row leaves.
- Reduce Motion: no movement; the change is immediate, as today.

## Not in this change

Grid view, Upcoming, Watch History, the backend, new packages.

## Risks handled

- A recycled row must never show another title's animation or reel position.
- If the server refuses a movie tick, the ticket must come back instead of staying invisible.
- Very long seasons (500+ episodes) draw only the chips near the current one.
- `ShowRow`, `MovieRow`, `index.tsx`, `movies.tsx` and `watchStore.ts` hold earlier uncommitted work, which stays.
