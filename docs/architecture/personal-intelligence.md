# Personal intelligence

Typed facts from the [trackers](trackers.md), worked out in SurfSense's own backend when the owner asks. Off by default. Why it is built this way, and what it may not do: [ADR 0096](../adr/0096-tracker-facts-are-worked-out-locally-under-a-permission-per-account.md). Today combines authorized facts locally. The planner supports optional Google availability. No model is called.

## Permission

The owner needs two switches in Settings > Personal intelligence: the feature, and the tracker. Sentry Health's covers Health and Gym, which are one account and one read. Permission to contact a tracker's host stays in [Settings > Network](egress.md) and is needed as well.

Switches are stored as `trackers/intelligence.enc` in the data directory, encrypted like the accounts and without a migration: whether the feature is on, and for each allowed tracker a grant of `{connection, revision}`. A grant holds for that connection only, so disconnecting, reconnecting or replacing an account ends it. Every grant gets a new revision when it is given, and all of them do when the feature is turned on or off. A file that is missing, damaged or from another installation secret counts as off.

[`policy.py`](../../surfsense_local/backend/modules/personal_intelligence/policy.py) answers one question, `refusal(policy, source, connection, purpose)`. The purposes are local facts, cloud summary, background and write. Only the first can be allowed.

## Routes

Private like the other tracker routes: launch key on the desktop, sign-in in Docker, same-origin, `private, no-store`. Docker prefixes them with `/api`.

| Route | Does |
|---|---|
| `GET /trackers/intelligence/settings` | `{enabled, sources}`; each of the four sources has `connection`, `allowed`, `revision` and `network`. Contacts no tracker |
| `PUT /trackers/intelligence/settings` | `{"enabled": bool}` |
| `PUT /trackers/intelligence/settings/{source}` | `{"allowed": true, "connection": id}` or `{"allowed": false}`. Allowing names the account the owner was shown; another one answers 409 |
| `GET /trackers/intelligence/facts/{source}` | One source's facts, by one read of that source |

Each facts request is for one source, so a slow or failing tracker holds up no other, and spending is read only when spending is asked for.

A facts reply has `status`, `provenance` and `facts`. The last two are null and empty unless the status is `live`.

| Status | Means | Source contacted |
|---|---|---|
| `live` | Facts under a permission that still stands | yes |
| `off`, `not_allowed` | The feature or this tracker is off, or another account is connected | no, unless it was turned off during the read |
| `disconnected` | No account | no |
| `expired`, `unavailable` | As on the tracker's page | yes |
| `stale` | The permission or the India day changed during the read. Ask again | yes |

Refused network access is a 403 with `egress_disabled`, as for the trackers.

## A read

[`current_facts.py`](../../surfsense_local/backend/modules/personal_intelligence/current_facts.py) checks the policy, reads through the trackers' own `read_tracker` pinned to the granted connection, and then checks again: the account is still connected, its host still allowed, the grant is the very same one, and the India day is the one the read was asked on. Allowed before and allowed after is not enough, because an account can be replaced, or a permission withdrawn and given again, in between. A queued read checks the original grant again after acquiring the tracker lock. If a token refresh occurs, the data request must pass the grant and network checks again. After calculating facts, the service rechecks the connection, network access, grant revision and India day before returning them. Withdrawal cannot recall a request already sent. Settings never wait for a read, so permission can be withdrawn while a source hangs.

## Facts

[`facts.py`](../../surfsense_local/backend/modules/personal_intelligence/facts.py) holds the closed list; [`sources/`](../../surfsense_local/backend/modules/personal_intelligence/sources/) derives them, one file per tracker. Each fact has `ref` (random, new on every read), `metric`, `value`, `unit`, `quality`, `start` and `end`, the India days it is about. `provenance` has `source`, `connection`, `policy_revision`, `fetched_at`, `imported_at` (Google's last import, Health only) and `expires_at`, the next midnight in India.

| Quality | Value |
|---|---|
| `recorded` | As the source has it |
| `corrected` | A night the owner corrected |
| `calculated` | Worked out here from the source's values |
| `pending` | Not there yet; no value |
| `missing` | Unknown; no value, never zero |

| Tracker | Facts |
|---|---|
| Study Sprint | Completed, total, remaining, percent, must-do left, completion by topic, the next question by the Study page's rule. Questions carry no id, as the source's ids are positions |
| LeetcodeAgain | The owner's problems, mastered, due, overdue, the oldest due date, and the queue in the source's order, so its first three come first. A friend's problems are left out |
| Sentry Health | Last night, the latest measured night, the average over measured nights of seven and their count, today's steps, the average over full days with steps and their count |
| Gym | Since Monday: sessions, minutes, active days, the latest day, sessions and minutes by type |
| Expense Filer | In paise: this month, its purchases and categories, the largest category, up to six months, and the last full month against the one before. No payee, account, note or single purchase |

A month the source has no row for is unknown, and one with rows but no spending is zero. Fractions of a minute are kept. Text from a source is only ever a value.

## The settings page

[`features/personal-intelligence/`](../../surfsense_local/frontend/src/features/personal-intelligence/) has the switches, what each tracker's facts use, and Show facts. Opening Settings, or this page, contacts no tracker. Show facts reads one tracker once. Nothing is read again until asked.

Facts live in the component that shows them, not in the query cache or browser storage. Taking it off the page is what clears them, and that happens on Clear facts, on closing Settings, when a switch is turned off (at once, before the backend answers), when a [look](trackers.md#pages) ends, and when the [app locks](docker-access.md#when-a-request-is-refused). While facts are showing, the page checks its settings every ten seconds, from SurfSense alone, and drops them if the permission is another one, the host was switched off, or the check fails. Money follows the trackers' choice to hide amounts.

## Today

Open Trackers › Today. Personal intelligence opens the existing Settings section. The page waits for a fresh settings read, then requests authorized Study, LeetCode and Health facts independently. Expense Filer requires explicit selection on this page and visible amounts. A source checkbox controls this view only. It cannot grant access. A single Health response supplies both sleep and Gym. Refresh all repeats selected reads. A failed source can retry on its own.

The [selector](../../surfsense_local/frontend/src/features/personal-intelligence/today/compose.ts) returns action kinds and evidence references. It checks the source, connection, grant revision and India day before using a live reply. Due reviews come before unfinished Study work and optional spending review. Why shows the first three reviews in source order, with the full queue available on LeetCode. If both workloads exist and measured or corrected sleep falls below a target the owner entered, a pacing suggestion comes first. No target is assumed. Missing sleep never falls back to an earlier night. Gym counts are history only.

Today retains the target and selections only for the current view. Closing it, hiding the tab, entering Settings or crossing midnight starts a new view. The page rechecks settings every ten seconds without polling the external trackers. Changes in another window can take that long to be noticed. Nothing is written to a tracker, model, chat, calendar or planner.

## Tests

- `backend/tests/unit/personal_intelligence/`: permissions, facts against numbers worked out by hand, the life of an account and a permission, and the boundaries, including that nothing which runs a model or a job imports this or the trackers. `facts_contract.json` is the real routes' output for invented sources and what the frontend's tests render. After an intended change, rewrite it with `UPDATE_TRACKER_CONTRACT=1`.
- `frontend/src/features/personal-intelligence/`: the page, and its lock in Docker mode.

## Known gaps

- One installation has one owner. Everyone with access to it shares the connections and these switches, whatever workspace they use.
- A change made in another window reaches facts on screen within ten seconds, not at once.
- Restoring a backup of the data directory restores the switches in it.

## Weekly routine

Today shows the routine editor while personal intelligence is enabled. It starts with editable examples only. Save to use them. All times are in India. Days are ISO weekdays (Monday 1). Windows are half-open minute intervals. An end of 00:00 means the end of that day. Split overnight windows across two days. Protected time blocks availability. Focus expresses a preference and Gym defines training availability. A saved sleep target supplies the default for the temporary Today override.

GET and PUT /trackers/intelligence/routine use the existing private router. The owner stores one encrypted routine per installation. PUT requires the last revision (null on creation). A conflict leaves local edits visible until explicitly discarded. Disabling intelligence blocks access and retains the encrypted routine. No source reads, external services or schedule writes are required to edit a routine.

## Daily plan

With a saved routine, Today builds a local draft for this India day. The draft starts at the next whole minute when opened. Replan from now moves that boundary forward. It starts with the saved routine. [Calendar availability](calendar.md) is a separate on-demand read. No event is written. Times are suggestions. Mark finished work Done before replanning. The app does not detect work in progress.

The scheduler works in whole minutes. It unions available windows and excludes protected time. Place pinned blocks first. A conflicting pin stays unscheduled and reserves its time until edited. Then order by deadline, descending priority and stable task ID. Choose the first fitting start, preferring complete focus windows for reviews and Study. Gym requires a Gym window in the routine and never comes from a completed workout. Leave at least one configured buffer between blocks. Tasks are indivisible. This greedy algorithm can leave work unscheduled even when another arrangement would fit. Edit the pinned start, deadline or duration to resolve a conflict.

Open a row to edit it. Priority 3 is highest. A time of 00:00 in Finish by means the end of today. Unscheduled and completed tasks remain visible. Sleep can suggest gentler pacing without silently shortening work. Tracker tasks reference the current authorized evidence. Their changes live only in this draft and are discarded on a new read. Turning off a tracker removes its dependent suggestions. Manual tasks do not require tracker permissions.

Save manual tasks writes only user-entered tasks, including timing constraints and completion, via GET and PUT /trackers/intelligence/tasks. Never send the generated timeline, automatic suggestions or source references. The installation stores one encrypted file. A previous day's file is ignored and replaced on the next explicit save. No historical archive. Reloading another editor's changes requires discarding your own edits. Unsaved edits end with the view, including hide, lock, settings or navigation.
