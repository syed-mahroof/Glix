# End Credits: the last page is the picture you share

**Asked for (2026-12-18):** "the last sharing page of every end credits theme should be perfect with best posters and top series names" and "every last sharing screen should be most premium, best design". The user had already said to go with the recommended pick where approval is needed.

## Before
The last page and the shared picture were two different things. The picture had no poster in any edition, and named one show at most.

## Approaches
1. **The page shows the picture itself (picked).** One 360 x 640 artwork per edition, shown scaled on the last page over the live background, captured as it is. What you see is what you send; one layout to perfect.
2. Add posters to the six hidden pictures only. Cheaper, but the page you look at stays plain and you never see what you send.
3. One shared poster layout in six colours. Least work, but every year would look alike.

## The six artworks
All name up to five top shows with their hours, show their posters, and carry hours / shows / films, the watcher type, the year, the volume and look, GLIX, and the personal tint.

| Edition | Idea |
| --- | --- |
| Terrain | The posters stand as a mountain range, #1 the summit, in front of the sunrise |
| Mixtape | A record sleeve: one big cover and four small ones, then the track list |
| Roll Credits | A film one-sheet: the #1 poster fills the top, "The End", a film strip, the cast |
| Box Office | A cinema front: lit sign, three framed posters, letterboard, admit-one ticket |
| Late Night | A TV with the #1 show on screen, and the programme guide under it |
| Aurora | Posters fanned out in the light, names on frosted glass |

## Rules
- Fewer than five shows: films fill the places, marked "+", never numbered as shows. No poster: a tile with the title, or with its rank when another poster covers part of it.
- One to four titles in all: the names, posters and TV grow to fill the picture, so a thin year has no gaps.
- A long name shrinks, then takes two lines, then is cut. Every row in a list is equally high.
- Posters use React Native's `Image`, not `expo-image`: Android's capture cannot draw the hardware bitmaps Glide hands out.
- Share waits for the posters (4 s at most), then captures at 1080 x 1920.
- Fixed type size (`allowFontScaling` off): it is a picture. A screen reader gets one image with a full label; the buttons stay normal.
- Entrances keep each edition's own motion and its Reduce Motion path. No new dependency.

## Checks
A test for each edition and the title rules, then all 18 pictures looked at with full, few and worst-case data, and the page at 360 x 640 and 390 x 844. Only a phone can prove the capture itself.
