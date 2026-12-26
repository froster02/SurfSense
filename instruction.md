# Working on this independent SurfSense project

The owner maintains froster02/SurfSense as an independent personal project. GitHub keeps the fork relationship to preserve history. Every branch and pull request belongs here and targets main. Never submit this work to MODSetter or ask upstream to merge it. Preserve Apache-2.0 and the original notices.

## Start here

Read AGENTS.md, this file and PROGRESS.md. Check git status and confirm origin before publishing. Keep unrelated changes intact. Log work and actual test results in PROGRESS.md. Use a feature branch. Push reviewed changes and open or update a PR against froster02/SurfSense only. Do not merge, deploy, change production data or apply a live migration without the owner's explicit approval.

## Trackers

The app runs from surfsense_local. frontend/src/features/dashboard/dashboard-page.tsx opens frontend/src/features/trackers/trackers-dialog.tsx. The local API registers backend/modules/trackers/routes.py. Read sync.py, signin.py and spending.py before changing data handling. The separate root backend/ is not the local app.

This is a single-owner workspace. All workspaces in one installation share encrypted tracker connections. Never expose an unauthenticated instance or connect other people's accounts. Keep tokens, OAuth URLs, real records, private exports and screenshots out of git, tests, issue text and logs. Only aggregate counts go to the panel. Never supply health or financial data to AI or document indexing.

Study Sprint owns dossier progress. LeetcodeAgain owns review stages and history. Sentry Health owns workouts and readings. Expense Filer owns transactions and rules. Missing values stay unknown. Keep quantities in integer paise and use India time. The panel reads each source independently. Only explicit gym confirmation can write tracker data. The health_append_gym RPC is in the Sentry Health companion PR. Do not replace it with a read-modify-write of the whole check-in.

## Verification

Use the pinned frontend package manager. Run pnpm translations, pnpm translations:verify and pnpm build in surfsense_local/frontend. Run pnpm exec vitest run --project desktop --tags-filter '!docker' src/features/trackers src/features/dashboard and pnpm exec vitest run --project docker src/features/trackers. The Docker-only dashboard tests require --project docker --tags-filter docker.

In surfsense_local/backend use Python 3.12 and the project environment. Run python -m pytest tests/unit/trackers, ruff check modules/trackers tests/unit/trackers and ruff format --check modules/trackers tests/unit/trackers. The focused tests can also run with --noconftest in a minimal environment. Use synthetic fixtures and mocked HTTP. Run python3 scripts/check_docs.py from the root. Record any skipped suites.
