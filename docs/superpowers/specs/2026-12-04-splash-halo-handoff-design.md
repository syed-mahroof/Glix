# Splash halo hand-off — design (2026-12-04)

Agreed in chat after the mockups in `docs/splash-handoff/` and
`docs/prototypes/2026-12-04-splash-motion-options.html` (option A).

## Problems found (all on cold start)
1. `app.json` used the legacy top-level `splash` key, so Expo fell back to
   legacy sizing: iOS draws the 512 px logo full screen (393 pt on an iPhone 15),
   Android 12+ draws it at 200 dp and crops the glow to a 192 dp circle.
2. `_layout.tsx` hid the native splash as soon as the font loaded. If the auth
   check was still running, the boot spinner showed on the theme background
   (light grey `#EDEEEA` for light-theme users) between the black splash and Home.
3. The hide was an instant cut (iOS `fade` defaults to false).

## Design
- **Native:** `expo-splash-screen` plugin, `glix-logo.png` at `imageWidth: 156`,
  black background. 156 = the logo size the JS splash already uses.
- **Hand-off overlay (`components/ColdStartHandoff.tsx`):** mounted by `_layout`
  once auth and font are both ready, on top of the freshly mounted Stack. It
  draws the native splash frame exactly (black, 156 pt logo, centred), hides the
  native splash on its first layout, then animates. `pointerEvents="none"`.
- **Tiers:**
  - `full` (signed in, capable device): First Light's exit. The lime halo blooms
    behind the logo (200 ms), then rises off the top edge where Home's HaloGlow
    sits (560 ms) while the logo recedes and the overlay fades. ~760 ms total.
  - `lite` (Reduce Motion on, low-spec device, or signed out — login has no
    HaloGlow): a plain 250 ms cross-fade. The halo is never mounted.
- **Low-spec rule (`isLowEndDevice` in `lib/motion.ts`):** under 3 GB RAM
  (`expo-device` `totalMemory`) or Android below API 28.
- **Safety:** a watchdog ends the overlay after 1.5 s even if an animation
  callback never fires, so it can never cover the app.

## Not in scope
- First Light (`AnimatedSplash`, after login) is unchanged.
- Android 12 animated vector icon (option C): later, needs a vector logo.
- Old binaries that get this JS via `eas update` keep their old native splash
  until the next build; the overlay still works there (size jump remains).
