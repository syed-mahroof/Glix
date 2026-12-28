# Episode Reel and Movie Ticket Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the Shows list row with the episode reel and the Movies list row with the ticket.
**Architecture:** Pure helpers in `lib/`, one shared tick, the two existing row components keep their props, tap contracts and accessibility names. Season progress reaches the row as a string so `memo()` still holds.
**Tech Stack:** Expo 54, Reanimated 4, react-native-svg, expo-linear-gradient (all installed).
**Spec:** `docs/superpowers/specs/2026-12-25-episode-reel-and-movie-ticket-design.md`

## Global Constraints

- No new dependency, no hard-coded colour, no backend change. Nothing is committed unless the user asks.
- Existing tests in `cardInteractions.test.tsx` keep passing unchanged in meaning.

## Review Focus

- Season of 500+ episodes: a bounded number of chips.
- Row recycled for another show or movie mid-animation: clean state.
- Movie toggle refused or failed: the ticket is visible again.
- Movie without runtime, year or genres; watched movie without a date.
- Not-aired episode / unreleased movie: check disabled.

### Task 1: Helpers
**Files:** Create `lib/episodeReel.ts`, `lib/ticketPath.ts`; modify `lib/dateFormat.ts`; test `__tests__/watchRows.test.ts`
**Produces:** `episodeReel(episodes, current, now?) => { reel: string; reelIndex: number }`, `parseReel(reel)`, `REEL_BEFORE`, `airLabel(iso, isAired, now?) => { text, soon } | null`, `watchedLabel(iso, now?)`, `ticketBody(w, h)`, `ticketStub(h)`

### Task 2: Shared tick and the reel row
**Files:** Create `components/WatchTick.tsx`, `components/EpisodeReel.tsx`; modify `components/ShowRow.tsx`, `app/(tabs)/index.tsx`; test `__tests__/watchRowCards.test.tsx`

### Task 3: Movie ticket
**Files:** Modify `components/MovieRow.tsx`, `components/SwipeWatched.tsx` (optional `clip`), `app/(tabs)/movies.tsx`, `store/watchStore.ts` (`watched_at` set on mark, cleared on unmark); tests in `watchRowCards.test.tsx`, `watchStore.test.ts`

### Task 4: Loading and missing-data rows
**Files:** Modify `components/RowSkeleton.tsx` (optional poster size), `ZombieRow` in `index.tsx`

### Task 5: Verify
Typecheck, full jest, every state in the running app in dark and light, then the four project docs.
