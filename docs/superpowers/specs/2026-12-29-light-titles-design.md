# Light theme: white titles on the picture

**Date:** 2026-12-29. **Picked by the user:** look B, "White on the picture", from `docs/prototypes/2026-12-29-light-titles.html`.

## Why
In the light theme the blurred artwork starts right under the photo with no page colour over it. Near-black titles on the show, movie and episode pages could not be read over dark artwork (about 1.1:1 on black).

## Approaches
- **A, paper rise:** the page colour rises before the title. One shared change, but pale colours. Recommended, not picked.
- **B, white on the picture (picked):** the picture runs on behind the title, shaded, with white words. Then the page begins.
- **C, glass card:** the words sit on a light card. One more card on full pages.

## Design
- New `components/TitleShade.tsx`. It draws a dark shade behind the title block: a soft rise over the photo, 72% black behind the words, then about 30 px from dark to page colour.
- `titleInk(theme, path)` in the same file gives the colours for words that lie on the shade. Light theme with artwork: the dark theme's own colours. Every other case: the current theme's colours.
- The shade is one gradient over its measured height, not stacked pieces, so no hairline can show where pieces meet.
- The shade is a child of the title block, so it grows with a three-line title or larger text.
- On the shade: title, rating, status, year, runtime, the unlit "Add to Watchlist" button, the episode page's show name, "Rewatching" line and number strip.
- Unchanged: genre chips and the Trailer button (they have their own light fill), and lit lime buttons.

## Not changed
Dark theme, Discover, pages without artwork, and the screens that show only a poster (season, comments, lists), which have 45% page colour behind their text. Their small text is still weak over dark artwork; that is a separate change.

## Check
Title, small text and lime reach 4.5:1 on the shade over pure white and pure black artwork. Text just below the shade reaches 4.5:1 over black artwork.
