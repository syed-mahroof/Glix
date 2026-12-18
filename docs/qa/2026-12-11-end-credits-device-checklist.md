# End Credits: Terrain device checklist (2026-12-11)

## Share page, every edition (2026-12-18; replaces the "Share" lines further down)

The last page shows the picture itself. For each edition, on an iPhone and on an Android phone:

- [ ] The picture sits clear of the top labels and of the two buttons, also on a small phone, and the posters load.
- [ ] "Share" opens the sheet with the same picture, 9:16 and sharp. **On Android check that every poster is there and none is black or missing**; in Terrain, that the mountains are there too.
- [ ] The same Android check for a shared review (Poster, Card and Ticket) and for the standard End Credits.
- [ ] Press Share right after opening the last page on a slow connection: it waits (4 s at most) and the posters are in the picture.
- [ ] In flight mode: titles replace the missing posters, and sharing still works.
- [ ] "Full breakdown" opens the breakdown; a tap beside the picture still goes back or forward as on the other cards.

## 1. 60 fps gate (the user runs this)

Open `watchtracker://end-credits?edition=terrain&sample=1` on a mid-range Android and on an iPhone with the perf monitor on. It must hold 60 fps for 30 s while dragging. While paused (hold), drag the camera: terrain repaints.

If it misses, step down in this order and re-measure after each step (constants are at the top of `client-mobile/components/endCredits/terrain/TerrainCanvas.tsx`):

0. Cap the canvas pixel ratio at 2 (render at W/1.5 and scale up).
1. `TERRAIN_CELL` 7 -> 9 -> 11, and `TERRAIN_LEVELS` 30 -> 24.
2. Recompute contours every other frame (skip the work in the `all` derived value on alternate frames of `t`).
3. Drop the glow pass: `TERRAIN_GLOW = false`.

If the last step still misses: stop and report. Do not start Task 5.

## 2. Build command

```
npx eas build --profile preview --platform android
npx eas build --profile preview --platform ios
```

The preview profile sets EXPO_PUBLIC_END_CREDITS_PREVIEW in eas.json.

(app version is 1.1.0; runtimeVersion policy is appVersion, so older builds never receive Skia code over OTA.)

## 3. Results (TBD by user)

| Device | Build | fps (30 s, dragging) | Step-downs applied | Pass? |
| --- | --- | --- | --- | --- |
| Mid-range Android | TBD by user | TBD by user | TBD by user | TBD by user |
| iPhone | TBD by user | TBD by user | TBD by user | TBD by user |

## 4. Terrain edition (Task 5, 2026-12-11)

Open `watchtracker://end-credits?edition=terrain&look=0&sample=1` (then `look=1`, `look=2`) on a preview build.

- [ ] All 3 looks (0 Contour, 1 Heat, 2 Atlas) render every card; Atlas labels, keys and tiles use the paper colours and stay readable.
- [ ] Time card: month hours above J..D (top three in the accent), profile draws in left to right, key "Taller = more hours that month", tiles busiest / quietest / a typical month. Top-shows pins read "Title · N h" and the ring key shows about 3 h. No label overlaps a pin.
- [ ] Fly-over: drag tracks the finger 1:1, release springs to the nearest card, tap left third = back, right = next, hold pauses, auto-advance 5.6 s, stops on the finale.
- [ ] Share: finale "Share" opens the sheet with a 9:16 image of the map (not blank; Skia content captured by view-shot on iOS and Android), with the vol label and tint. "Full breakdown" opens the breakdown.
- [ ] Reduce Motion: camera snaps per card, the map is a still frame, the profile appears without drawing in, no pulse rings.
- [ ] VoiceOver / TalkBack: each card is one element with its label, Next / Previous card actions work, dots read "Card n of N", the label is announced on change, no auto-advance.
- [ ] Largest font size with `watchtracker://end-credits?edition=terrain&sample=worst`: long title is one line with an ellipsis, nothing overlaps, buttons never wrap.
- [ ] Background the app / open another screen: map and pulse rings stop (no CPU use).

## 5. Mixtape edition (Task 6, 2026-12-11)

Open `watchtracker://end-credits?edition=mixtape&look=0&sample=1` (then `look=1`, `look=2`) on a preview build.

- [ ] All 3 looks (0 Original, 1 B-Side, 2 Remix) render every card. Card change: circle wipe from the bottom-left (Original), tape-slide from the right (B-Side), shutter from the middle (Remix); the outgoing card stays visible underneath, no blank flash.
- [ ] Archivo Black shows on the type (a brief app-font moment on first open is fine); nothing is blocked while it loads.
- [ ] #1 card: kinetic rows slide behind the poster drop and "#1" sticker; the white title and small line stay readable over the tint with `watchtracker://end-credits?edition=mixtape&look=0&sample=1` and a very light poster colour (scrim + dark overlay).
- [ ] Tap right = next, tap left third = back, hold pauses (bar stops), auto-advance 6.5 s, stops on the finale. Vol label top-left, close top-right (44 pt), neither covers the bars.
- [ ] Share: finale "Share" opens the sheet with a 9:16 image in the look (vol label, hours, #1 title, tint chip). "Full breakdown" opens the breakdown. Buttons are one line.
- [ ] Reduce Motion: no wipe, no rising lines or pops, no spinning burst / blobs / rows; text appears at once.
- [ ] VoiceOver / TalkBack: each card is one element with its label, Next / Previous actions work, the finale buttons are reachable, kinetic rows and blobs are not read.
- [ ] `watchtracker://end-credits?edition=mixtape&sample=worst` at the largest font size: titles stay on one line with an ellipsis, nothing overlaps, bottom content clears the home indicator.
- [ ] Background the app / open another screen: burst, blobs and rows stop.

## 6. Roll Credits edition (Task 7, 2026-12-11)

Open `watchtracker://end-credits?edition=rollcredits&look=0&sample=1` (then `look=1`, `look=2`) on a preview build.

- [ ] All 3 looks (0 Premiere, 1 Noir, 2 Technicolor) render every card. Noir: black and white with falling rain and slanted blind shadows. Technicolor: gold lead type on deep red, the curtains part on the title card.
- [ ] The roll starts by itself (about 45 pt/s); a finger drag scrubs it, and it rolls on again 1.5 s after release. Cormorant Garamond shows on the type (a brief app-font moment on first open is fine).
- [ ] Credit sections read in order: title, THE PRODUCTION, STARRING, AND / WITH, FEATURE PRESENTATIONS, SHOWINGS, GENRE, CALL TIME, CASTING, then the end frame. Content stays clear of the close button and the home indicator.
- [ ] End frame: the glow is the personal tint (try a very light and a very dark poster colour); "The End" and the billing stay readable. The billing sits above the buttons and never touches "Share the poster ↗" (also at the largest font size and on a 360 x 640 screen).
- [ ] Share: "Share the poster ↗" opens the sheet with a 9:16 image in the look (vol label, The End, hours and #1 title, tint glow). "Full breakdown" opens the breakdown. Both labels stay on one line.
- [ ] Reduce Motion: it never rolls by itself (swipe still works), no fades, rain or curtains motion.
- [ ] VoiceOver / TalkBack: no auto-roll, each card is one element with its label, Next / Previous actions work, the finale buttons are reachable, rain / blinds / curtains are not read.
- [ ] `watchtracker://end-credits?edition=rollcredits&sample=worst`: the long title is one line with an ellipsis, billing is capped at four lines, nothing overlaps.
- [ ] Background the app / open another screen: rain stops and rolling pauses.

## 7. Box Office edition (Task 8, 2026-12-11)

Open `watchtracker://end-credits?edition=marquee&look=0&sample=1` (then `look=1`, `look=2`) on a preview build.

- [ ] All 3 looks (0 Lobby, 1 Drive-in, 2 Premiere Night) render every card. Lobby: velvet curtain folds and gold bulbs; Drive-in: neon pink bulbs on navy; Premiere Night: black and gold. Bebas Neue shows on the type (a brief app-font moment on first open is fine).
- [ ] Sideways paged carousel: the next card peeks in, neighbours tilt and shrink a little as they slide (PagerShell `scrollOffset` is the one shell change, approved by the controller; check `scrollTo` from the dots still works with the Animated.ScrollView), pill dots widen, one haptic tick per snap (not two). Dots sit below the cards.
- [ ] Sign card: bulbs run round the frame with one on every corner, chasing in three phases; the chase stops when the card is not on screen or the app is backgrounded. No flicker faster than about 1 Hz per bulb.
- [ ] Ticket: top stripe is the personal tint (try a very light and a very dark poster colour). Share opens the sheet with a 9:16 image in the look (vol label, NOW SHOWING, hours, #1 title, tint chip). "Full breakdown" opens the breakdown. Both labels stay on one line.
- [ ] Reduce Motion: bulbs stay steadily lit, no chase, no tilt or scale on neighbours, no rise-ins.
- [ ] VoiceOver / TalkBack: each card is one element with its label, Next / Previous actions work, the finale buttons are reachable, bulbs are not read.
- [ ] `watchtracker://end-credits?edition=marquee&sample=worst` at the largest font size: letterboard rows and titles stay on one line with an ellipsis, nothing overlaps, finale buttons clear the home indicator (also on 360 x 640).

## 8. Late Night edition (Task 9, 2026-12-11)

Open `watchtracker://end-credits?edition=channel&look=0&sample=1` (then `look=1`, `look=2`) on a preview build.

- [ ] All 3 looks (0 Broadcast, 1 VHS, 2 Teletext) render every card. Broadcast: green phosphor, blue programme guide; VHS: "PLAY ▶ CH nn", date stamp top-left, a soft tracking bar drifting near the bottom; Teletext: P100 header, colour strip along the bottom edge. VT323 shows on the type (a brief app-font moment on first open is fine).
- [ ] Vertical reels: swipe up/down, one full-screen page per channel, pill dots on the right, ONE haptic tick per change. Each arriving card gets a short grey static burst (about 0.2 s, one fade-out, no repeated flashes).
- [ ] Guide card: the #1 show row is the personal tint with a dark scrim and white text (try a very light and a very dark poster colour); every row and subtitle is one line.
- [ ] Nothing flashes: the rolling hold bar and VHS tracking bar glide smoothly, the RGB split on the big number slides slowly (about 0.8 s), no strobing anywhere (limit 3 flashes/s).
- [ ] Share opens the sheet with a 9:16 image in the look (vol label, hours, HOURS ON AIR, #1 title, tint chip). "Full breakdown" opens the breakdown. Both labels stay on one line and clear the home indicator (also on 360 x 640).
- [ ] Reduce Motion: no static burst, no rolling or tracking bars, no RGB-split motion.
- [ ] VoiceOver / TalkBack: each card is one element with its label, Next / Previous actions work, the finale buttons are reachable, bursts, bars and OSD text are not read.
- [ ] Background the app / open another screen: bars and jitter stop.
- [ ] `watchtracker://end-credits?edition=channel&sample=worst` at the largest font size: long titles are one line with an ellipsis, nothing overlaps.

## 9. Aurora edition (Task 10, 2026-12-11)

Open `watchtracker://end-credits?edition=aurora&look=0&sample=1` (then `look=1`, `look=2`) on a preview build, iOS and Android.

- [ ] All 3 looks (0 Northern, 1 Dusk, 2 Prism) render every card. Northern: lime / teal / violet / blue light on near-black; Dusk: sunset light and sun on plum; Prism: pastel light on pearl with light glass. The lime (look 0) light is the personal tint: try a very light and a very dark poster colour.
- [ ] Free scroll: the hero drifts away in parallax, the glass "End Credits · year" bar fades in once you are past the hero, each section rises in when it comes into view. No haptic while scrolling.
- [ ] Lights drift slowly (15-20 s per swing) with no flicker; they stop when you open another screen or background the app.
- [ ] Glass: iOS shows a real frosted blur; Android shows the plain dark translucent fill (no blur) and text stays readable over the brightest light. Scrolling stays smooth on a mid-range Android phone.
- [ ] Finale: lime title (Dusk amber, Prism violet) is readable on the glass; "Share" opens the sheet with a 9:16 image in the look (vol label, year, hours, type, tint light). "Full breakdown" opens the breakdown. Buttons clear the home indicator (also on 360 x 640).
- [ ] Reduce Motion: lights stay still, no parallax, no tilt, ring and bars are full, no rise-ins.
- [ ] VoiceOver / TalkBack: each card is one element with its label, Next / Previous work, the finale buttons are reachable, lights and the title bar are not read.
- [ ] `watchtracker://end-credits?edition=aurora&sample=worst` at the largest font size: long titles are one line, nothing overlaps.
