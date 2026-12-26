# Start here: guide for any LLM or person new to this project

Read this file, then `AGENTS.md` (code rules), then the top of `PROGRESS.md` (what is happening now). Open other docs only when the task needs them.

## What this is

froster02's independent copy of SurfSense: a private desktop app that answers questions from your own documents, with citations. It runs on your machine. On top of it, this project adds **Trackers**, one panel that brings the owner's study, coding, health and spending trackers together.

GitHub keeps the fork link for history only. Every branch and PR belongs to `froster02/SurfSense` and targets `main`. Never send this work to MODSetter or ask upstream to merge it. Keep Apache-2.0 and the original notices. `README.md` and its translations still carry the original project's text, so its download links do not contain Trackers.

## Where things are

| Need | Look in |
|---|---|
| App map: processes, storage, offline rules | `docs/architecture/overview.md` |
| Local app: API and workers (FastAPI, SQLite) | `surfsense_local/backend/` |
| Local app: interface (React, Vite) | `surfsense_local/frontend/` |
| Desktop shell (Electron) | `surfsense_local/electron/` |
| Trackers interface | `surfsense_local/frontend/src/features/trackers/`: `tracker-page.tsx` (pages), `tracker-card.tsx`, `gym-week.tsx`, `tracker-nav.tsx` (sidebar group), `tracker-sources.ts` (sources and pages). Wired in `features/dashboard/dashboard-page.tsx` and `left-sidebar.tsx` |
| Trackers API | `surfsense_local/backend/modules/trackers/`: `routes.py`, `sync.py` (reads), `signin.py` (OAuth), `spending.py` (totals), `links.py` (trackers without an API) |
| How Trackers behaves, setup, known gaps | `docs/architecture/trackers.md` |
| Why past choices were made | `docs/adr/` |
| Website, not the app | `www/` |
| Original project's servers, not the app's API | root `backend/` |

## How to work

1. **Start.** Run `git status`, confirm `origin` is `froster02/SurfSense`, and check open PRs so two sessions do not edit the same files. Leave unrelated changes alone.
2. **Branch** from the latest `main`. One goal per branch.
3. **Build small.** Follow the ponytail idea: question whether code is needed, reuse what is here, then the standard library or platform, then an installed dependency, and only then write the least new code. Never trim validation, security, error handling, accessibility or tests to get there.
4. **Report short.** Follow the caveman idea: drop filler, keep every fact, number, path, command, error and warning exact. This is for replies. Docs, commits and PRs stay in normal sentences.
5. **Log.** Update `PROGRESS.md` in the same PR as the work, by the rules at its top.
6. **Publish.** Commit, push the feature branch and open or update a draft PR without waiting to be asked. Use the PR template and list the checks that ran.
7. **Stop for approval.** Merging, deploying, publishing a build, changing production data and applying a live migration each need the owner's explicit yes.

Caveman and ponytail are optional agent skills. Load them if your tool has them. If not, steps 3 and 4 are enough. Do not copy skills into this repository.

Update this file when the layout, the rules or the way to verify changes. Put status and results in `PROGRESS.md`, not here.

## Tracker rules

- **Study dossier.** Expose topic progress for the 50 questions in nine Study Sprint patterns. IDs are positions in the source page, so run the catalogue check in docs/architecture/trackers.md after the source changes.
- **Privacy.** This repository is public. Keep tokens, OAuth URLs, project keys, real records, private exports, personal links and screenshots out of git, tests, issues, PRs and logs. Never supply health or financial data to AI or document indexing. Default summaries stay aggregate-only, apart from this week's workouts. A private include_details request adds only the fields listed in docs/architecture/trackers.md.
- **Single owner.** All workspaces in one installation share the encrypted tracker connections. Never expose an unauthenticated instance or connect another person's account.
- **Expense analytics.** Group account spending by category, day, week and month, using the ordered merchant rules from Expense Filer a4b446c. See docs/architecture/trackers.md for the private include_details contract.
- **The sources own the data.** Study Sprint owns dossier progress, LeetcodeAgain owns review stages and history, Sentry Health owns workouts and readings, and Expense Filer owns transactions and rules. The panel reads each one independently.
- **LeetCode.** Request include_details=true only for the private queue. Leave out problems tagged as a friend's. See docs/architecture/trackers.md for allowed fields.
- **Accuracy.** Missing values stay unknown, never zero. Money is integer paise. Days follow India time.
- **One write only.** An explicitly confirmed gym session is the only tracker write. It calls the `health_append_gym` database function, which comes from the separate Sentry Health repository. Do not replace it with a read and rewrite of the whole check-in, which can lose data.
- **Health and sleep.** Show seven dates of steps and sleep with source freshness while keeping gym totals on the Monday week. See docs/architecture/trackers.md for the private include_details contract.
- **Supabase.** Name the `public` schema in every data request. A project can expose another schema first, and the request then returns 404.

## Verify

Run what your change touches and record any suite you skipped.

```bash
# frontend, with the pinned pnpm
cd surfsense_local/frontend
pnpm translations && pnpm translations:verify && pnpm build
pnpm exec vitest run --project desktop --tags-filter '!docker' src/features/trackers src/features/dashboard
pnpm exec vitest run --project docker src/features/trackers
pnpm exec vitest run --project docker --tags-filter docker src/features/dashboard

# backend, Python 3.12 and the project environment
cd surfsense_local/backend
python -m pytest tests/unit/trackers      # add --noconftest in a minimal environment
ruff check modules/trackers tests/unit/trackers
ruff format --check modules/trackers tests/unit/trackers

# docs, from the repository root
python3 scripts/check_docs.py
```

Use invented records and mocked HTTP in tests. Tracker fixtures must match the real response, `{status, updated, values}`, with the week's workouts in `values.gym`; `test_routes.py` pins it. Commands for the other parts of the repository are in `AGENTS.md`.
