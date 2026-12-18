# Glix API (Django REST Framework)

The repo root's `AGENTS.md` applies here too.

## Commands (run in `backend/`)

- Tests: `venv/Scripts/python.exe -m pytest` (Windows; `venv/bin/python` elsewhere). The test database is reused: after a model change run once with `--create-db`, or about 50 unrelated tests fail on the old schema.
- After any change to `core/models.py`: `venv/Scripts/python.exe manage.py makemigrations`, and commit the migration.

## Where things go

- TMDB is called only from `core/services.py`, never from a view, serializer or task.
- New list endpoints paginate with `StandardResultsPagination` (`core/pagination.py`).
- Cache keys live in `core/cache_keys.py`. A new write path must clear every key it affects.
- Background work: `core/tasks.py` (Celery + Redis).
- Tests: `core/tests/`.

## Traps

- **Older app builds call the same endpoints.** New parameters are optional, and without them the response stays exactly as it is today.
- **Days belong to the viewer, not to UTC.** The app sends `X-Timezone`; use `core/request_zone.py`. Without the header, keep UTC.
- Some relations (`WatchState`, `CommentLike`) use the row's existence as the flag; don't add a boolean. Comments are soft-deleted, never removed.
- Watch for a query inside a loop: use `select_related` / `prefetch_related`.
