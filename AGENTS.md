# Glix: guide for coding agents

Applies to every request in this repo, for any agent (Codex, Claude Code or other). `CLAUDE.md` imports this file and adds only what is specific to Claude Code. Change a shared rule here, never in two places.

Glix is a TV and movie tracking app: a Django REST API in `backend/` and an Expo / React Native app in `client-mobile/`. Each folder has its own `AGENTS.md` with commands and traps; read it before working there.

## 1. How to work

For every request, open your reply with one line: how you read the request and the check that will prove it done, e.g. `Reading: <assumption> → verify: <check>`.

1. **Think before coding.** State assumptions. If a request has more than one reading, ask instead of guessing.
2. **Simplicity first.** The minimum code that solves the request. No speculative features, options or abstractions.
3. **Surgical changes.** Touch only what the request needs. Don't reformat, rename or "improve" neighbouring code. Remove only what your own change orphaned; mention other dead code, don't delete it.
4. **Goal-driven.** Turn the task into a check that can fail (a test that reproduces the bug, a typecheck, a render test), then make it pass. For multi-step work, list `step → verify: check` before starting.

**Isolation.** A change must not alter behaviour outside the case it targets. Before editing a shared function or component, search every caller in `client-mobile/` and `backend/` and confirm each still works; run the affected tests before and after.

**Bug fixes: check three times.** A fix must never break something that works.
1. Confirm the diagnosis against the actual code and data flow. If it changes, say so before coding.
2. List everything the change touches and check each: callers and screens; older app builds on the same endpoint (new inputs are optional, with today's behaviour as the fallback); caches and persisted state; time zones and locales.
3. Prove it: a test that fails before the fix and passes after, then the full suites.

If any doubt is left, stop and ask.

**New features and visible redesigns** start with the idea, not the code: offer 2–3 directions, agree on one, save the spec in `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, then a plan in `docs/superpowers/plans/`. Skip this for bug fixes and one-line tweaks.

## 2. Read first

`WATCHTRACKER_AI_PLAYBOOK/AI_RULES.md` is binding: locked stack, design system, naming and repository rules. Read it once per session.

State of the project lives in four files at the repo root. They are long (`AUDIT.md` is 600 KB), so read the newest dated entries at the top, then search for the area you are changing. Where a document and the code disagree, the code is right: fix the document.

| File | What it holds |
| --- | --- |
| `context.md` | architecture, files, endpoints |
| `ROADMAP.md` | what is done and what is planned |
| `PROJECT_STATUS.md` | current phase and history |
| `AUDIT.md` | known bugs and what was verified |

`DESIGN.md` is the product and visual guide.

## 3. Hard limits

- **Stack and design system are locked.** No new dependency, library swap or upgrade without the user's yes.
- **Ask before anything that leaves this computer:** `git push`, pull requests, merges, deployments, EAS builds and `eas update`.
- **"Commit and push" means `main`** (the user's rule, 2026-12-30): it is the live branch, and a push deploys the API. Run every check first, never force-push. Commit and push only when the user's request includes it.
- **Secrets:** never print, copy or commit `.env` files, tokens or keys.
- **API contracts:** a changed response shape needs every screen that reads it changed in the same pass, and must keep older app builds working.

## 4. Done means

1. The check you named was run and passed; say which commands you ran and what they printed. App: `npm run typecheck` and `npx jest` in `client-mobile/`. API: `venv/Scripts/python.exe -m pytest` in `backend/`. If something was not checked (a real phone, for example), say so.
2. Read your own diff: every changed line traces to the request.
3. After any code change, add the same dated entry, `## YYYY-MM-DD — <title>`, at the top of all four files in section 2: what changed, files, checks, what is still unverified.
4. `.gitignore` ignores `*.md`, so commit documents with `git add -f`.

## 5. Skills

Detailed playbooks are plain Markdown at `.claude/skills/<name>/SKILL.md` and `client-mobile/.claude/skills/<name>/SKILL.md`. If your tool has no skill command, open the file and follow it. They are not all in git; if one is missing, the rules here are enough.

| Task | Skill |
| --- | --- |
| Every request | `karpathy-guidelines` (section 1 is its summary) |
| Screens, cards, lists | `mobile-design-rubenglez`, `client-mobile` → `ui-ux-pro-max`, `apple-design` |
| UX review of a flow | `mobile-app-ux-auditor` |
| Visual direction, tokens, brand | `client-mobile` → `design-system`, `brand`; `design-taste-frontend` |
| Django views, database, Celery | `django-patterns`, `django-celery`, `django-perf-review`, `n-plus-one-prevention` (installed per user: `~/.agents/skills/`) |
| Sign-in, permissions, data access | `django-security`, `django-access-review` (same place) |

Load what fits the task, not everything. Any change a user can see needs at least one design skill.
