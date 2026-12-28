---
status: in-progress
code:
  - scripts/check_parity.py
  - docker/frostos/
  - surfsense_local/frontend/src/features/offline/
  - surfsense_local/backend/modules/sync/
  - surfsense_local/backend/modules/study/
  - surfsense_local/backend/modules/trackers/
  - surfsense_local/backend/modules/personal_intelligence/
  - surfsense_local/frontend/src/features/trackers/
  - surfsense_local/frontend/src/features/personal-intelligence/
---

# Replacing the four trackers

FrostOS moves the owner's study, coding, health and spending trackers into this app, one at a time, until each source app can be retired without losing a feature or a record. The owner approved the sequence of 20 draft pull requests on 2026-12-27. This folder holds the first one: what exists, what replaces it and what still blocks retirement.

The source app stays authoritative for a tracker until that tracker passes every check here and the owner approves the switch. Nothing in this folder approves a merge, deployment, migration or retirement.

## Inventory

[`inventory.csv`](inventory.csv) has one row per source behaviour: screens, workflows, shortcuts, stored data, exports, jobs, integrations, calculation rules and open questions.

| Column | Meaning |
|---|---|
| `source`, `revision` | The source app and the exact commit that was read |
| `feature`, `kind`, `behaviour` | What the source does |
| `evidence` | Path and line in the source at that commit |
| `owner` | The system responsible for it until the switch |
| `destination` | The replacement screen or service, and the roadmap item that delivers it |
| `test` | For a `gap`, what the test must prove. Otherwise the test files in this repository |
| `status` | `gap`, `mapped` or `verified` |

- `gap`: this app does not do it yet, or the question is open.
- `mapped`: this app shows or does part of it today, still using the source app's data. The named tests cover that part only.
- `verified`: this app does all of it from its own storage, with the source disconnected, and the owner's private comparison found no unexplained difference.

No row is `verified` yet, so no tracker can retire.

```bash
python3 scripts/check_parity.py                  # every row is complete, and its tests exist
python3 scripts/check_parity.py --retire study   # what still blocks this tracker
python3 -m unittest discover -s scripts -p test_check_parity.py
```

A pull request that delivers a behaviour changes its row in the same pull request. A behaviour found later becomes a new row. A changed source revision means reading the difference before moving the pin.

## Source pins

Each was the head of the source's main branch on 2026-12-27.

| Source | Repository | Commit |
|---|---|---|
| Study | [google-ae-sprint](https://github.com/froster02/google-ae-sprint) | `9a02590a576d906e70804724bdda542ca579f58f` |
| LeetCode | [LeetcodeAgain](https://github.com/froster02/LeetcodeAgain) | `380231bd8560004beb2e479844ea301c6f9bfa7c` |
| Health and Gym | [sentry-health](https://github.com/froster02/sentry-health) | `e6013ce057751e389f5d9d20c1194b1af3788b82` |
| Expenses | [expense-filer](https://github.com/froster02/expense-filer) | `a4b446c1355abafbb85329a61327bcccca9e8795` |

The pins describe code, not deployments. Live schemas, row counts, hosting and browser data are checked in the roadmap item that migrates them.

## Baseline in this app

The target branch is `main`, at `727292e6` when this was written. Six open drafts are stacked on it, and the replacement work builds on the last one.

| Order | Pull request | Head | Adds |
|---|---|---|---|
| 1 | [#13](https://github.com/froster02/SurfSense/pull/13) | `d1d73132` | Permission and local facts |
| 2 | [#14](https://github.com/froster02/SurfSense/pull/14) | `bb0a6bf7` | Today briefing |
| 3 | [#15](https://github.com/froster02/SurfSense/pull/15) | `1da4a9a6` | Weekly routine |
| 4 | [#16](https://github.com/froster02/SurfSense/pull/16) | `a2e3b34c` | Daily planner |
| 5 | [#17](https://github.com/froster02/SurfSense/pull/17) | `d6859c26` | Calendar availability API |
| 6 | [#18](https://github.com/froster02/SurfSense/pull/18) | `2ca19020` | Calendar controls in the planner |

They merge in this order, each retargeted to `main` after the one before it. These parts must keep working through every later pull request:

| Part | Test |
|---|---|
| Overview | [overview-page.test.tsx](../../../surfsense_local/frontend/src/features/trackers/overview/overview-page.test.tsx) |
| Tracker navigation and chat state | [tracker-layout.test.tsx](../../../surfsense_local/frontend/src/features/dashboard/tracker-layout.test.tsx) |
| Privacy, account change and lock | [tracker-privacy.test.tsx](../../../surfsense_local/frontend/src/features/trackers/tracker-privacy.test.tsx) |
| Fact permissions | [test_lifecycle.py](../../../surfsense_local/backend/tests/unit/personal_intelligence/test_lifecycle.py) |
| Today briefing | [today.test.tsx](../../../surfsense_local/frontend/src/features/personal-intelligence/today/today.test.tsx) |
| Weekly routine | [routine.test.tsx](../../../surfsense_local/frontend/src/features/personal-intelligence/planner/routine.test.tsx) |
| Daily planner | [schedule.test.ts](../../../surfsense_local/frontend/src/features/personal-intelligence/planner/schedule.test.ts) |
| Calendar availability | [calendar.test.tsx](../../../surfsense_local/frontend/src/features/personal-intelligence/calendar/calendar.test.tsx) |

## Decisions the next items need

Each needs an architecture decision record in the pull request that makes the change. Until then the current rule holds. The scope of PostgreSQL is settled: migrated trackers only ([ADR 0098](../../adr/0098-postgresql-holds-migrated-trackers-and-backups-leave-encrypted.md)). GitHub sign-in replaces the Docker password ([ADR 0099](../../adr/0099-one-github-account-can-replace-the-docker-password.md)).

Decided on 2026-12-27: Study is migrated from Brave on the Mac and from Supabase only. The native Mac app keeps a store of its own, which is not read. Progress that exists only there has to reach Supabase through the app's own sync before the migration, or it stays behind. The preview of that migration is in [scripts/study_migration](../../../scripts/study_migration/README.md); it writes to no tracker. The amd64 app image runs emulated on the Mac for now, after a smoke test there; an arm64 build is out of scope.

| Needed by | Question | Today |
|---|---|---|
| 07 | Which tracker records may be stored in a browser? How their key is kept is settled ([ADR 0100](../../adr/0100-a-device-key-from-the-server-opens-the-offline-copy.md)) | None before the [device check](../../architecture/offline-copy.md#check-a-device) passes on the iPhone. Tracker values stay in memory. See [trackers](../../architecture/trackers.md) |
| 05 | Which tracker writes are allowed after each switch? | A confirmed gym session is the only one |
| 11 | Which facts may reach a local or cloud model? | None. See [ADR 0096](../../adr/0096-tracker-facts-are-worked-out-locally-under-a-permission-per-account.md) |

## Known limits

- Of the repository's workflows, only FrostOS Stack and FrostOS Offline run on this fork's stacked drafts. The others are not registered on GitHub here, and skip drafts and pull requests that target a branch other than `main` or `dev`. Their checks run locally until that changes.
- No physical iPhone, packaged app, running container or live account was used for this baseline.
- The older [personal trackers proposal](../personal-trackers.md) kept the four apps separate. This plan replaces that boundary one tracker at a time.
