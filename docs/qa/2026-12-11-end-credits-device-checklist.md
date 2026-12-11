# End Credits: Terrain device checklist (2026-12-11)

## 1. 60 fps gate (the user runs this)

Open `watchtracker://end-credits?edition=terrain&sample=1` on a mid-range Android and on an iPhone with the perf monitor on. It must hold 60 fps for 30 s while dragging. While paused (hold), drag the camera: terrain repaints.

If it misses, step down in this order and re-measure after each step (constants are at the top of `client-mobile/components/endCredits/terrain/TerrainCanvas.tsx`):

1. `TERRAIN_CELL` 7 -> 9 -> 11, and `TERRAIN_LEVELS` 30 -> 24.
2. Recompute contours every other frame (skip the work in the `all` derived value on odd `tick`).
3. Drop the glow pass: `TERRAIN_GLOW = false`.

If the last step still misses: stop and report. Do not start Task 5.

## 2. Build command

```
cd client-mobile; $env:EXPO_PUBLIC_END_CREDITS_PREVIEW='1'; npx eas build --profile preview --platform android
```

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
