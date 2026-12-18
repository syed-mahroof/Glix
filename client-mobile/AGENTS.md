# Glix app (Expo / React Native)

The repo root's `AGENTS.md` applies here too.

**Expo has changed.** Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

## Commands (run in `client-mobile/`)

- `npm run typecheck`, not bare `npx tsc`: it needs the larger stack the script sets.
- `npx jest`, or `npx jest <name>` for one area. In halves at the same time: `npx jest --shard=1/2` and `npx jest --shard=2/2`.

## Where things go

- Screens: `app/` (Expo Router; a file's path is its route). Components: `components/`. Pure helpers: `lib/`. State: `store/` (Zustand). Tests: `__tests__/`.
- Network: only through `api` in `lib/api.ts`. Error text: `extractErrorMessage` in `lib/errors.ts`.
- Colours: `useAppTheme()` from `lib/theme.ts`, never a hard-coded colour. The yearly End Credits editions (`components/endCredits/`) have their own palettes.
- Images: `expo-image`. Icons: `lucide-react-native`. Skia: only inside `components/endCredits/terrain/`.

## Traps

- Every animation needs a Reduce Motion path (`lib/motion.ts`), and loops stop when the screen is unfocused or in the background.
- Skia shaders: uniforms are vectors or 4x4 matrices, never arrays (the native bridge rejects them), and no `pow()` of a value that can be negative.
- A browser does not shrink text with `adjustsFontSizeToFit`, so a title cut there may be fine on a phone. Check widths on the smallest size, 360×640.
- A native module or splash change needs a store build; `eas update` ships only JavaScript. Ask before either.
