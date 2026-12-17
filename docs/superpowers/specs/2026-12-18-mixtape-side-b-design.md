# Mixtape: "Side B" redesign, with hold-to-inspect and a tape deck

Date: 2026-12-18 · Branch: `feat/end-credits-editions` · Edition: Mixtape (2028; looks Original / B-Side / Remix)
Mockups: `docs/prototypes/2026-12-18-mixtape-directions.html` (direction A, picked) and the clickable
`docs/prototypes/2026-12-18-mixtape-side-b-try.html`.

## Why

Mixtape has a strong look (colour blocks, huge type, stickers) and posters on the #1 and top-5 cards. But five of its ten
cards share one plain template (`Plain` in `MixtapeCards.tsx`): a heading, one giant value and a line of small text.
The user picked direction A: every card becomes part of one cassette. The user also asked for it to be **interactive**,
"a mix of these in the best and safe way possible".

Success means two things:
- Films, big screen, taste, rhythm and type each draw their data as part of the tape.
- You can hold a chart to read its exact numbers, and drive the tape with a deck, without breaking tap-to-advance or screen readers.

## Goals

- **Films** become the Side B tracklist.
- **Taste** becomes a graphic equaliser, and **big screen** a 12-month level meter in the same style.
- **Rhythm** becomes the tape's waveform.
- **Type** becomes the cassette label.
- **Hold to inspect.** Holding already pauses the story. While holding, sliding the finger across a chart highlights the item under it and shows its numbers. Letting go resumes the story.
- **Tape deck.** Rewind, play/pause and fast-forward buttons at the bottom drive the story. The label card's reels spin only while the tape plays.

## Non-goals

- Intro, hours, #1, top 5 and finale cards; the share image; looks and colours (`BLOCKS`, `SLOT`).
- Tapping items inside a card. It conflicts with tap-to-advance and with screen readers, so it is left out on purpose.
- Other editions. No backend change; all values already exist in `YearReview` / `TheaterYear`.
- New dependencies. Use Views, Reanimated and the existing Mixtape primitives (`Ln`, `Fade`, `SlideIn`, `Pop`, `Deco`, `display`).

## Anti-goals

- **Accidental card changes.** A tap anywhere must still behave exactly as today: left third back, the rest forward.
- **Screen-reader users losing anything.** Every number shown by hold-to-inspect is also in the chart's spoken label.
- **Text under the deck,** or the deck covering content on a 360×640 phone.

## Approaches considered

| | Idea | Trade-off |
|---|---|---|
| **A · Side B, the tape (picked)** | Tracklist, equaliser, waveform, cassette label | Most data; ties the edition to its name |
| B · Sticker book | Posters and counts as stickers and badges | Playful but busy; rhythm gets no chart |
| C · Bigger type + comparisons | Same layout, smarter lines | Cheapest; nothing new drawn |

For interaction, the options were hold-to-inspect, a cassette deck, tapping items, and a clickable mockup. The user asked for
a safe mix:
- **Picked:** hold-to-inspect, the deck, and the clickable mockup.
- **Dropped:** tapping items, because it conflicts with tap-to-advance and screen readers.

## The design

### Cards (the other five are unchanged)

| Card | New |
|---|---|
| movies | Head "Side B: / the films."<br>A tracklist of up to 5 films (`top_movies`, else `watched_movies`): `B1`…`B5`, a 30×44 poster, the title, and the length as `h:mm` from the title's own `minutes_watched` (both lists are `YearReviewTitle`; at 0 minutes the length column is empty).<br>Rows slide in staggered (existing `SlideIn`).<br>Small line: "{n} films · {h} hours of film". |
| bigScreen | Head "Live at / the cinema."<br>A **level meter**: 12 columns, one per month of `theater.stats.by_month`, with labels `J F M …`. The busiest month is the loudest.<br>Small line: "{visits} cinema visits · {films} films · Favourite night: {weekday}". |
| taste | Head "Your taste, / turned up."<br>A **graphic equaliser**: one column per genre (up to 5, `top_genres`, which has `{genre, count}` only) with the genre and its % below. The % is the share of those listed genres' counts, as in Aurora. Each column has 16 segments, and the lit count = round(share / top share × 16).<br>Small line: the top three "{genre} {pct}%". |
| rhythm | Head "You hit play / most around", then the prime time big (`primeTime()`, in `block.hot`).<br>The **waveform**: 24 bars from `hour_counts`, mirrored around a centre line, peak hour in `block.hot`. Ticks `12a 6a 12p 6p 12a` below.<br>Small line: streak, active days, biggest month (singular at 1). |
| type | Head "Your tape / is labelled".<br>A **cassette**: an outline in `block.ink`, a white label holding `GLIX · {year} · SIDE A+B`, the type title (display font) and the blurb. Two dotted reels and a window below the label.<br>Under the cassette, the three `facts` as `A1 ·`, `A2 ·`, `B1 ·` lines. |

**Shared component.**
- The equaliser and the level meter are **one** component: columns of 16 segments, labels under them, and the loudest column at full ink with the others at reduced opacity.
- Segments light bottom-up when the card opens (an opacity stagger, about 25 ms per segment, about 700 ms total).
- Under Reduce Motion they appear lit at once.

**Fallbacks.**
- If a card's data is missing or all zero, it renders today's `Plain` content for that card. The card is never dropped, and `creditCards()` is unchanged.
- Peak ties: the first maximum wins.

**Short phones.** Below 740 pt window height, track titles keep to 1 line (2 lines otherwise). The equaliser and waveform heights scale so the content clears the deck.

### Hold to inspect

- **Shell (`TapStoryShell`)** gains one optional prop, `onHold?(point: { x: number; y: number } | null)`.
  - While a hold is active (after the existing 220 ms long press), each touch move on the zones reports window coordinates (`pageX`, `pageY`).
  - Release reports `null`.
  - Nothing else in the shell changes: tap, hold-to-pause and auto-advance behave exactly as today.
  - Without the prop the shell is identical to today.
- **Mixtape** keeps the hold point in state and passes it to the active card through `MxCtx`. Each chart:
  - measures its items in window coordinates (`measureInWindow` on layout);
  - picks the **nearest** item: by row for the tracklist, by column for the equaliser, meter and waveform;
  - highlights it and shows a small bubble above it.
  - Bubble text:
    - films: "{title} · {h:mm} h · watched {first_watched as Mon D}";
    - taste: "{genre} · {pct}% · {count} titles";
    - big screen: "{Month} · {n} trips";
    - rhythm: "{h am/pm} · {n} plays".
  - The card re-renders only when the nearest item changes, not on every move.
- **Accessibility.** The bubble is hidden from screen readers. Each chart is one accessible element whose label carries every number, e.g. "Hours of the day. Busiest 9 pm, 52 plays. …" (see Left to the builder).

### Tape deck

- **Shell** gains a second optional prop, `deck?: boolean`. When true it renders the deck itself, because it owns the timer and the index.
  - The deck is a pill at the bottom centre, above the tap zones (gutter `bottom + 22`).
  - Buttons: ⏮ previous card, ▶/❚❚ play-pause, ⏭ next card. Each is 44×44 with a press scale of 0.96 and a haptic like a card change.
  - Labels: "Previous card", "Pause" / "Play", "Next card".
- **Play/pause** is separate from hold.
  - The tape runs only when it is playing **and** not held.
  - Pause keeps today's frozen progress bar and the remaining time.
  - Play resumes from there.
  - Starting state: playing.
- The deck is **hidden** on the last card (the finale has its own buttons) and while a screen reader is on (auto-advance is already off then, and the cards have their own step actions).
- `renderCard` receives a 4th argument, `playing` (active, running and not held). The type card's reels spin only while `playing` and never under Reduce Motion. Other shells ignore the extra argument.
- **Mixtape layout:** with the deck shown, the bottom-anchored `Stack` clears it (bottom offset `bottom + 104` instead of `+ 48`).

## Constraints

- Locked stack and design system. Mixtape colours come only from `BLOCKS` and `TILES`.
- The edition runs only in season. Nothing new runs outside the open screen. Loops (reels) run only while the card is active and playing.
- Isolation rule: `TapStoryShell` is used only by Mixtape (and its tests). Both new props are optional, and the existing shell tests must pass unchanged.

## Checks

- **Jest (Mixtape and shells):**
  - the tracklist shows `B1…`, `h:mm` lengths and its fallback;
  - the equaliser lights `round(share/top×16)` segments, and the level meter has 12 columns;
  - the waveform has 24 bars and the peak is in `hot`;
  - the cassette shows the title, blurb and 3 facts;
  - plurals;
  - each chart has its a11y label;
  - shell: `onHold` gets a point after a long press and `null` on release;
  - shell: a tap still goes next/back;
  - deck: play/pause stops and resumes auto-advance, and ⏮/⏭ step;
  - deck: hidden on the finale and with a screen reader;
  - Reduce Motion: segments lit and reels still;
  - every existing shell and Mixtape test passes unchanged.
- `npm run typecheck` and the full `npx jest` pass.
- **Browser pass** (temporary QA route, never committed):
  - all 3 looks at 360×640, 390×844 and 430×932, with sample, long-title and worst-case data;
  - no text under the deck;
  - hold-and-slide picks the right item;
  - taps still advance.
- Log atop the four docs. Commit locally only.

## Left to the builder

- Exact segment sizes, bar gaps, the bubble style (within the clickable mockup's look), and the deck pill colours per look. The deck must stay readable on every block colour.
- Where the hold-point state and the measuring helper live (for example a new `mixtape/mixtapeCharts.tsx`).
- The exact a11y sentences, as long as each carries the numbers the bubbles show.

## Settled after the builder check

A fresh reader asked six questions. All were settled without needing the user; these are my calls:

1. **A hold must survive the finger sliding off its zone.** `Pressable` ends a press when the finger leaves its retention area, which would end the hold mid-slide. When `onHold` is given, the hold ends on the zones container's `onTouchEnd` / `onTouchCancel` (not `onPressOut`), and moves come from that container's `onTouchMove`. Quick taps still go through `Pressable.onPress` exactly as today. Without `onHold`, the shell keeps today's `onPressOut` path. Tests cover: a long press, then a move across to the other zone, then release reports points and then `null`, and does not change card. A tap still steps.
2. **Deck colours:** one fixed neutral pill (black at 55% opacity, white 44 pt buttons, dark glyphs), as in the clickable mockup. It reads on every block colour, so `deck?: boolean` stays a boolean.
3. **Paused stays paused across card changes.** A tap, ⏮ or ⏭ while paused moves the card and keeps the tape paused, with the new card's bar empty and frozen, like a paused music player. ⏮ on card 0 and ⏭ on the last card do nothing (the existing `go` clamps). ⏭ on the card before the finale goes to the finale, which hides the deck.
4. **Deck during a hold:** one finger can't do both, and a second touch is ignored. `playing` = playing and not held.
5. **When charts measure:** at the start of a hold (`measureInWindow` on each item when the first hold point arrives), cached until release. This avoids reading positions before the entrance animations finish.
6. **Data fields** (checked in `store/watchStore.ts` and `store/listsStore.ts`):
   - films: `minutes_watched` and `first_watched` on `YearReviewTitle`;
   - taste: `top_genres` `{genre, count}`, so the bubble says "{count} titles" and the % is computed;
   - big screen: `theater.stats.by_month` (12 numbers);
   - rhythm: `hour_counts`.
