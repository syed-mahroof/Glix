# Glix — Claude Code guide

@AGENTS.md

Everything above is shared with other agents and binding here too. This file adds only what is specific to Claude Code.

## 1. Core skill: karpathy-guidelines (mandatory, every request, first)

`karpathy-guidelines` (`.claude/skills/karpathy-guidelines/SKILL.md`) is the center of how work is done here. Every other skill sits on top of it.

- **Load it first, every request.** Call the Skill tool with `karpathy-guidelines` before any other skill and before reading, editing or running anything. Do this again for each new request in a long session, and again after a context compaction. The summary in `AGENTS.md` is not a substitute for loading the skill.
- **Say so.** The opening line takes this form: `Karpathy: <assumption/reading> → verify: <check> · skills: brainstorming, mobile-design`.
- **Gate before "done".** Check the diff against its four rules, and report any rule you could not meet.

## 2. Then pick the task skills

After karpathy-guidelines is loaded, add these when the task matches (they never replace it):

| Task | Skills |
| --- | --- |
| Bug, failing test, unexpected behaviour | `superpowers:systematic-debugging`, `superpowers:test-driven-development` |
| New feature, behaviour change, any creative or design idea | `superpowers:brainstorming` (always first), `superpowers:writing-plans` for multi-step work |
| Mobile UI: screens, cards, lists | `mobile-design` (rubenglez), `client-mobile:ui-ux-pro-max`, `apple-design` (springs, materials, gestures) |
| Motion, gestures, sheets, haptics | `animate-expo`, `gestures`, `apple-design` |
| UX review of a flow | `mobile-app-ux-auditor` |
| Visual direction, tokens, brand | `client-mobile:design-system`, `client-mobile:brand`, `design-taste-frontend` |
| Stress-testing a screen with worst-case data | `break-ui` |
| Django views, ORM, Celery | `django-patterns`, `django-celery`, `django-perf-review`, `n-plus-one-prevention` |
| Auth, permissions, data access | `django-security`, `django-access-review`, `security-review` |
| Before saying "done" | `superpowers:verification-before-completion` |
| Reviewing a change | `code-review`, `ponytail-review` |

- **Pick before you start.** Scan the table and the installed skill list, load every skill that fits with the Skill tool, and name them in the opening line.
- **Brainstorm before building.** Any new feature, redesign or "make it look/feel better" request goes through `superpowers:brainstorming` first.
- **Follow the skill, don't just load it.** Do its steps, checklists and verification, not a summary from memory.
- **Fit, not volume.** Don't stack skills that don't apply. If no listed skill fits, check the installed list before assuming none exists.

## 3. Who does what: Opus decides, Sonnet builds, Haiku searches

The main session runs on Opus 5.5 and owns every decision: brainstorming, architecture, plans, root-cause debugging, reviews and the "done" gate. It hands off only work that needs no judgment:

- **Search → `haiku-searcher`** (Agent tool, Haiku 5.5): finding files, symbols, every caller of a function, config values. Use it for wide sweeps; a single known file or one grep stays in the main session.
- **Building → `sonnet-builder`** (Agent tool, Sonnet 5.5): carrying out a plan Opus already wrote, with exact files, edits and checks. Give it the whole plan in the prompt; it stops and reports instead of redesigning.
- **Opus checks the result.** Read the builder's diff and check output before reporting; a subagent's report is not proof. Small edits (a few lines) are faster done directly than handed off.
