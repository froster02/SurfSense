# Project progress

What is happening now, then the work log. Read "Now" first.

**Keeping it:** update "Now" and add a log entry in the same PR as the work. Each piece of work gets one `## date · topic` section, newest section first; follow-ups go at the end of their section. Write what changed, why, the checks that ran with their real results, what was skipped, and what waits for the owner. Correct a wrong entry with a new one instead of rewriting it. The repository is public: no personal values, keys or private links.

## Now

As of 2026-12-28. PR states are on [GitHub](https://github.com/froster02/SurfSense/pulls).

| Work | State |
|---|---|
| Trackers panel with four live sources and links to the rest | Merged in PRs #2 to #4 |
| Gym logging from the panel | Switched on; waits for the first real session as its live test |
| A tab for every tracker | PR #5, approved by the owner; running on the owner's Mac |
| Detail endpoints for Study, LeetCode, Expenses and Health | Merged in PRs #8 to #11 |
| Guide for other LLMs and this log | PR #6, approved by the owner |
| Native tracker pages in the sidebar, Gym page, fixes from review of PR #7 | Merged in PR #7 |
| Action-first Overview and native Study, LeetCode, Health, Gym and Expenses pages | Merged in PR #12 at `727292e`. Read-only live validation passed on its final head |
| Personal intelligence, increment A: permission and local facts, off by default | Merged in PR #13 |
| Today briefing | Merged in PR #14 |
| Weekly routine | Merged in PR #15 |
| Daily planner | Merged in PR #16 |
| Google Calendar availability | Merged in PRs #17 and #18. Live OAuth setup pending |
| FrostOS item 01: baseline and feature inventory | Merged in PR #19. No tracker can retire yet |
| FrostOS item 03: GitHub sign-in and ownership | Merged in PR #21. Tested against a stand-in GitHub; needs the owner's OAuth app |
| FrostOS item 04: encrypted offline copy | Merged in PR #22. The iPhone check waits for the owner |
| FrostOS item 05: offline sync engine | Merged in PR #23, invented notes only. No tracker uses it |
| Exercise suggestions with a 3D view on the Gym page | Merged in PR #24 |
| Fixes from the reviews of PRs #22 to #24 | Merged in PR #25 |
| FrostOS item 06: shared UI | Merged in PR #26 |
| Keyboard focus on tracker Refresh buttons and dropdowns | Merged in PR #27 |
| Repairs the draft checks missed | Draft PR #28 on `main`, waiting for Codex's review |
| FrostOS item 07: Study migration preview | Draft stacked on #28, waiting for Codex's review. Real captures wait for the owner. Nothing is imported |
| Small faults the review bot found | Draft stacked on item 07, waiting for Codex's review |
| FrostOS item 08, part 1: Study records in PostgreSQL | Draft stacked on the small fixes, waiting for Codex's review. Invented records only |
| FrostOS item 08, part 2: the Study export file | Draft stacked on part 1, waiting for Codex's review. Invented answers only |
| FrostOS item 08, part 3: routes for the Study records | Draft stacked on part 2, waiting for Codex's review. No device uses them yet |
| FrostOS item 08, part 4: a device rejoins a recovered store | Draft stacked on part 3, waiting for Codex's review. Rehearsal notes only |
| FrostOS item 08, part 5: long notes in sync | Draft stacked on part 4, waiting for Codex's review |
| FrostOS item 09, part 1: a device's copy of the Study records | Draft stacked on item 08, waiting for Codex's review. No page opens it |
| FrostOS item 09, part 2: answers, links and days in the Study export | Draft stacked on part 1, waiting for Codex's review. Nothing real is imported |
| FrostOS item 09, part 3: what there is to read in the Study export | Draft stacked on part 2, waiting for Codex's review. Nothing real is imported |
| FrostOS item 09, part 4: which answers an item takes | Draft stacked on part 3, waiting for Codex's review. Nothing real is imported |
| FrostOS item 09, part 5: the goals on the Study page, read only | Draft stacked on part 4, waiting for Codex's review. Invented records only |
| FrostOS item 09, part 6: tick, status and rating on the Study page | Draft stacked on part 5, waiting for Codex's review. Invented records only |
| FrostOS item 02: PostgreSQL and encrypted backups | Merged in PR #20. Tested with throwaway containers; the Mac, Drive, Tailscale and iPhone checks wait for the owner |
| Optional AI | Not started. Each is its own approved piece of work |

**Waits for the owner:** log one real gym session.

**Not tested yet:** the packaged Electron app, a running container, real mobile devices, a real gym submission, a night with a saved correction from a real account, and personal intelligence with real accounts.

## 2026-12-28 · FrostOS item 09, part 6: answers on the Study page

- **Where.** Branch `claude/project-thread-avtz4b-study-tick`, on part 5.
- **What it does.** Items can be ticked, taken through their status and rated. An answer stays on the device until Sync now, and a conflict is decided on the page. Nothing in the app opens a Study copy yet, so nobody sees it today.
- **Shared.** The sync button, conflict review and refused edits of Settings moved to `offline/device/copy-sync.tsx`. Both use them.
- **Checks.** Five new tests. 375 desktop tests of the offline, tracker and access folders and 38 Docker-mode tests pass. All 54 Chromium acceptance tests pass, 21 of them in a second run: the first had no `FROSTOS_PYTHON` and could not start the sync API. In a one-off run, two browsers answered the same item against the real Study routes on PostgreSQL 16; the conflict was asked, decided and reached both.
- **Not tested.** The iPhone, the Mac and real records. No native speaker read the translations.

## 2026-12-28 · FrostOS item 09, part 5: the goals on the Study page

- **Where.** Branch `claude/project-thread-avtz4b-study-page`, on part 4.
- **What it does.** The Study page shows the goals in this device's encrypted copy, one at a time, under the live Study Sprint page. It only reads. Nothing in the app fills that copy yet, so nobody sees it today.
- **Shared.** The lock, hidden-tab and newest-look handling of the offline panel moved to `offline/device/use-space.ts`. Both use it.
- **Checks.** Twelve new tests, two of them in Docker mode. Types and ESLint pass, and translations have 0 problems. In Chromium 1,702 invented records showed in about 0.3 seconds, nothing ran over the edge at 1280 or 390 pixels, and a lock removed everything. That run was not kept as a test.
- **Not tested.** The iPhone, the Mac and real records. No native speaker read the translations.

## 2026-12-28 · FrostOS item 09, part 4: which answers an item takes

- **Where.** Branch `claude/project-thread-avtz4b-study-answers`, on part 3.
- **Why.** Found while starting the native page. An item without an answer did not say whether it is ticked, has four states, or takes a rating or a note. And an answer's name was a hash only the export could make, so two devices could have answered one question twice.
- **What it does.** Items carry `answers`, the kinds they take. An answer is named `<kind>-<item>`. Nothing was imported before, so no name changes for anyone.
- **Checks.** 33 script tests, two of them new and failing first. 38 Study tests on PostgreSQL 16. On the real pages at `9a02590` every item names at least one kind.

## 2026-12-28 · FrostOS item 09, part 3: what there is to read in the Study export

- **Where.** Branch `claude/project-thread-avtz4b-study-materials`, on part 2. `scripts/study_migration/materials.mjs`.
- **What it does.** The lists that no answer is about become `material` records: cheat sheets with their tables and code, frameworks, pitfalls, flash cards, scenarios, design lists, resources, tips, market notes and the problems a topic can deal. Topics that deal a problem or take no rating are labelled so.
- **Checks.** 31 script tests pass, two of them new. The real pages at `9a02590` gave 153 materials beside the 1,536 items, and FrostOS's own reader took the file of 1,888 records. It was deleted. This file was not imported into PostgreSQL; part 2's was.
- **Not done.** Text written straight into the pages: most of the system design sprint, the interview round notes, the dossier's tips, the company table and the rules above each plan.

## 2026-12-28 · FrostOS item 09, part 2: answers, links and days in the Study export

- **Where.** Branch `claude/project-thread-avtz4b-study-content`, on part 1. `scripts/study_migration/details.mjs` and `markdown.mjs`.
- **What it does.** Each item now comes with what its page shows: the heading it stands under, the written answer, links, labels such as Easy or Interview, the planned day and the minutes. The pages' HTML becomes Markdown and everything else in it is escaped, so FrostOS never gets HTML to show. Record names of the items are unchanged; the headings are new topics.
- **Checks.** 29 script tests pass, five of them new, with FrostOS's own reader. 38 Study tests on PostgreSQL 16 pass. The nine real pages at `9a02590`, without any answers, gave 9 goals, 170 topics and 1,536 items with none unexplained. They were imported into an empty PostgreSQL 16 in under two seconds, repeated without a change, read back in four parts and undone. That file was deleted.
- **Not done.** What stands apart from the items: cheat sheets, flash cards, scenarios, design lists, tips and the problems a topic deals.

## 2026-12-28 · FrostOS item 09, part 1: a device's copy of the Study records

- **Where.** Branch `claude/project-thread-avtz4b-study-space`, on item 08 part 5. "What the server answers" in `docs/architecture/offline-sync.md`.
- **What it does.** The browser's device store has a second space, `study`, beside the rehearsal: records and waiting edits of its own, synced with `/api/sync/study`. The device key is shared, so a lock closes both. The device's database goes from version 2 to 3 and keeps what waits in it.
- **Not on yet.** No page opens the space. Real records wait for the iPhone check.
- **Checks.** Four new tests failed first: an edit reaches only the store it was sealed for, the two syncs do not hold each other up, a lock closes both, and an older device keeps its waiting edits. 101 offline tests, types, lint and all 54 Chromium acceptance tests pass. In a one-off run, not kept, two devices with the real browser code created a goal, disagreed about it, settled it and had a foreign record refused, against the real Study routes on PostgreSQL 16.
- **Not checked.** The Study space in a real browser, on a Mac or an iPhone.

## 2026-12-28 · FrostOS item 08, part 5: long notes in sync

- **Where.** Branch `claude/project-thread-avtz4b-long-notes`, on part 4.
- **What it does.** One edit may be 384 KB instead of 48 KB, on the device and on the server. An edit holds the text before and after, so a note may be about 190 KB. Changes now come in parts of about 1 MB as well as 500 records, so that many long notes cannot outlast the ten seconds a device waits.
- **Checks.** Two new tests failed first: the longest edit the browser keeps is taken and one byte more is not, and eight such notes come in several parts, each once. 33 sync tests, 35 Study tests on a real PostgreSQL 16 and 97 offline tests pass. Not timed on a real phone or a slow line.
- **After Codex's check of `81caf150`.** Its finding was right: the 1 MB limit was applied after up to 500 whole records had been read, so a backlog of long notes could put about 190 MB in memory for one part. The sizes are now asked first and only the records of that part are read. A new test counts the bytes the database hands over and failed before the change. 34 sync tests, and 35 Study tests on a real PostgreSQL 16, pass.

## 2026-12-28 · FrostOS item 08, part 4: a device rejoins a recovered store

- **Where.** Branch `claude/project-thread-avtz4b-rejoin`, on part 3. ADR 0104 and "After a recovery" in `docs/architecture/offline-sync.md`.
- **What it does.** After a sync has found a restored server, Settings › Access offers Use restored records. They replace the device's copy in one write. Whatever only the device has becomes a question in the review that is already there, and waiting edits are sent as usual.
- **Checks.** 97 offline tests, 12 of them new. One new test in Chromium with the built app and the real sync API: back up, change and add notes, restore, rejoin, and bring both back. It passed 5 of 5 alone. Types, lint and the text checks in ten languages pass; the nine translations were not read by a native speaker.
- **One unexplained failure.** In the first of four full acceptance runs, the file `sync.test.ts` was reported as failed although all 54 tests passed. Its reason was not kept. It did not come back in three more full runs, 2 runs of the file alone and 18 under load.
- **Not done.** Notes over 48 KB, and the browser side of the Study store.

## 2026-12-28 · FrostOS item 08, part 3: routes for the Study records

- **Where.** Branch `claude/project-thread-avtz4b-study-routes`, on part 2. `modules/study/routes.py`, described in `docs/architecture/study-store.md`.
- **What it does.** The two sync routes of the rehearsal are now made by one function for any store, and the Study store has its own pair. The rehearsal's 31 tests pass with their checks unchanged.
- **Stricter than the rehearsal.** An edit that would leave something other than a Study record is refused, and nothing of it is kept. The import and the routes share that rule.
- **Off elsewhere.** Without a GitHub owner or a tracker database the routes answer 404. If PostgreSQL is away they answer 503, and a device keeps its edits.
- **Checks.** 35 Study tests against a real PostgreSQL 16, 12 of them new.
- **Not done.** The browser side, joining a recovered store, and edits over 48 KB.

## 2026-12-28 · FrostOS item 08, part 2: the Study export file

- **Where.** Branch `claude/project-thread-avtz4b-study-export`, on part 1. `scripts/study_migration/export.mjs`, described in the README there.
- **What it does.** Turns a preview into the file that the Study store imports. Whatever the preview could not settle becomes a question in a private `decisions.json`, and nothing is exported until every one is answered. An answer given to an older preview is asked again if its values changed.
- **Checks.** 24 tests on invented pages, 10 of them new; one gives the export to the reader in `modules/study/export_file.py`. The real pages at the pinned revision with an invented answer to each of 733 items gave 2,295 records, and the totals per page match the inventory (50, 116, 56, 120 and 52 where it names one). That file went into a real PostgreSQL 16: added once, all unchanged the second time. Undo then found the fault described under part 1.
- **Limits.** Titles only: the written answers, links, days and week names of the pages are not in the export yet. The pages' own settings, such as the colour theme, are left out on purpose. No real capture was read.

## 2026-12-28 · FrostOS item 08, part 1: Study records in PostgreSQL

- **Where.** Branch `claude/project-thread-avtz4b-study-store`, on the small fixes. `docs/architecture/study-store.md` and ADR 0103.
- **What it does.** Goals, topics, materials, questions, progress, notes and revisions as versioned records in a schema of their own. An export file can be previewed, imported again and again, and the last import taken back. An edit made in FrostOS is never overwritten, and an import never deletes. Another account's file or store is refused.
- **Shared rules.** What decides an edit moved from `sync/ledger.py` to `sync/decisions.py`, so SQLite and PostgreSQL use the same code. The rehearsal behaves as before: its 31 tests pass unchanged.
- **Recovery.** A restore now also gives the stores in PostgreSQL a new identity, so a device that synced after the backup notices.
- **Checks.** 23 tests against a real PostgreSQL 16: archived goals, a note over 48 KB, reordering, repeats, four imports at once, a failure halfway, undo after later edits. The container test of backup and recovery passed, 8 tests. By hand with a password against `postgres:16.16`: 3,519 invented records in 5.4 seconds, unchanged in 1.4.
- **Found on 2026-12-28, after the first push.** In a database that names no encoding, undo stopped with an error, because text came back as bytes. The connection now asks for UTF-8, with a test that failed first. The PostgreSQL image of FrostOS always used UTF-8, so it was not affected.
- **The driver** is `psycopg` 3.3.11, in the image only. `uv lock` could not run here, because its PyTorch index is blocked, so the lock entries were taken from a lock made for this one package. `uv sync --frozen` accepts them.
- **Not done.** The export file from the owner's captures, the routes, joining a recovered store, and long notes through sync. The command was not run inside the app's container.

## 2026-12-28 · Small faults the review bot found

- **Where.** Branch `claude/project-thread-avtz4b-small-fixes`, on PR #29. The faults were found by Graphify's bot on #13 and #27 and checked in the code.
- **Plain HTTP.** Reviewing a gym session and adding a planner task stopped with an error where the app is opened over plain HTTP at another address than localhost, because browsers leave `crypto.randomUUID` out there. Both now use `lib/new-id.ts`. The offline copy still needs HTTPS or localhost, since browsers encrypt only there.
- **A database that failed to open once** kept failing until the page was reloaded. The next look now tries again.
- **"I'm" typed with a straight apostrophe** left "m" in the list of words the exercise search did not understand.
- **Checks.** Each got a test that failed first: the gym form without `randomUUID`, the device store, the exercise search. The planner's use has no test of its own.

## 2026-12-28 · FrostOS item 07: Study migration preview

- **Where.** Branch `claude/project-thread-avtz4b-study-preview`, on PR #28. How to run it: `scripts/study_migration/README.md`.
- **What it does.** Compares captures of the Brave profiles with the cloud rows, page by page and answer by answer, and says for each: same, add, confirm or conflict. It writes two private files and prints counts. It changes nothing in the browser, in Supabase or in FrostOS.
- **Old positions.** Four pages save answers by position. The preview runs the pages of every source revision and finds what a position stood for then. Over the whole history up to the pin no position ever changed its question, so no real answer is ambiguous for that reason. Java's older position keys join the newer id keys.
- **Cleared or never sent.** The cloud keeps one time per page, so the preview never lets a time decide. An answer missing from a source that had synced is asked about, not taken.
- **Tests.** `node --test scripts/study_migration/preview.test.mjs`: 14 passed on Node 24.24.0, all with invented pages and answers. They run on drafts in the new FrostOS Study Preview workflow.
- **Dry run on the pinned source.** Invented answers for each of the 1,759 saved keys the nine pages know: every one was matched, none was ambiguous or unreadable. No real answer was read.
- **Inventory.** Eight Study rows now name this test. `brave-profiles` stays a gap: only the owner can say which profiles count and capture them.
- **Not done.** `capture.js` ran against a stand-in browser only, not in Brave. No cloud rows were read. The import itself, with its store in PostgreSQL, is item 08.

## 2026-12-28 · PRs #13 to #27 landed on main

- **What landed.** The owner asked for the reviewed stack to land in order. #13 to #21 were retargeted to `main` one after the other and merged at exactly their reviewed heads, each with a merge commit; `main` was then `4e9bea7c`. #22 to #26 landed together, through #26 at `4f55fbad`, because faults of #22 to #24 are fixed only in #25 and #26 (`282ec532`). #27 followed at `ffc1ab02`. **`main` is `595ad6d7f52885e67f741d1e66e0adf26b17cae8`.** After every merge the tree of `main` was the same as the tree of that head, and the heads of all 15 pull requests are in its history. No branch was deleted and nothing was force-pushed.
- **Checks before it.** Codex's acceptance scripts for privacy, account isolation, trackers, Today, planner, Calendar, backups and recovery, and the unit tests at each head. The entry below has the numbers.
- **Known red on `main` until PR #28 lands.** Security Scan (two false alarms), the names of 44 interface texts, three backend tests on Windows, the updater tests, `test_every_task_is_imported`, and the build of the app image. The image and the updater tests were red before the landing.
- **Held back, then cleared.** #22 to #27 waited while a note that went missing in CI's crash test was looked into. It was never saved: see the entry below. The proof page on `main` still takes typing too early until PR #28 lands.
- **Bot review.** Graphify's bot commented on #13 and #27. The findings that are real are small and fixed in the entry above. The rest is documented behaviour or cannot happen.

## 2026-12-28 · Checks that a draft never ran

- **Where.** Branch `claude/project-thread-avtz4b`, on PR #27 at `ffc1ab02`. Marking #13 and #27 ready for the landing started the workflows that skip drafts, for the first time on this fork.
- **The app image could not be built.** The interface's type check covers the page tests, and those read `detail_contract.json` and `facts_contract.json` from the backend's tests, which the image leaves out. `main` has had this since PR #12. The two files, invented data, are now copied into the build. The build with exactly the files Docker passes on succeeds; before, it stopped with TS2307.
- **44 names of interface texts** from PRs #14 to #18 did not start with their feature folder, so the Frontend check stopped before its tests. They now start with `personal_intelligence_`. No text changed in any of the ten languages.
- **Security Scan raised false alarms.** The label of the LeetcodeAgain key field, on `main` since 2026-12-26, and the public commit id of the exercise list. Both were read and are listed in `.secrets.baseline` as no secret.
- **The stack, checked on `ffc1ab02`.** Backend unit tests: 6089 passed, 13 skipped. Vitest on Node 24.24.0: 2083 desktop and 63 Docker-mode tests passed, none failed. Chromium: 43 passed. Sign-in service: 70. Backup units 20, isolation 3, owner 3, recovered sessions 7, recovered sync 2, real containers 8. Codex's acceptance scripts for the trackers, facts, Today, planner, Calendar, backups, recovery and `review22.mjs` pass, except `today-audit/browser.sh`: it was written for #14 and stops at the routine request that #15 added, after its other checks passed. On #14 it passes.
- **The seven voice failures are the runtime's.** `server-voices.test.tsx` fails 7 of 14 on Node 22.24.0 and passes 14 of 14 on Node 24.24.0, on `main` and on this stack alike. The repository's CI uses Node 24.
- **Three backend tests failed on Windows only.** They read contract and source files in the system's encoding. They now say UTF-8. No app code was at fault.
- **Seven updater tests failed on every system, an eighth on Windows.** Since the project moved to froster02/SurfSense on 2026-12-26 the app asks that address, and `electron-updater-signed-feed.test.mjs` still answered at the original one. `main` fails the same way. Only the test changed.
- **A file name the job queue reserves.** `test_every_task_is_imported` failed since PR #16: every `modules/<feature>/tasks.py` must hold queue jobs, and the planner's saved tasks had that name. The file is now `daily_tasks.py`. The app behaved the same, as the worker never loaded it.
- **The note that went missing was never saved.** The Chromium crash test ended now and then with note "two" but not "one", on CI only. A look at the page at the moment it went wrong gave the cause: `/offline-check.html` came with its forms visible, before its script had looked at the copy. The test typed "one" in that moment. The page refused it with "The copy is locked. Sign in." and then cleared the box, as it does for every locked copy; in a second form of the same fault the box was cleared before Save, and an empty note was kept. No edit that was reported as saved was lost, and no sync was involved. The proof page alone was affected. Its sections now start hidden, a new Chromium test holds the script back and checks that nothing is offered, and it failed before. The crash test now crashes ten times and checks each step. CI passed five runs of ten rounds each at `72d6efa1`; before, about one round in 15 failed.

## 2026-12-28 · Keyboard focus on tracker Refresh buttons and dropdowns

- **Where.** Branch `claude/project-thread-ua6sxs`, on PR #26 at `4f55fbad`. PRs #25 and #26 are unchanged. These are the two points left open in the entry below.
- **Reproduced on the base, in Chromium.** Tab to Refresh, Enter, with the request held open: the focus was on `BODY`, on all five tracker pages, at 1280 and 390 px. Tab to a dropdown: its computed `box-shadow` was `none`, in light and dark, at both widths. All 18 cases of the new browser test failed there, and all 15 of the new unit test.
- **Refresh.** The button was natively disabled while it read, so the browser dropped the focus. It now uses Base UI's `focusableWhenDisabled`: marked `aria-disabled`, still focused, and deaf to Enter, Space and clicks until the answer or failure is in. The spinner, the fading and the stale notice are as before, but only the icon fades, so the ring stays at full strength. The one-minute poll no longer takes the focus either.
- **The same fault elsewhere.** The snapshots on Overview share the button. "Try again" on a tracker page and on Overview, and "Check sign-in", start the same read and got the same fix.
- **Dropdowns.** The shared `Select` now has the border and 3 px ring of `Button`. It is still the browser's own `<select>`. Selects outside the trackers (Settings, podcast and comic options, the routine) get the ring too, because it is one component.
- **Tests.** New: `refresh-focus.test.tsx` (15) and `acceptance/tracker-focus.test.ts` (18: Refresh on five pages; a Study and a LeetCode dropdown in both themes; all at 1280 and 390 px). `frostos-offline.yml` now also runs for changes to the tracker pages, `button.tsx` and `select.tsx`. Two existing tests asked for the native `disabled` and now ask for `aria-disabled`.
- **Commands and results, on Node 22.24.0.** `vitest run --project desktop --tags-filter '!docker'`: 2076 passed, 63 skipped (tagged `docker`), 7 failed, the same 7 in `voices/server-voices.test.tsx` as on the base. `vitest run --project docker --tags-filter docker`: 63 passed. `vitest run --project docker src/features/trackers`: 258 passed. `node --test` in `acceptance`: `tracker-focus` 18, `offline-copy` 10, `offline-download` 4 passed. Docker-mode build with types, lint of the changed code, translations and docs passed.
- **Not run here.** `acceptance/sync.test.ts`, which needs the Python packages; the FrostOS Offline workflow runs it. Backend tests: no backend file changed. VoiceOver, Safari, Firefox, an iPhone and the packaged app.
- **Gaps.** Refresh all never lost the focus and is unchanged: pressing it again cancels the reads under way and starts new ones, as an existing test asks. When "Try again" or "Check sign-in" succeeds, or a refresh finds the account gone on Overview, the button itself goes away and the focus with it. "Review access" is still natively disabled during a read. The browser test covers Overview's buttons, "Try again" and "Check sign-in" not at all; the unit test does, but jsdom does not drop the focus as a browser does. Text inputs still show focus by their border only.
- **Codex's review of `e28b3a56`: the dropdown test failed on macOS.** The ring checks passed, then ArrowDown left Study Status at `all` and LeetCode Sort at `due`, in all eight dropdown cases. Reproduced on the owner's Mac: 10 passed, 8 failed. On macOS an arrow opens the system's menu and does not change a closed `<select>`; the test took the Linux behaviour for granted. No app code was at fault and none changed.
- **Fix of the test, `d3c69094`.** It types the first letter of the option, `p` for Pending and `n` for Name, on every platform, and asks that the value changed and stays after Tab. ArrowDown and Home are still checked off macOS. Tab navigation and the computed and painted ring checks are the same.
- **Results, both builds in Docker mode, Playwright 1.63.0, headless shell 153.0.8010.12 on the Mac.** macOS 27.3.1 on an M3, Node 24.5.0: `node --test tracker-focus.test.ts` 18 of 18 on the head in three runs, 0 of 18 on the base (`FROSTOS_DIST` set to its build): 10 with the focus on `BODY`, 8 with `box-shadow: none`. `refresh-focus.test.tsx`: 15 of 15 on the head, 0 of 15 on the base. Linux, Node 22.24.0: the browser test gives the same 18 of 18 and 0 of 18. The FrostOS Offline workflow passed on `d3c69094`, 43 of 43 in Chromium. On the Mac the head was `e28b3a56` with this same test file; the app code is identical.
- **Not run for this.** Headed Chromium and the new headless mode. Choosing from the opened macOS menu with the arrows is not covered, as a page cannot see into it.

## 2026-12-28 · PR #26: two tabs downloading at once

- **Where.** Branch `claude/project-thread-3ao7lp-shared-ui`, on top of the reviewed head `3445d056`. PR #25 is unchanged.
- **Reproduced.** Tab A writes its first records and pauses. Tab B downloads everything and finishes. A goes on and finishes. The copy then said Ready for A, with records from both.
- **Fix.** The whole download, from taking Ready back through every write and the reading back to saying Ready again, runs under one browser lock (`download.ts`). A second download waits. A failure or a closed tab lets the next one in, and the copy stays unready until a whole one is done. The sync keeps its own lock, so edits are saved and sent during a download.
- **Regression in Chromium.** `surfsense_local/acceptance/offline-download.test.ts`, on the built pages, with Settings open in a third tab: two overlapping tabs, a replacement cut short and retried, a waiting download after the first tab is closed, and a sign-out with one running and one waiting. On the build of `3445d056` the overlap test fails with Ready from A and records from A and B; now all 200 records and Ready come from B. The Settings panel is now covered in the acceptance suite.
- **Tests, on Node 22.24.0.** Two new unit tests failed without the lock. Offline: 84 passed. Chromium acceptance: 25 passed. Full desktop project: 2061 passed, 63 skipped, 7 failed, the same 7 in `voices/server-voices.test.tsx` as before. Docker mode: 63 passed. Types, lint of the offline code and docs passed. Codex's `review22.mjs`, unmodified, passes 5 of 5 on a new Docker-mode build. Backend tests were not run again: no backend file changed.
- **Codex's F1 to F3 again, in Chromium at 1280 and 390 px.** F1 and F3 passed. F2 passed except for the two points below. Zero values, reversed replies and midnight in India from another timezone are covered by the unit tests only.
- **Left for a separate PR.** Refresh on a tracker page loses the keyboard focus while it runs. Selects show focus only by the colour of their border, which is weaker than the ring other controls have.
- **Not run.** VoiceOver, an iPhone, Safari, Brave, the packaged desktop app, the container image, and sign-in against GitHub itself.

## 2026-12-28 · Codex's review of PR #26: three faults in the offline copy

- **Where.** Branch `claude/project-thread-3ao7lp-shared-ui`, on top of the reviewed head `bfb027e6`. The exercise fixes of PR #25 are merged in, not copied.
- **HIGH, stale choice.** A conflict left open could accept a value chosen for an older version. The version shown is now checked in the same transaction that settles the record. If it changed, nothing is written, the edit keeps waiting, and the panel shows the current value with nothing picked and asks again. A lock or a sign-out empties the open question, and a settlement already on its way writes nothing.
- **MEDIUM, readiness.** Settings kept saying Ready while another tab replaced the download. Every change of the copy is now told to the other tabs. The open panel drops Ready when the replacement starts, stays that way if it is cut short, and says Ready again only after a whole download was read back and the offline page is kept.
- **MEDIUM, expiry.** The compiled message lost the hour ("Dec 28, 2026, 41."). The date and time now come from the locale's own medium date and short time: "Dec 28, 2026, 6:41 AM".
- **Failed first.** The new cases for all three faults failed on the old code. In Chromium the old build also failed them: a date without a time, Ready still shown during a cut download, and no word of the conflict in the open panel.
- **Interface tests.** Offline: 82 passed. Full desktop project: 2059 passed, 63 skipped, 7 failed. The 7 are all in `voices/server-voices.test.tsx`, which this branch does not touch; they fail the same way on `bfb027e6`. They were run with Node 22, and the cause was not looked into. Docker mode: 63 passed.
- **Other tests.** Backend exercises, sync, trackers and intelligence: 330 passed, 1 skipped (needs the Study source page). Sign-in service: 35 passed. Types, lint of the offline code, translations, docs and the inventory check passed. Chromium acceptance: 21 passed. Codex's `review22.mjs`, unmodified, passes 5 of 5 on a new Docker-mode build.
- **Codex's F1 to F3, in Chromium with the real backend and invented sources.** F1: 18 checks passed; the answer kept streaming, and the draft, sidebar and right panel survived a tour of every tracker page. F2 at 1280 and 390 px: no sideways overflow, every control named and at least 40 px high on touch, and no amount in text, names, titles, chart readouts or copied text once hidden. F3 at 1280 and 390 px: 41 checks each, covering the stale choice, the cut download, offline retry, a discard during a held sync, expiry, remote lock and logout, with the focus checked after each.
- **Found, not fixed.** Refresh on a tracker page is switched off while it runs, so the keyboard focus falls back to the page. It is older than this branch.
- **Limits.** Two tabs downloading at once can still mix their records; see Known gaps in `docs/architecture/offline-sync.md`. The browser checks of the Settings panel were run from a scratch script and are not in the repository's acceptance suite.
- **Not run.** VoiceOver, an iPhone, Safari, Brave, the packaged desktop app, the container image, and sign-in against GitHub itself.

## 2026-12-28 · Codex's review of PR #25: two exercise findings

- **Where.** Branch `claude/project-thread-3ao7lp`, on top of the reviewed head `8e5920f6`. Codex confirmed the eight earlier fixes and asked for two more.
- **HIGH, injuries.** "legs I twisted my knee" still got five exercises. The guard now also knows what commonly happens to a body part (twisted, tweaked, rolled, pulled, popped, gave out, "something is wrong with my knee") and more named injuries. The answer is empty, with the same note to ask a doctor or physiotherapist.
- **MEDIUM, exclusions.** "chest without machines, cables or dumbbells" ruled out only machines, because commas were dropped before the list was read. Every item now counts. Also fixed on the way: "no weights, machines or cables" asked for machines and cables, and "without a cable machine" asked for machines.
- **Choice.** A bare "no barbell, dumbbells" now rules out both. "Only", "just", "with" or a movement after the comma ask for it.
- **Checks.** 39 of the new cases failed on the old code. Exercises, sync, trackers, intelligence and egress in the backend: 331 passed, 1 skipped (needs the Study source page). The eight earlier regressions pass again: offline and exercises interface 69, backup units 20, recovered sync 2, recovered sessions 7, and the real backup containers 8, which cover the 3D files left out of a backup.
- **Limits.** The words are a fixed English list, so unusual wording can still be missed.

## 2026-12-27 · FrostOS item 06: shared UI

- **Where.** Branch `claude/project-thread-3ao7lp-shared-ui`, stacked on PR #25. The owner chose to start it on Claude's review, before Codex's.
- **Already there, kept.** Overview, chat drafts, navigation, stale notices, the India day and hidden amounts. Their tests pass unchanged, except two lines added to the LeetCode page's.
- **Search and filters.** Study and LeetCode share one bar. Words match in any order, the result count is announced on both, and Clear filters no longer drops the keyboard focus.
- **Offline copy in Settings › Access.** Readiness, waiting changes, Sync now, conflict review field by field, and discarding a change the server refused. Only for one GitHub account, in a browser that opened a copy. Invented notes only; no tracker value is stored in a browser.
- **Sync engine.** A refused edit is now marked on the device, so it can be shown and discarded alone.
- **Found and fixed in the browser.** At phone width the chat's 1168 px minimum widened the whole document, so Settings opened mostly off the screen. The chat now scrolls inside its own area. After a decision the focus fell to the dialog; it now goes to the section's heading. Selects had 14 px text, which makes an iPhone zoom in.
- **Checks.** New tests for refused edits and the lost focus failed first. Desktop-mode interface tests of offline, trackers, dashboard, settings, access and startup: 497 passed, 43 skipped. Docker mode: 63 passed. Offline tests again after the last fix: 73 passed. Chromium acceptance: 21 passed. Codex's `review22.mjs`, unmodified, passes on the new build. Types, lint, translations and docs passed. By hand in Chromium with the real backend, at 1280 and 390 px: no sideways overflow on Study, LeetCode and Expenses, every control there at least 40 px high on touch, no rupee figure in the page once hidden, and a conflict decided by keyboard alone.
- **Not run.** VoiceOver, an iPhone, Safari, Brave, the packaged desktop app, the full desktop suite, the container build. Screen reader names were read from Chromium's accessibility tree only. A chat draft during a tour of the trackers is covered by unit tests, not in the browser, because no model was set up there.

## 2026-12-27 · Review of PRs #22, #23 and #24 in Codex's place

- **Why.** Codex ran out of tokens, and the owner asked Claude to take over its open tasks. A different Claude session wrote the code under review. It is the same model, so this is weaker than Codex's independent review.
- **Where.** Branch `claude/project-thread-3ao7lp`, stacked on #24 at `27db81e0`. The three reviewed branches are unchanged.
- **#22 at `08e9bbc8`.** Codex's four findings are closed: its script `review22.mjs`, unmodified, passes 5 of 5 on a fresh build. One new finding, MEDIUM: a tab left open blocked the next version of the device database, and with it a sign-out made in another tab.
- **#23 at `8def4c8f`.** Retries, lost answers, kills, two tabs, two devices, revocation and deletions held. Three findings, all MEDIUM for a rehearsal:
  - A recovered store that had grown past a device's place was not noticed, so the device silently missed records. A recovery now gives the store a new identity.
  - A full device could not take in the server's answer although room was set aside, and it said the server could not be reached.
  - A note too long for the server was saved, refused at every sync and held up its record for good. It is now refused before it is kept.
- **#24 at `27db81e0`.** One HIGH finding: "my knee is sore", "tendonitis", "fracture" and others still got exercises, against ADR 0102. Two MEDIUM: "without machines or cables" asked for cables, and every six-hour backup held the downloaded 3D files, up to 300 MB. One LOW: "push ups" did not find Push Up.
- **Checks.** Each fix has a test that failed first, except leaving the 3D files out of backups, which only the container test covers. Sync, exercises, egress and trackers in the backend: 144 passed, 1 skipped. Offline interface: 62 passed. Chromium: 21 passed. Access service: 70 passed, before the fixes, which do not touch it. Backup units 20, recovered sessions 7, recovered sync 2 passed.
- **Not run.** iPhone, Safari, Brave, Tailscale, real GitHub sign-in, the packaged desktop app, the full desktop suite.
- **Before a tracker uses the sync (item 08).** A device must be able to join a recovered store with its waiting edits, and long notes need more than 48 KB.

## 2026-12-27 · Exercise suggestions

- **Where.** Branch `claude/project-thread-uwersl-exercises`, stacked on item 05. ADR 0102 and `docs/architecture/exercises.md`. The owner asked for it; it is not a roadmap item.
- **Added.** On the Gym page the owner types what to train, such as "5 chest exercises with dumbbells", and gets exercises from a list of 680, taken from talktofit-3d-exercises at commit `bb23e63e`. Each opens in 3D with the working muscles coloured and common mistakes to try. Nine translations.
- **Rules.** Fixed rules read the ask, no model. Words that were not used are shown. An ask about pain or an injury gets no exercises. No tracker record is read or written.
- **Network.** The list ships with the app. A 3D file is downloaded from GitHub on first opening, after consent, at that fixed commit, and kept. The first one took about 2.6 MB.
- **Checks.** 43 new backend tests; with the tracker, intelligence, egress and sync tests 257 passed, 1 skipped. Bundling 12 passed. Desktop interface tests of exercises, trackers, egress and settings: 342 passed, 2 skipped. Docker mode 246 passed. Types, lint, formatting and docs passed.
- **Seen working.** In Chromium on the Docker-mode build with the real backend and the real download: suggestion, consent, both figures, desktop and phone width.
- **Not run.** The packaged desktop app, Safari, an iPhone, the full image. The ask is read in English only, and the equipment is partly derived.

## 2026-12-27 · FrostOS item 05: offline sync engine

- **Where.** Branch `claude/project-thread-uwersl`, stacked on item 04 (PR #22) at `08e9bbc8`. ADR 0101 and `docs/architecture/offline-sync.md`.
- **Added.** A rehearsal of the sync on `/offline-check.html`. The device writes an edit and its numbered, sealed operation at once. The server proves owner and device by opening the seal, then changes the record and keeps a receipt in one transaction, so a retry changes nothing. Edits of different fields merge. Edits of the same field, and an edit against a deletion, wait for the owner.
- **Kept apart.** Its own routes, its own file `sync/rehearsal.db` with encrypted contents, and its own stores in the browser. The store's name is part of the seal. No tracker, no PostgreSQL and no real record is touched.
- **Changed.** `replay.ts` is gone; the sync took over its rules and tests. The browser database moved to version 2 and drops the invented notes of version 1.
- **Checks.** 31 tests of the rules and routes, 58 of the browser side, and 11 more in Chromium with the real access service and the real routes: lost requests and answers, the server killed three times during 30 notes, the browser killed before it noted an answer, two tabs with and without Web Locks, two devices, a deletion against a late edit, and a sign-out everywhere in the middle. The ten tests of item 04 and Codex's unchanged `review22.mjs` pass on this build. Removing the receipt, its content check, the write lock, the version check or the deletion rule each made a backend test fail.
- **Not run.** An iPhone, Safari, Brave, Tailscale, the full image. The committed suite has no Caddy in it. Known gaps are listed in the architecture doc; the main one is that a recovery does not yet give a store a new identity.

## 2026-12-27 · FrostOS item 04: encrypted offline copy

- **Where.** Branch `feature/frostos-04-offline-recovery`, stacked on item 03 (PR #21) at `0e1fde65`.
- **Added.** `/access/device-key`, which gives a live GitHub session the key for this device, the same one after every sign-in. In the browser, an encrypted store for records and unsent edits, a lock on sign-out, expiry, a clock set back or a damaged authorization, a session check before each edit is sent, and a versioned cache of the page's own files. `/offline-check.html` proves it with invented records and is what the owner runs on real devices. ADR 0100 and `docs/architecture/offline-copy.md`.
- **Changed.** Signing out works without a connection: the copy locks at once, and the server's session ends before the app opens again.
- **Found.** Chromium reports the same free storage whatever the device has left, so a warning based on it would never come. A download sets 5 MB aside instead, which an edit on a full device takes.
- **Checks.** Counts are in the pull request. Chromium through real Caddy with a stand-in GitHub passed: restart without a server, two tabs, back navigation, no readable text in the browser's files, another account, revocation from another device, a frozen page past its session, the process killed while writing, a full disk quota, and an incomplete and a complete update. That script is not in the repository, because it needs a Caddy binary and Playwright.
- **Not run.** An iPhone, Safari, Brave, Tailscale, GitHub itself, a real nearly full device. The app itself does not open offline yet, and no tracker record is stored in a browser.

**Follow-up, Codex's review of `232e9b96`.** Four findings, all reproduced first with Codex's own script `review22.mjs`: 4 of its 5 cases failed on the old build and all 5 pass on the new one, script unchanged.

- **Revoked while away.** The page redrew on reconnect without asking the server. It now asks when it opens, reconnects or is looked at, and every minute. A refusal locks every tab; no answer or a 5xx does not.
- **Another owner or key** was refused but left the copy open. It now locks every tab and keeps the encrypted edits.
- **Sign-out with a full localStorage** stopped before the lock. The lock now always runs, and the sign-out still owed is kept in the device store as well, by a deletion that needs no room.
- **An unsaved note** stayed in other tabs after a lock. Every lock now empties it.
- **Also found.** Sending edits could open a copy again that another tab had just locked. Asking again now never opens a locked copy or moves its end. A sign-in pressed while a sign-out was owed would have been ended by it; the debt is paid first.
- **Added.** `surfsense_local/acceptance/`, ten Chromium tests against the real access service, and the workflow that runs them. Nine of the ten fail on the old build.

## 2026-12-27 · FrostOS item 03: GitHub sign-in and ownership

- **Where.** Branch `feature/frostos-03-github-sign-in`, stacked on item 02 (PR #20) at `49c2d54f`.
- **Added.** `SURFSENSE_AUTH=github`: one GitHub account, by its permanent number, instead of the Docker password. The sign-in screen, Sign out everywhere, nine translations. FrostOS fixes it, so no setting there turns it off; other installs keep the password. ADR 0099, `docs/architecture/docker-access.md` and the user docs.
- **Added.** A tracker's Supabase account connects only when the source's own record shows the same GitHub number. A matching email or name proves nothing. A connection saved without that proof has to sign in again.
- **Fixed.** Behind Tailscale the app took itself for plain HTTP. With `SURFSENSE_ORIGIN` its cookies are `Secure` and tracker sign-ins return to the HTTPS address.
- **Checks.** Headless tests, the Docker and desktop interface tests, and the tracker, intelligence and plugin sign-in tests passed; counts are in the pull request. A Chromium run through real Caddy with a stand-in GitHub refused another account without one API call, let the owner in, and Sign out everywhere closed the API again.
- **Review.** Codex approved items 01 and 02 and asked for one security fix here at `b28dfe1e`: restoring an older backup brought back its session number, and with it sessions signed out since. A recovery now writes a new random number and keeps the app's secret. A data folder without the number gets a random one instead of 1.
- **Checks after review.** 7 tests against the real access service and restore code cover sign-out before and after the backup, a backup without the number, a recovery cut short, two recoveries of one backup, a new sign-in across restarts and the kept secret. 6 failed before the fix, all pass now.
- **Not run.** GitHub itself, Tailscale, the full image, an iPhone. A LeetcodeAgain key does not name its account, so that check waits for item 12.

## 2026-12-27 · FrostOS item 02: PostgreSQL and encrypted backups

- **Where.** Branch `feature/frostos-02-mac-docker`, stacked on PR #19 at `fbd88583`.
- **Added.** `docker/frostos/`: a compose file that adds PostgreSQL 16 and a backup service to the app's own, a wrapper that keeps private files in `~/.frostos`, and the backup, upload, status and restore code. A workflow, `docs/architecture/frostos-stack.md` and ADR 0098.
- **Decided.** The owner chose PostgreSQL for migrated trackers only. Backups are encrypted to a public key whose private half is never stored on the Mac. Tailscale runs on the Mac, not in a container.
- **Checks.** 14 schedule and retry tests on an invented clock passed. 8 tests against real containers passed: records survive new containers; PostgreSQL has no published port and another network cannot reach it; only ciphertext leaves; a failed upload is reported; a restore into a clean project returns the same rows, constraint, time and files, including a SQLite row still in the write-ahead log; a wrong key, a flipped bit and a cut file change nothing.
- **Found.** The app image is amd64 only and the owner's Mac is Apple silicon, so it would run emulated. rclone's shared Google client is being retired, so the owner needs their own.
- **Not run.** The app image itself, Docker Desktop on the Mac, real Google Drive, Tailscale, sleep and wake, and an iPhone. Nothing was deployed.
- **Not in this item.** Installing the app on the iPhone, offline launch and pending edits need items 04 and 05 and a migrated tracker. Backup status inside the app is planned with the shared interface in item 06.
- **Review.** Codex asked for three changes at `39fc55ed`. FrostOS is now its own Compose project with its own volumes, ports and image name; it had shared the installed SurfSense's data volume. An upload counts only for the destination it went to. After a clock set back, backups from its future no longer hide the newest real one or make it look fresh.
- **Checks after review.** 9 new tests failed before the changes. 20 schedule and upload tests, 3 isolation tests and 8 container tests pass now.
- **Decided after review.** The amd64 image is accepted emulated, with a smoke test on the Mac still to do.

## 2026-12-27 · FrostOS item 01: baseline and inventory

- **Why.** The owner approved replacing the four source apps through 20 ordered draft PRs. Item 01 records what exists before anything moves.
- **Where.** Branch `feature/frostos-01-baseline`, stacked on PR #18 at `2ca19020`. PRs #13 to #18 are open drafts, each contains the one before it, and `main` is `727292e6`.
- **Added.** `docs/proposals/frostos/` with the source pins, the baseline, open decisions and 162 inventory rows: 13 mapped, 149 gaps, none verified. `scripts/check_parity.py` rejects an incomplete row or a missing test, and `--retire` lists what blocks a tracker. It runs as a pre-commit hook and is named in the code quality workflow.
- **Decided.** The inventory is one CSV instead of a table per tracker, so a script can hold retirement back. Every row names the roadmap item that delivers it. `mapped` never means equal to the source.
- **Found.** GitHub has none of this repository's own workflows registered for the fork, so no CI ran on PRs #13 to #18. They also skip drafts and stacked bases.
- **Checks on the baseline.** Backend tracker and intelligence tests 174 passed, including the Study catalogue check. Desktop trackers and dashboard 328 passed, 5 skipped. Desktop intelligence and settings 116 passed, 4 skipped. Docker mode 289 passed, and its tagged tests 36 passed. Build, lint, translations and Ruff passed.
- **Checks on this change.** 13 checker tests passed. The inventory and docs checks passed. Every evidence line was matched against the pinned source.
- **Not run.** A container, the packaged app, a physical iPhone, live accounts and the full backend suite. No live data was read.
- **Next.** Codex reviews. Item 02 follows on its own stacked branch.
- **Review.** Codex asked for two changes at `fbd88583`. The checker now fails when a tracker has no rows at all, and accepts only a test file inside the repository as a test. Two regression tests failed before the change; 15 pass now.
- **Decided after review.** Study is migrated from Brave on the Mac and Supabase only. The native Mac app's own store is left out.

## 2026-12-27 · Calendar planner controls

Today checks primary availability on request. Busy intervals block placement. Expired or incomplete coverage pauses scheduling until another check or explicit routine-only mode. Updated ten locales and setup documentation. Desktop 376 passed, seven skipped. Docker mode 289 passed. Independent privacy and Today suites passed 31 and 28 cases, plus two revocation probes. Synthetic Chromium checked host consent, sign-in, a fully occupied day, disconnect and mobile width. Types, lint, translation verification and production build passed. No live Google account, physical device, packaged app or event writes.

## 2026-12-27 · Google Calendar read API

Added separate browser authorization with PKCE, encrypted foreground access, network checks and primary FreeBusy normalization. Reject incomplete coverage and late responses. Only the exact callback passes the headless sign-in gate. Tracker and intelligence tests passed 174 including 17 Calendar cases. Headless access 20 passed. Ruff passed. Google was mocked. No account connected or calendar writes.

## 2026-12-27 · Daily plan and local scheduling

Based on #15 at 1da4a9a. Added editable time blocks, pinned starts, priorities, deadlines, focus and Gym preferences, protected hours, buffers and visible unscheduled tasks. Only explicitly saved manual tasks persist. No calendar availability or publishing. No automatic detection of ongoing work.

Tracker and intelligence backend 157 passed including Study source comparison. Desktop dashboard, intelligence and trackers 369 passed, seven skipped. Docker-mode intelligence and trackers 282 passed. Scheduler checks include 250 deterministic mixed days. Independent checks passed 31 privacy cases, two withdrawal probes, 28 Today scenarios and a synthetic Chromium save and reload at desktop and narrow widths. TypeScript, build, translations, planner lint and Ruff passed. No real account or physical device use. No deployment.

## 2026-12-27 · Routine editor

Added encrypted owner preferences and a revision-checked editor in Today. Suggested weekdays and hours require explicit save. Seven new API cases failed before implementation and passed after. Tracker and intelligence backend tests passed 151 with one optional source check skipped. Desktop intelligence tests passed 35 with two skipped. Type checking, translation verification, Ruff and build passed. No live writes or deployment.

## 2026-12-27 · Today briefing, increment B

Based on PR #13 at `d1d7313`. Added Today in the tracker sidebar and mobile selector. It combines authorized local facts, explains priorities, and keeps spending opt-in and sleep targets temporary. Reused existing permissions, masking and tracker pages. Added translations and regression coverage. Four navigation tests depended on the wall clock matching their fixture date. They now set the clock explicitly.

Synthetic checks passed including 28 independent composition scenarios, seven Today tests and Chromium at desktop and mobile widths in a non-India time zone. Desktop tracker, dashboard and intelligence run passed 358 with seven skipped before adding four selector tests. Docker tracker and intelligence passed 271 and Docker-tagged checks passed 38. Running the desktop-only dashboard tests in Docker mode also produced 50 failures. The intended project filters passed. No real accounts, real phone, screen reader or packaged desktop verification. No deployment.

## 2026-12-26 · Personal intelligence, increment A: permission and local facts (PR #13)

The first step towards a Today briefing: a private way to work out facts from the four trackers, and nothing that uses them yet. Off by default. Behaviour is in `docs/architecture/personal-intelligence.md` and the reasons are in [ADR 0096](docs/adr/0096-tracker-facts-are-worked-out-locally-under-a-permission-per-account.md).

**What changed**

- One authorized read. The code behind the tracker pages moved out of `trackers/routes.py` into `accounts.py` and `reading.py`, and the facts use the same function. Its rules did not change.
- Permission for each tracker, bound to the connected account. Switches are encrypted beside the accounts. No database change and no new dependency.
- 31 typed facts with unit, dates, quality and provenance, over four private routes. Nothing is stored.
- Settings > Personal intelligence, in ten languages: the switches, what each tracker's facts use, and Show facts.
- Settings on a phone: the list of pages sits above the page. It took 200 of 343 pixels beside it.

**Decisions**

- Facts are read when asked, one tracker at a time, and never come back by themselves after a permission, an account or a look ends. A store would need its own encryption, retention and purge, and nothing needs it yet.
- "Clear facts" is on each tracker rather than one button for all, because nothing outlives the page.
- Cloud summaries, background work and writes are refused in code, without a setting. ADR 0096 does not authorize sending tracker information anywhere.

**Found and fixed while building**

- A read that crossed midnight in India was labelled with the new day, on the tracker pages too. It is now dated by the moment it was asked for.
- The reviewer's early run on unfinished code found that facts could pass to a later permission: an account replaced and allowed during a read, or a permission withdrawn and given again. Each permission now has a revision of its own, and facts are published only if the very same one still stands.
- Neither the tracker tests nor the new ones had the `unit` marker that CI selects by, so CI would have skipped them. They have it now.

**Failed before.** Midnight: 1 of 1. Later permission: 3 of 3 here and 2 of 5 boundary cases in the independent suite. With each safeguard removed in turn, tests failed for the policy check after a read (4), the consent check after a read (1), the pinned connection (4), the date of a read (1), the refused purposes (3) and an unreadable policy (6).

**Checks on the final code.**

| Suite | Passed | Skipped | Failed |
|---|---|---|---|
| Backend unit, with the public Study page | 6038 | 21 | 0 |
| Of those, trackers and personal intelligence | 136 | 0 | 0 |
| Backend integration, in seven parts | 2128 | 258 | 0 |
| Desktop frontend | 1949 | 57 | 0 |
| Docker-tagged frontend | 57 | 0 | 0 |
| Independent foundation suite | 31 | 0 | 0 |

The independent tracker acceptance suite passed too. Both independent suites ran unchanged. Skipped backend tests need a staged opencode, the embedding, document or speech models, or Windows. The backend parts were first run in an environment without the repository's own manifest package and with the backend not on the path of fresh processes; the tests this stopped were run again with both and passed. Type check, ESLint, Prettier on `src` and `translations`, translation verify (2,499 keys, ten languages), Ruff, `scripts/check_docs.py`, and the desktop and Docker-mode builds passed. The Electron, headless and website suites did not run, as nothing in them changed.

**Browser check.** Chromium with the real API over invented sources in a separate data directory, at 375, 390, 768, 1024, 1280 and 1440 px in light and dark, and in all ten languages. Nothing is asked at the start or when Settings opens; one request per question; nothing in browser storage. Facts went when they were cleared, when Settings closed, and when a permission was withdrawn, given anew elsewhere, or lost with its account or the session. Keyboard order, focus rings and contrast (4.58:1 at the lowest) were measured. No requests went to other hosts.

**Not done.** No real account was read. No screen reader, phone, packaged app or container. No briefing, planner, calendar or model.

**27 December · Independent review follow-up.** A queued facts request could contact a tracker after withdrawal, and a withdrawal during calculation could still return facts. Recheck the original grant under the account lock and after token refresh. Revalidate the account, host, grant and India day after building the result. Ordinary tracker reads and Gym writes retain their existing behavior.

All nine new regressions failed before the fix and passed afterward. Tracker and intelligence backend suites passed 145 tests including the optional Study comparison. The unchanged 31-case independent suite, two additional withdrawal probes, synthetic tracker browser and Gym checks, and Ruff passed. No live writes or deployment. Full application suites were not rerun for this backend follow-up.

## 2026-12-26 · PR #12 merged after live validation

- Merged into `main` at `727292e`. The merged files are the same as the reviewed head `f5dffc1`.
- The independent reviewer ran that head on the owner's Mac with the existing connections, read-only. All four reads were live, passed the interface's reply checks and agreed with their summaries and with the sources: study progress, the LeetCode queue, steps and sleep, this week's workouts, and spending by day, week, category and month. Signed-out requests were refused for all four, and all six pages opened. Only pass or fail was recorded.
- Not covered: a real workout submission, and a night with a saved correction, as none fell in that week.

## 2026-12-26 · Second review fixes (PR #12)

- Gym confirmation now needs a named Health reading. The server requires that same connection under the Health lock before any upstream request. Omitted and null IDs previously reached a replacement account. Empty IDs previously returned an application error. All three now fail validation with HTTP 422. A mismatched ID still returns invalid. Older clients need an update before logging workouts.
- Returning to Expenses 50 seconds after a read previously restarted the poll timer. It now schedules the remaining 10 seconds. The browser probe saw the external disconnect by 75 seconds instead of holding the old value until the later poll.
- New route, form and timer regressions failed on d12a6dc and passed after the fixes. Tracker tests passed in the backend (48), desktop (239) and Docker frontend project (239). TypeScript, targeted ESLint and Ruff passed. The local synthetic harness now checks rejection of an unnamed workout and supplies a named connection for the success case. No live writes or deployments.

## 2026-12-26 · First review fixes (PR #12)

Codex reviewed 5e1af73, confirmed the pages and found four defects. Each was reproduced, then covered by a test that failed on the old code. The design did not change. The rules now in force are in `docs/architecture/trackers.md` and `docs/architecture/docker-access.md`.

| Finding | Root cause | Correction |
|---|---|---|
| **1, HIGH.** Tracker data survived a disconnect made elsewhere | A read was trusted for a minute, whoever was connected by then, and a reply did not say which connection it came from | What was read belongs to one unbroken look at the trackers. Going to the chat, hiding the tab or changing network access ends it, and nothing renders before the source answers again. Drafts, searches, filters and the sidebar count go with the account |
| **2, HIGH.** A failed session check opened the app | The gate treated "cannot ask" after a 401 the same as "cannot ask" at startup | The 401 itself takes the app off the page. Only a readable, newer yes brings it back; otherwise a recovery screen offers Retry |
| **3, MEDIUM.** Yesterday shown as today after midnight in India | Freshness was sixty seconds, whatever the date | The India day is part of the look and checked every second. An answer asked for before midnight is discarded |
| **4, MEDIUM.** Malformed replies accepted | Only types were checked | Whole non-negative paise and counts, real dates, Monday weeks, times with an offset, sleep status against minutes, and the totals the API guarantees |

**Decisions**

- One small API addition, `connection`: a random id per connection on live replies, which a workout sends back. Only the server knows at the moment of saving which account is connected. It is optional both ways and needs no migration.
- No polling was added, and no signal between tabs. An outside change shows at the next look, or within a minute on a page that stays open.
- Within one look, a failed refresh still keeps the last values with their time. They are never restored after a look ends.
- Dialogs, toasts and the installs feed moved inside the gate. They were mounted beside it, so an open one stayed on top of the lock.
- An unsent chat message is lost when the app locks. Saved documents, chats and credentials are not touched.

**Also corrected.** A LeetCode fixture with five due reviews among zero reviews, which the stricter reader refuses. Four existing tests now hide the tab or return from the chat as a browser does, and expect the new read.

**Failed before.** The final tests, run on the source of 5e1af73: disconnection 19 of 24 tests, gym drafts 8 of 9, midnight 33 of 35, reply reader 30 of 42, malformed pages 4 of 17, lock 18 of 19. Dialogs and toasts (1 of 1) failed with them mounted beside the gate as before, and the connection id (4 of 4) before the API change. The rest of each set were guards that already held.

**Checks on the final code.** Desktop suite: 200 files passed, 6 skipped; 1919 tests passed, 55 skipped. Docker-tagged: 55 passed. Tracker tests in the Docker project: 237 passed. Backend trackers with the public Study page: 45 passed, none skipped. The independent acceptance suite passes unchanged; on 5e1af73 it reported five failures. Type check, ESLint, Prettier on `src` and `translations`, translation verify (2,443 keys, ten languages), Ruff, `scripts/check_docs.py`, and the desktop and Docker-mode builds passed.

**A test that is not reliable.** "shows a plugin call's inputs on the step it asks about" in `features/agent/agent-thread.test.tsx` fails when the machine is busy: it reads the inputs at once, and they arrive up to 32 ms after the approval. It failed in both runs of two shards together, and in 4 of 10 busy runs on 5e1af73 too. It was left alone, because this PR does not touch that feature.

**Browser check.** Chromium with the real API over invented sources in separate data directories. New: 84 checks of an account disconnected by another client, a lost session with the access service failing or unreachable at 375, 390, 768, 1024, 1280 and 1440 px in light and dark, and midnight into a Monday and into a new year in four time zones. Every change to the page was recorded, and none showed old values. The earlier checks of layout, languages, zoom, contrast, keyboard and hidden amounts were repeated without a problem.

**Not done.** No real account, workout, screen reader, phone, packaged app or container. The website's own tests did not run, as its packages are not installed here; one paragraph of its Docker access page changed.

## 2026-12-26 · Native tracker pages (PR #12)

The four merged detail endpoints now have an interface. Overview became a daily page of priorities and snapshots; Study, LeetCode, Health, Gym and Expenses each got a full page. What they do is in `docs/architecture/trackers.md`.

**Decisions**

- Every read asks for details, Overview included. Each snapshot shows a detail field, and one reply then serves both Overview and the page behind it.
- Last values stay on screen, dated, through a failed refresh on the same India day. Before, a failure cleared them. Losing access still clears at once.
- The project reference of a connection form is remembered while the app is open; the key never is.
- Charts are plain HTML. No dependency was added.
- UI UX Pro Max: its data-dense dashboard style, accessibility and chart rules were used. Its landing-page pattern, palette and fonts were not, because SurfSense has its own design system.

**Files.** New under `features/trackers/`: `overview/`, `study/`, `leetcode/`, `health/`, `gym/`, `expenses/`, `charts/`, `connection/`, `use-tracker-source.ts`, `tracker-readings.ts`, `india-time.ts`. Removed `tracker-card.tsx`. The dashboard makes room for a tracker page. Backend: tests only, no module changed. All ten catalogs updated.

**Found and fixed while building**

- The status role sat on a heading and removed it from the heading list of screen readers.
- The page list's arrow stayed visible beside Back to chat on wide windows.
- Snapshots of Health and Expenses were cramped, and "Processing" ran over the next chart column.
- Muted text on a workout day in dark mode had 4.28:1 contrast; it now passes 4.5:1.
- The day table overflowed on a phone in Russian.
- A source with refused network access offered Set up on Overview; it now offers Review access.
- Docker's sidebar toggle stayed in the tree in a narrow window, where it does nothing.

**Checks on the final code.** Desktop suite: 197 files passed, 4 skipped; 1816 tests passed, 35 skipped. Docker-tagged: 35 passed. Tracker tests in the Docker project: 134 passed. Backend trackers with the public Study page: 41 passed, none skipped. Type check, ESLint, translation verify (2,440 keys, ten languages), Ruff, desktop and Docker-mode builds passed. Prettier passes on the changed files; `eslint.config.js` and `pnpm-workspace.yaml` already failed it. An earlier run of several suites at once had timeouts; each of those files passed when run without the competition.

**Browser check.** Chromium, the real API over invented sources in a separate data directory. Every page, connected, in light at 375, 390, 640, 768, 1024, 1280, 1440 and 1920 px and at 200% zoom; in dark, and disconnected, at 390 and 1440 px; in all nine other languages at 390 and 1280 px; Overview with the sidebar closed. Expired, refused, failed, stale and loading states at 390 and 1280 px, with those replies simulated in the browser. No sideways scrolling, clipped text, script errors or requests to other hosts. Text contrast, tab order, focus rings and the gym form by keyboard were checked by script at 1280 px.

**Not done.** No real account was read and no real workout was written. No screen reader, real phone, packaged app or container was used.

## 2026-12-26 · Third review fixes (PR #7)

Codex confirmed the three earlier fixes at 7c3bce6 and found two more request lifecycle defects.

- **Refresh not cancelled after a reused read (MEDIUM).** The one-minute reuse returned before the cleanup was registered. The cleanup is now always registered, so leaving the page cancels a later manual refresh. The reuse and the protection of sent writes are unchanged.
- **Hidden Health read after a workout save (MEDIUM).** A save now marks earlier Health reads as outdated instead of reading directly. A showing card reads again at once; a hidden one waits until Health, Gym or Overview opens. A read that began before the save is cancelled and cannot restore old totals.
- **Label regression from 7c3bce6, found while testing.** The workout duration text had taken over the message key of the form's Minutes label in all ten catalogs, so other languages showed the label in English. The duration now has its own key, `trackers_gym_duration_label`, and the original labels are restored. The workout test now fails on any message that cannot be formatted.
- Five new tests cover the two lifecycle defects. All five fail on the 7c3bce6 code. The label check also failed before its fix.

Checks on the final code: desktop suite, run as two shards, 179 files passed and 4 skipped, 1707 tests passed and 32 skipped. In the Docker project, 28 tracker tests and 2 Docker-tagged dashboard tests passed. Backend tracker tests: 12 passed. Translation verify, type check, ESLint and Prettier on the changed folders, the desktop Vite build, `scripts/check_docs.py` and `git diff --check` all passed.

Not run: the Docker-mode build and the other Docker-tagged tests, a browser session, live tracker data.

## 2026-12-26 · Second review fixes (PR #7)

Codex confirmed both earlier HIGH fixes at 6fcfa61 and found two more defects and a stale doc line.

- **Gym list always empty (HIGH).** The API returns workouts in `values.gym`; the card read a top-level `gym`, and the test fixture had the same mistake. The card, its types and the fixtures now use the real envelope. A backend route test pins that envelope. The API did not change.
- **Refresh stuck disabled (MEDIUM).** Leaving a page during a manual refresh cancelled the read but left the button busy, and the one-minute reuse then skipped the read that would have cleared it. The busy state now follows whatever request is still open. Only reads are cancelled on leaving; a connect or disconnect already sent still settles and shows its result.
- **Docs (LOW).** `docs/architecture/trackers.md` no longer says reopening retries all four.
- Four of the new frontend tests were run against the 6fcfa61 card and failed there: envelope, interrupted refresh, disconnect and connect during navigation. The rapid-navigation test passes on both versions and is a guard only.
- Correction: the PR text said a 375 px window cannot be reached. That may hold for the desktop window, but Docker mode runs in a browser. The shell's minimum width is 1168 px, so narrow browsers are an open layout problem.

Checks on the final code: desktop suite, run as two shards, 179 files passed and 4 skipped, 1702 tests passed and 32 skipped. Docker-tagged tests: 32 passed. Tracker tests in the Docker project: 23 passed. Backend tracker tests: 12 passed. Translation verify, type check, ESLint and Prettier on the changed folders, ruff check and format, and the desktop and Docker-mode Vite builds all passed.

Not run: a browser session, live tracker data, the full Python suite, a container.

Next, as separate PRs: the action-first Overview, then the Study, LeetCode, Health and Expenses detail pages.

## 2026-12-26 · Review fixes and Gym page (PR #7)

Codex requested changes on PR #7 at a37f3e2. Changes:

- **Hidden requests (HIGH).** Each card reads and polls only when its page shows it. Opening Study read one source, not four. Overview reads all four. Visibility changes and the one-minute poll refresh only the open source. Returning to chat stops polling. Unmounting stops it too. A read made within the last minute is reused on return; Refresh all always reads; a read still in flight is not duplicated.
- **Credential retention (HIGH).** A connection form closes whenever the card's scope changes, so the credential input unmounts. This also covers leaving for chat and cancel. Nothing is persisted. Gym drafts are kept across pages.
- **Gym page.** Added to the sidebar group. It reads the Health connection once. It lists this week's workouts, newest first, and keeps the logging form. Workouts come from the existing check-in data; unknown kinds show as Other. The backend health summary gains a `gym` list. No migration was applied.
- **Not done, follow-up PRs.** Action-first Overview. Study, LeetCode, Health and Expenses detail pages; each needs adapter work listed in `docs/architecture/trackers.md`. Browser and narrow-window verification. Restoring the selected page after reload.

Checks that ran:

- Desktop `pnpm test`: 179 files, 1698 passed, 32 skipped.
- Desktop trackers and dashboard: 12 files, 105 passed, 2 skipped.
- Docker `pnpm test:docker`: 15 files, 32 passed.
- `pnpm translations:verify`, `tsc -b`, ESLint on the changed folders, Prettier check: all passed.
- Production build and Docker-mode build: both passed.
- Backend `pytest tests/unit/trackers`: 11 passed (run in the project's own environment, not the isolated fallback). `ruff check` and `ruff format --check`: passed.
- `scripts/check_docs.py`: 204 files, 0 problems. `git diff --check`: clean.

Not run: no browser session. The app was not started, because the local launcher uses the owner's private data and sign-in. Responsive widths, light and dark modes and keyboard focus are unverified. No live tracker data was read.

## 2026-12-26 · Native tracker pages in the sidebar

- The Trackers dialog is replaced by a Trackers group in the sidebar: Overview, then Study, LeetCode, Health and Expenses. Choosing a page shows it in the main column. Choosing a chat, New chat or Back to chat returns to the chat, which stays mounted behind the pages so a streaming reply keeps running.
- Cards read and poll only while their page is open. Switching pages keeps the gym draft and makes no requests.
- Files: `tracker-page.tsx`, `tracker-card.tsx` (moved from the dialog, now takes `active`), `tracker-nav.tsx`, `tracker-sources.ts`. Removed `trackers-dialog.tsx` and its tests. `left-sidebar.tsx` gets a `trackerNav` slot. `dashboard-page.tsx` holds the view state.
- Message keys: added `trackers_nav_group_label`, `trackers_nav_overview_label`, `trackers_page_back_button`; removed `trackers_dialog_title` and `trackers_tabs_all_label`. All ten catalogs updated.
- Checks that ran: `pnpm translations:verify` passed. `tsc -b` passed. ESLint on the changed folders passed. Prettier check passed. Desktop tests for trackers and dashboard: 12 files, 95 passed, 2 skipped. Full desktop `pnpm test`: 179 files, 1688 passed, 32 skipped. Docker `pnpm test:docker`: 15 files, 32 passed. Docker tests for trackers: 9 passed. Production build and Docker-mode build both passed; the build only shows the existing large-chunk advisory. `scripts/check_docs.py`: 204 files, 0 problems. `git diff --check` clean.
- Not run: the running app was not opened in a browser, so the layout, keyboard focus and light and dark modes are unverified. The Python tracker suite was not run because nothing in `modules/trackers` changed. No live source was read, so the panel's totals are still unverified against the source apps.
- Waits for the owner: a visual check on the owner's Mac, and the same comparison of totals as before.

## 2026-12-26 · Project guide and work log

- Rewrote instruction.md as a starting point for any LLM: what the project is, a map of the code, how to work, the tracker rules and how to verify. The earlier rules are kept.
- Added the "Now" section and the logging rules above.
- AGENTS.md now says to commit, push and open a draft PR without being asked, as the owner requested on this date. It said the opposite before. Merging still needs approval.
- Documentation only. The docs check passed and every path named in instruction.md exists. No app tests were run.

## 2026-12-26 · Study dossier details

- Expose topic progress for the 50 questions in nine Study Sprint patterns. The default summary stays unchanged.
- 11 isolated tracker tests passed with synthetic data. Ruff passed. No live data, UI checks or full backend suite.
- Independent review of PR #9 after merging main with PR #7. All nine topics and 50 questions, with order, difficulty and must-do flags, equal the source page at 9a02590, which is still its latest version.
- Added an opt-in test that compares the mapping with the source page. It passes on the current page and fails when two questions are swapped. It is skipped unless STUDY_SPRINT_INDEX is set. No defect was found in the adapter.
- 16 tracker tests passed and the opt-in one was skipped, in the project's own environment, with Ruff. The opt-in test passed when run with the page. Live data, UI and the full backend suite were not run.

## 2026-12-26 · Gym logging switched on

- With the owner's approval, the health_append_gym function was installed in the live health database and the companion Sentry Health PR #13 was merged. This replaces the "not installed" and "live database has not been changed" notes below.
- The function was tested with an invented session that was then rolled back. A retry did not create a duplicate. The panel's button has not been used with a real session yet.
- No code changed in this repository.

## 2026-12-26 · Expense analytics details

- Group account spending by category, day, week and month, using the ordered merchant rules from Expense Filer a4b446c. The default summary stays unchanged.
- 12 isolated tracker tests passed with synthetic data. Ruff passed. No live data, UI checks or full backend suite.
- Independent review of PR #10 after merging main with PR #7. The adapter was compared with the owner's own functions from Expense Filer a4b446c on 3,000 invented data sets. Current-month total, purchase count, daily, monthly and category amounts are equal in all of them. Daily, weekly and category sums equal the month in all of them.
- Correction: the default summary does change. The old one differed from the source in 92 of those 3,000 sets, because it did not apply all merchant rules before cash matching. This PR fixes that.
- Fixed: a debit filed under a source label for incoming money, such as Cashback & refunds, was reported as Other (MEDIUM). Totals were not affected.
- 16 tracker tests passed in the project's own environment, with Ruff. The label test failed before the fix. The comparison was a one-time check and is not in the repository. Live data, UI and the full backend suite were not run.

## 2026-12-26 · Tracker integration

- Reviewed dashboard navigation, network consent, encrypted storage and the four source schemas. Proposal in PR #1. The owner chose independent development here while retaining the fork network and existing PRs.
- Built authenticated reads for study progress, scheduled reviews, health and gym totals, and spending. The native panel refreshes on open, on demand, on return to the tab and every minute while visible.
- Added a confirmation step for gym sessions. The companion health branch adds a retry-safe database function and workout logging. All 123 Sentry app tests and 57 server tests passed. The live database has not been changed.
- Eight isolated tracker API and adapter tests passed with synthetic data and mocked HTTP. No account sessions, production records or external AI calls were used.
- Pending owner setup includes Supabase OAuth redirects, individual sign-ins, LeetcodeAgain credentials and review of the optional gym migration. Live personal totals remain unverified.

### LeetCode due queue

- Added opt-in due problem details to the existing authenticated read. Overview counts and review schedules stay unchanged.
- Eleven isolated tracker tests passed with synthetic responses, including nested queue data, India dates and privacy. Ruff passed. No live account reads, UI changes or full backend suite.
- Standardized the unmerged request flag on include_details=true across the four source PRs.
- Independent review of PR #8 against LeetcodeAgain 380231b, after merging main with PR #7. Both route tests from the merge conflict are kept.
- Fixed: problems tagged as a friend's were counted and queued as the owner's (HIGH). LeetcodeAgain leaves them out of its due list, emails and progress. This also corrects the default summary, so its counts can drop.
- Fixed: problems due on the same day were ordered by name, so the first three could differ from LeetcodeAgain (MEDIUM). They now follow the due time.
- 24 tracker tests passed in the project's own environment, with Ruff. The two new behaviour tests failed before the fixes. Live data, UI and the full backend suite were not run.

### Panel verification

Desktop dashboard and tracker tests passed 89 cases with two Docker-only cases excluded. Running Docker-only dashboard tests in their intended project passed both. Three tracker tests also passed against the Docker frontend configuration. All ten locale catalogs passed structural checks. The production frontend build passed with Vite's large bundle advisory. This is not a test of a running container or connected accounts.

### Independent project and desktop follow-up

- PR #3 routes development and review to froster02/SurfSense only. The GitHub fork relationship remains intact. Use the locally built image after integrating that PR. No signed release is available.
- Ownership checks passed 62 Electron cases and 111 frontend cases. Installer dry runs passed 34 cases with seven platform skips. Compose configuration resolves froster02/surfsense:local.
- A per-launch API header now protects the desktop panel. Only requests from the main Electron frame to its own local tracker routes receive it. OAuth callbacks still require a pending verifier. The sidecar suite passed 20 tests. Electron type checking passed.
- The isolated Python suite now has nine passing tests. The panel passed four tests in each of the desktop and Docker configurations, including opening the authorized sign-in link. The full Python environment and packaged Electron app have not been run.

### Tracker sign-in callback

- With a SurfSense password set, the access service answered 401 to /api/trackers/oauth/finish. The return from Supabase is cross-site, so the Strict session cookie is absent and no GitHub sign-in could finish. The callback now passes without a session, like the plugin and ChatGPT callbacks. Every other tracker route still needs one.
- Checked the live Supabase projects read-only: the functions, row policies and stored shapes match what the study, health and expense adapters expect. No personal values were read. The health_append_gym function is not installed, so gym logging reports a missing migration.
- Live GitHub sign-ins now finish for all three Supabase cards, and Expense Filer loads. Study and Health got 404 (PGRST205, PGRST202): that project exposes an api schema besides public and requests without a profile header go to the first exposed schema. Every Supabase data request now names public. Nine tracker tests pass in a minimal environment, and four of them fail without the change.
- Study, Health and Expense Filer cards load live on the owner's Mac. LeetcodeAgain waits for its key.
- Added a links row for trackers without an API, read from trackers/links.json in the data directory. Ten tracker API tests, 92 desktop frontend tests and six Docker-mode panel tests pass, with type check, lint and 2,262 keys in ten languages.
- Totals still need the owner's comparison with the source apps.

### Tracker tabs

- Every tracker has its own tab in the panel, after All. Live cards can carry a button to their own app, set by an optional source in trackers/links.json.
- Framing the apps was tried in the owner's Chrome: claude.ai, LeetcodeAgain and Sentry Health refuse it. Study and Expense Filer load, but Expense Filer shows its sign-in page, because a framed app does not share the sign-in of its own window.
- Ten tracker API tests, 96 desktop frontend tests and ten Docker-mode panel tests pass, with type check, lint and 2,264 keys in ten languages. The full suites were not run.

## 2026-12-26 · Health and sleep details

- Show seven dates of steps and sleep with source freshness while keeping gym totals on the Monday week. The default summary stays unchanged.
- 13 isolated tracker tests passed with synthetic data. Ruff passed. No live data, UI checks or full backend suite.
- Independent review of PR #11 after merging main with PR #7. The conflict is resolved by moving the workout list into _health_summary, so the summary and the detail read both return values.gym for the Monday week.
- Fixed: one saved correction outside the recorded night made the whole Health detail unavailable (MEDIUM). A later import can shorten a night after it was corrected. The correction is now cut to the night, and only a night it misses entirely shows as missing.
- The sleep history was compared with Sentry Health's own functions at e6013ce on 4,000 invented data sets, 28,000 days. Steps are equal on every day. Sleep differs on 119 days, all corrections that miss the night: Sentry Health shows zero and this shows unknown on purpose.
- 18 tracker tests passed in the project's own environment, with Ruff. The two correction tests failed before the fix. The comparison was a one-time check and is not in the repository. Live data, UI and the full backend suite were not run.
