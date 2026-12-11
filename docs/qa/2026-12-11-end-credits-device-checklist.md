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
