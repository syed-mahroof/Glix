# Theater watches + copy to list — design

Date: 2026-12-01. Approved approach: "Dated theater log" (option 1 of the 2026-11-30 brainstorm), with the user's refinements.

## Intent

The user tracks the films they see in cinemas by hand-making a "Movies 2026" list. They want a built-in, always-there **Theater watches** log with per-year analytics (language, genre, format, month) and posters, plus a way to copy items between lists.

## Goals

- Log a theater visit from the movie page's Add to list sheet in one or two taps.
- **Date is optional** (can be added later). **Format is optional**: one screen (IMAX, PXL, 4DX, Dolby Cinema, ScreenX) plus an independent 3D toggle, so IMAX 3D, PXL 3D, 4DX 3D and plain 3D all work.
- A film can be logged more than once (repeat visits).
- Logging a visit marks the movie watched (same F()-safe runtime accounting as the watch toggle). Deleting a visit never un-watches.
- A pinned Theater watches card on My Lists; a dedicated screen with year pills, stats and a poster diary grouped by month.
- "Your big screen year" card in Year in Review linking to that screen.
- Copy one or many items from a list to other lists, or (movies) into Theater watches.

## Non-goals

- Cinema name, seat, price, companions.
- Move (copy then remove) and bulk delete in select mode.
- Changing the Year in Review backend payload or the `/lists/` response shape.

## Data

`TheaterVisit(user, movie→MovieCache, watched_on: date|null, screen: ''|imax|pxl|4dx|dolby|screenx, is_3d: bool, created_at)`, indexed on `(user, watched_on)` and `(user, movie)`.

Year of a visit = `watched_on.year`, else `created_at.year` (the year it was logged). Undated visits show in a "Date not set" group and are excluded from month/weekday stats.

## API (`/api/v1/theater/…`, `core/theater_views.py`)

- `GET theater/?year=2026|all` → `{year, available_years, visits[], stats}`; `?movie=<tmdb_id>` → `{visits[]}` only. Not paginated: a user's own visits are small (tens per year) and stats need the full set; one query with `select_related` + `only()`.
- `POST theater/` `{movie_id, watched_on?, screen?, is_3d?}`; release gate same as the watch toggle; `watched_on` cannot be in the future.
- `PATCH/DELETE theater/<id>/` owner-only.
- `POST lists/items/copy/` `{items:[{media_type,tmdb_id}], list_ids:[…], to_theater?:bool}` → bulk insert with conflict skip; theater copy adds one undated visit per movie that has none yet.

## Client

- `listsStore` gains theater state (`theaterByYear`, `movieVisits`) and actions; theater summaries persist with the lists (small JSON) so the pinned card paints instantly.
- `components/TheaterVisitForm.tsx` (date chips + inline month calendar + format chips + 3D toggle) shared by the Add to list sheet and the edit sheet.
- `app/lists/theater.tsx`: FlashList with typed rows (section header / 3-poster row) for recycling.
- `app/lists/[id].tsx`: long-press enters select mode; bottom bar Copy to…; `components/CopyToListSheet.tsx`.

## Calls made by the builder (user can override)

- Format list: IMAX, PXL, 4DX, Dolby Cinema, ScreenX + 3D. EPIQ/Insignia etc. not included.
- Unreleased movies cannot be logged (same rule as marking watched).
- No server cache on the theater endpoint (single indexed query, small rows).
