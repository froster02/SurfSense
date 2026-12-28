# Start here: guide for any LLM or person new to this project

Read this file, then `AGENTS.md` (code rules), then the top of `PROGRESS.md` (what is happening now). Open other docs only when the task needs them.

## What this is

froster02's independent copy of SurfSense: a private desktop app that answers questions from your own documents, with citations. It runs on your machine. On top of it, this project adds **Trackers**, one panel that brings the owner's study, coding, health and spending trackers together.

GitHub keeps the fork link for history only. Every branch and PR belongs to `froster02/SurfSense` and targets `main`. Never send this work to MODSetter or ask upstream to merge it. Keep Apache-2.0 and the original notices. `README.md` and its translations still carry the original project's text, so its download links do not contain Trackers.

## CURRENT HANDOFF

Updated 2026-12-28. Check GitHub before relying on any state here.

- **Restart here.** Codex reviewed PR #25 and PR #26 on 2026-12-28 and named five faults, then a sixth in #26: two tabs downloading at once. All six are fixed and pushed; both PRs stay drafts and wait for Codex's re-review. The keyboard focus fix for the tracker pages is a separate draft on top of #26, branch `claude/project-thread-ua6sxs`, PR #27. Codex found its dropdown test failing on macOS; the test is fixed and passes there and on Linux, and waits for the re-review. Read the four top entries of `PROGRESS.md`, then the review on GitHub if there is a newer one. Start nothing new before it is accepted.
- **Branch order, bottom to top.** #18, #19 `feature/frostos-01-baseline`, #20 `feature/frostos-02-mac-docker`, #21 `feature/frostos-03-github-sign-in`, #22 `feature/frostos-04-offline-recovery`, #23 `claude/project-thread-uwersl`, #24 `claude/project-thread-uwersl-exercises`, #25 `claude/project-thread-3ao7lp`, #26 `claude/project-thread-3ao7lp-shared-ui`, then `claude/project-thread-ua6sxs` (tracker keyboard focus). Exercise fixes go in #25 and are then merged into #26. Push normally, never by force.
- **Check these again.** Exercises: `python -m pytest tests/unit/exercises`. Offline copy: `pnpm exec vitest run --project desktop src/features/offline`, then the Docker-mode build and `surfsense_local/acceptance`, where `offline-download.test.ts` holds the two-tab downloads and the Settings panel. Tracker keyboard focus: `pnpm exec vitest run --project desktop src/features/trackers/refresh-focus.test.tsx`, then `node --test tracker-focus.test.ts` in `surfsense_local/acceptance` on the same build. An arrow does not change a closed dropdown on macOS, so the test types the option's first letter. The full commands are under Verify.

- **Goal.** Replace the four source apps through 20 ordered draft PRs. Read `docs/proposals/frostos/README.md` first. Claude implements, Codex reviews, the owner approves merges. On 2026-12-27 Codex ran out of tokens and the owner asked Claude to take over its open tasks.
- **Approved by Codex, not merged.** Item 01, baseline and inventory: PR #19, branch `feature/frostos-01-baseline`, stacked on #18. Item 02, PostgreSQL and encrypted backups: PR #20, branch `feature/frostos-02-mac-docker`, stacked on #19. Item 03, sign-in with one GitHub account and proof of ownership: PR #21, branch `feature/frostos-03-github-sign-in`, stacked on #20; it still needs the owner's GitHub OAuth app and a try against GitHub itself. Keep all three open.
- **Item 02 still needs the owner's devices.** Build and run the app image on the Mac, connect Google Drive, set up Tailscale, and test sleep and an iPhone on mobile data. The steps are in `docs/architecture/frostos-stack.md`. Offline launch and edits belong to items 04, 05 and 07 to 10.
- **Decided.** PostgreSQL holds only migrated trackers (ADR 0098). The amd64 image runs emulated on the Mac, after a smoke test. Study comes from Brave on the Mac and Supabase only. GitHub sign-in replaces the Docker password in FrostOS, with no way round it (ADR 0099). Other installs keep the password. Open decisions are listed in the FrostOS document.
- **Item 04 in re-review.** The encrypted offline copy, proved on its own page with invented records: PR #22, branch `feature/frostos-04-offline-recovery`, stacked on item 03 (ADR 0100). Codex's four findings are fixed. It needs the device check in `docs/architecture/offline-copy.md` on the owner's iPhone and Mac before anyone calls it ready.
- **Item 05 in review.** The sync engine, rehearsed with invented notes on the same page: branch `claude/project-thread-uwersl`, stacked on item 04 (ADR 0101). It writes only its own file, `sync/rehearsal.db`. No tracker uses it.
- **Exercises in review.** Suggestions for what the owner types, with a 3D view, on the Gym page: branch `claude/project-thread-uwersl-exercises`, stacked on item 05 (ADR 0102). It is not a roadmap item and touches no tracker record.
- **Items 04, 05 and exercises reviewed by Claude in Codex's place.** The fixes are on branch `claude/project-thread-3ao7lp`, stacked on the exercises. `PROGRESS.md` lists the findings. This is not Codex's approval. Codex then reviewed it: the eight fixes hold, and two more exercise faults are fixed there.
- **Item 06 in review.** The owner let it start on Claude's review. One search and filter bar for tracker lists, and Settings › Access › Offline copy on this device, with readiness, Sync now, conflict review per field and refused edits: branch `claude/project-thread-3ao7lp-shared-ui`, stacked on the review fixes. Invented notes only. Codex's three findings (stale conflict choice, readiness of an open panel, time of expiry) are fixed.
- **Next.** Item 07, only after the owner or Codex accepts item 06, and only after the iPhone check in `docs/architecture/offline-copy.md` for any record kept in a browser. Before a tracker uses the sync (item 08): a way for a device to join a recovered store, and room for long notes.
- **Do not.** Merge, deploy, migrate, retire a source app or touch the owner's instance on port 4929 without explicit approval.

## Where things are

| Need | Look in |
|---|---|
| App map: processes, storage, offline rules | `docs/architecture/overview.md` |
| Local app: API and workers (FastAPI, SQLite) | `surfsense_local/backend/` |
| Local app: interface (React, Vite) | `surfsense_local/frontend/` |
| Desktop shell (Electron) | `surfsense_local/electron/` |
| Trackers interface | `surfsense_local/frontend/src/features/trackers/`: `tracker-page.tsx` (header, which page), `use-viewing.ts` (how long a read may be shown), `use-tracker-source.ts` (fetching, polling, clearing), `tracker-readings.ts` (typed replies), `tracker-sources.ts` (sources and pages), one folder per page (`overview/`, `study/`, `leetcode/`, `health/`, `gym/`, `expenses/`), `charts/`, `connection/`. Wired in `features/dashboard/dashboard-page.tsx` |
| Docker sign-in and the lock after a 401 | `surfsense_local/frontend/src/features/access/`, `docs/architecture/docker-access.md` |
| Trackers API | `surfsense_local/backend/modules/trackers/`: `routes.py`, `accounts.py` (encrypted accounts), `reading.py` (the one authorized read), `sync.py` (each source's requests), `signin.py` (OAuth), `spending.py` (totals), `links.py` (trackers without an API) |
| Calendar availability | See ADR 0097 and `docs/architecture/calendar.md`. In `planner/schedule.ts`, undefined means routine only, null blocks scheduling and an array means complete coverage. Never treat an error as an empty list. |
| Daily plan | `planner/schedule.ts` is deterministic. `manual.ts` persists only manual tasks via `modules/personal_intelligence/daily_tasks.py`. Never persist tracker suggestions. See the personal intelligence architecture for the draft lifecycle. |
| Weekly routine | Backend `modules/personal_intelligence/routine.py`, frontend `features/personal-intelligence/planner/`. Keep India minutes, explicit save and revision checks. |
| Today briefing, increment B | `surfsense_local/frontend/src/features/personal-intelligence/today/`. Keep composition pure, use authorized per-source facts and preserve the expense opt-in. The tracker sidebar and mobile selector share `tracker-sources.ts`. See `docs/architecture/personal-intelligence.md`. |
| Personal intelligence: facts from the trackers, off by default | `surfsense_local/backend/modules/personal_intelligence/`: `policy.py` (what is allowed), `current_facts.py` (a read under a permission), `facts.py` (the closed list), `sources/` (one file per tracker), `routes.py`. Interface in `surfsense_local/frontend/src/features/personal-intelligence/`. Behaviour in `docs/architecture/personal-intelligence.md`, reasons in ADR 0096 |
| How Trackers behaves, setup, known gaps | `docs/architecture/trackers.md` |
| Sign-in with one GitHub account, tracker ownership | `surfsense_local/headless/access/`, `surfsense_local/backend/modules/trackers/ownership.py`, `docs/architecture/docker-access.md` |
| Encrypted offline copy, device key, the check page | `surfsense_local/frontend/src/features/offline/`, `surfsense_local/headless/access/device-key.ts`, `docs/architecture/offline-copy.md` |
| Offline sync: operations, merging, conflicts, the rehearsal store | `surfsense_local/backend/modules/sync/`, `surfsense_local/frontend/src/features/offline/sync/`, `docs/architecture/offline-sync.md`. What the app shows of it: `features/offline/device/` |
| Exercise suggestions and the 3D view on the Gym page | `surfsense_local/backend/modules/exercises/`, `surfsense_local/frontend/src/features/exercises/`, `scripts/refresh_exercises.py`, `docs/architecture/exercises.md` |
| PostgreSQL, encrypted backups, recovery, Tailscale | `docker/frostos/`, `docs/architecture/frostos-stack.md` |
| Replacing the four source apps: inventory, pins, retirement check | `docs/proposals/frostos/README.md`, `scripts/check_parity.py` |
| Why past choices were made | `docs/adr/` |
| Website, not the app | `www/` |
| Original project's servers, not the app's API | root `backend/` |

For intelligence reads, preserve the grant checks after the account lock and token refresh, and the final authorization check after fact calculation. Run the lifecycle regressions in `tests/unit/personal_intelligence/test_lifecycle.py` when changing these paths.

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
- **Accuracy.** Missing values stay unknown, never zero. Money is integer paise (100 paise = ₹1) and is divided once, in `expenses/money.ts`. Days follow India time through `india-time.ts`; never parse a date-only value with the browser's zone.
- **What was read expires with the look.** Going to the chat, hiding the tab, midnight in India and a change of network access end it, and nothing from before may render until the source answers again. Switching tracker pages preserves the original one-minute poll deadline. Key anything typed for an account by the feed's `account`. Never show a value because it was right a moment ago.
- **The lock covers everything private.** In Docker, a new dialog, toast or app-wide reader belongs inside `AccessGate` in `App.tsx`, and private requests go through `lib/api.ts`, which reports a 401.
- **Facts need their own permission.** Reading a tracker for anything but its own page goes through `current_facts`, never around it: off by default, per tracker, per connected account, and only published if the very same grant still stands after the read. Never pass a tracker's value to a model, chat, search, a job, a log or a file. ADR 0096 allows local facts only; cloud summaries, background work, calendars and writes each need a new ADR and the owner's approval.
- **Browser storage.** Tracker values stay in memory. Only the choice to hide amounts is stored. The offline copy holds invented records until a tracker's own item moves it there; nothing is ever stored readable.
- **No invented insight.** Priorities and facts are fixed rules. Do not add scores, targets, medical claims or AI labels without a source that provides them.
- **One write only.** An explicitly confirmed gym session is the only tracker write. Require the current Health `connection` at review and at save. It calls the `health_append_gym` database function, which comes from the separate Sentry Health repository. Do not replace it with a read and rewrite of the whole check-in, which can lose data.
- **Health and sleep.** Show seven dates of steps and sleep with source freshness while keeping gym totals on the Monday week. See docs/architecture/trackers.md for the private include_details contract.
- **Supabase.** Name the `public` schema in every data request. A project can expose another schema first, and the request then returns 404.

## Verify

Run what your change touches and record any suite you skipped.

```bash
# frontend, with the pinned pnpm
cd surfsense_local/frontend
pnpm translations && pnpm translations:verify && pnpm build
pnpm exec vitest run --project desktop --tags-filter '!docker' src/features/trackers src/features/personal-intelligence src/features/settings src/features/dashboard
pnpm exec vitest run --project docker src/features/trackers
pnpm exec vitest run --project docker --tags-filter docker src/App.test.tsx src/features/access src/features/personal-intelligence src/features/dashboard

# backend, Python 3.12 and the project environment
cd surfsense_local/backend
python -m pytest tests/unit/trackers tests/unit/personal_intelligence tests/unit/sync tests/unit/exercises
ruff check modules/trackers modules/personal_intelligence tests/unit/trackers tests/unit/personal_intelligence
ruff format --check modules/trackers modules/personal_intelligence tests/unit/trackers tests/unit/personal_intelligence

# the offline copy, its sync and the tracker pages' keyboard focus in Chromium, on the frontend built in Docker mode (docs/architecture/offline-copy.md)
(cd surfsense_local/acceptance && pnpm install && pnpm test)

# docs and the FrostOS inventory, from the repository root
python3 scripts/check_docs.py
python3 -m unittest discover -s scripts -p test_check_parity.py && python3 scripts/check_parity.py

# backups and restore; the second needs Docker
(cd docker/frostos/backup && python3 -m unittest discover -s tests -t .)
python3 docker/frostos/test_isolation.py && python3 docker/frostos/test_owner_only.py
docker/frostos/frostos.sh build backup && python3 docker/frostos/test_stack.py
```

A new or changed interface text needs all nine other catalogs; `node scripts/check_translations.mjs` from the root checks them. Run one full Vitest suite at a time: several at once overload the machine and tests time out.

Use invented records and mocked HTTP in tests. Tracker fixtures come from `tests/unit/trackers/detail_contract.json`, the real routes' output for invented sources; `tracker-page-harness.tsx` serves it to the page tests. After an intended API change, rewrite it with `UPDATE_TRACKER_CONTRACT=1 python -m pytest tests/unit/trackers/test_detail_contract.py` and review the diff. The facts have their own, `tests/unit/personal_intelligence/facts_contract.json`, rewritten the same way from `test_facts.py`. Set `STUDY_SPRINT_INDEX` to a copy of google-ae-sprint's `index.html` to run the catalogue check too. Commands for the other parts of the repository are in `AGENTS.md`.

## Run it locally

`SURFSENSE_LOCAL_DATA_DIR=<dir> node surfsense_local/headless/main.ts` runs the app on a checkout; `surfsense_local/headless/` and `docs/architecture/overview.md` give the other settings. One process per data directory. The owner's own instance uses port 4929 and private data: do not stop it, reset it or point a test build at its data directory. For a visual check, use an empty data directory, another loopback port and the invented sources in `tests/unit/trackers/synthetic_sources.py`.

## Milestones

Done: tracker connections, gym logging, the four detail endpoints (PRs #8 to #11), native navigation (PR #7), native tracker pages (PR #12).

In review: #13 through #18 and FrostOS item 01, the inventory. Keep each draft separate until the owner approves merging.

Today, routine and local daily planning are in stacked drafts. For Calendar see ADR 0097 and docs/architecture/calendar.md. Only foreground primary FreeBusy reads are allowed. AI, publishing and background work remain separate. Also open: writing back to the trackers, encrypted offline cache, exercise-level gym log. The pages were kept free of scaffolding for them.
