# Watch History by day and show: implementation plan

**Goal:** Watch History shows day headings, with a show's episodes of one day folded into one card.
**Architecture:** a pure function turns the loaded history into list rows; two card components draw them; a new `HistoryList` holds the list and which cards are open. The screen keeps loading, undo and the empty state.
**Spec:** `docs/superpowers/specs/2026-12-30-watch-history-by-day-design.md`

## Constraints
No server change, no new dependency, colours only from `useAppTheme()`, rows visible as first drawn (no fade-in), day = the device's local day.

## Review focus
- Watches around midnight fall on the viewer's day.
- A group continued on the next page grows, and does not repeat.
- Undo puts an episode back into its group.
- A page that folds into one card still loads the next page.
- 100 episodes on one day open 20 at a time.

## Tasks
1. **`lib/historyDays.ts`**: `buildHistoryRows(entries: HistoryEntry[], today: string, complete: boolean): HistoryListRow[]`, rows `day {key, title, count: number | null}`, `one {key, item}`, `group {key, items}`. `lib/dateFormat.ts`: `pastDay(dateIso, today)`. `formatEpisodeRange` accepts any items with a season and episode number. Test: `historyDays.test.ts`.
2. **`components/HistoryRow.tsx`** (single card, `HistoryTick`), **`components/HistoryGroupCard.tsx`** (folded card), **`components/HistoryList.tsx`** (`entries`, `complete`, `untickable`, `onUntick`, `live`, plus list props), used by `app/(tabs)/index.tsx`. Test: `historyList.test.tsx`; existing `cardInteractions`, `rowsAlwaysVisible`, `recycledPictures`.
3. All tests, typecheck, browser check in both themes, four documents.
