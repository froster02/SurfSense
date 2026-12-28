# Offline sync

How edits made on a device without a connection reach FrostOS once, and what happens when two devices disagree. Today it is a rehearsal on `/offline-check.html` with invented notes. No tracker uses it. The app shows its state and settles what is left under [Settings › Access](#in-the-app). It exists only with [one GitHub account](docker-access.md#one-github-account).

**Code:** [`backend/modules/sync/`](../../surfsense_local/backend/modules/sync/), [`frontend/src/features/offline/sync/`](../../surfsense_local/frontend/src/features/offline/sync/)
**Decisions:** [ADR 0101](../adr/0101-an-edit-is-decided-once-by-the-server-and-conflicts-by-the-owner.md), [ADR 0104](../adr/0104-a-device-joins-a-recovered-store-only-when-told-to.md)
**Also:** [Offline copy](offline-copy.md), which holds the records and the waiting edits

## One sync

```
session still holds? ──no──► every tab locks, edits stay encrypted
  │ yes
changes since the last place ──► kept on the device
  │
each waiting edit, oldest first:
  session still holds? ──► send the sealed bytes ──► applied ──► record kept, edit removed
                                                └──► conflict ─► record kept, edit waits for the owner
```

It runs when the page opens or comes back, when the connection returns, every minute while looked at, and with Sync now. One tab does it at a time for each store through Web Locks. Without them, two tabs send the same edits and the receipts keep the effect to one.

| Result | Meaning |
|---|---|
| `done` | Nothing waits |
| `undecided` | Some edits wait for the owner or were refused. The rest went through |
| `full` | No room on the device for what the server says. The edits stay, and are sent again |
| `offline` | No answer, or one in another form. Everything stays as it was |
| `signed-out`, `mismatch` | The session, the owner or the installation is not the one of this copy. The device locks |
| `other-history` | The server's store is not a continuation of this copy. Nothing is mixed |

## What the server answers

A device can hold a copy of more than one of the server's stores. Each copy is a space with records and waiting edits of its own ([`device-database.ts`](../../surfsense_local/frontend/src/features/offline/device-database.ts)), all under the one device key, so a lock closes them together. The space's name is in the route and sealed into every edit: the server refuses one that was made for another store.

| Route under `/api/sync/rehearsal` or `/api/sync/study` | |
|---|---|
| `POST /operations` | `applied` or `conflict`, with the record as it is now |
| `GET /records?after&history` | Records changed since a place, deletions included, 500 or about 1 MB at a time |

| Status | When |
|---|---|
| 403 | Not the owner, or not sealed by this device for this store and number |
| 404 | The install has no GitHub owner |
| 409 | The number already stands for another change |
| 412 | Another store, or an earlier one |
| 422 | Not an operation, or its result is not a record of a store that knows its records. The answer never quotes the content |

## When two devices disagree

| On this device | Meanwhile in FrostOS | Result |
|---|---|---|
| One field edited | Another field edited | Both kept |
| A field edited | The same field, same value | Nothing to do |
| A field edited | The same field, another value | The owner decides |
| Edited | Deleted | The owner decides. Yes brings it back with this device's values |
| Deleted | Edited | The owner decides |
| Deleted | Deleted | Deleted |

Records are shown as the server's last word with the waiting edits on top ([`synced-records.ts`](../../surfsense_local/frontend/src/features/offline/sync/synced-records.ts)). An open form is compared with what it was opened with, not with what the record became behind it.

## After a recovery

A [recovered](frostos-stack.md#recovery) server is another store, so a sync says `other-history` and mixes nothing. In Settings, **Use restored records** then goes on with it ([`recovered-records.ts`](../../surfsense_local/frontend/src/features/offline/sync/recovered-records.ts), [ADR 0104](../adr/0104-a-device-joins-a-recovered-store-only-when-told-to.md)):

| On this device | In the restored store | Result |
|---|---|---|
| A later version, or the same version with other content | The record | The owner decides |
| A record | Nothing | The owner decides |
| An earlier version | The record | The restored one counts |
| A waiting edit | Its record, as this device knew it or later | Sent and decided as usual |

The restored records are read whole first and then replace the others in one write. If the server stops answering before that, nothing has changed.

## In the app

**Settings › Access › Offline copy on this device** ([`device/`](../../surfsense_local/frontend/src/features/offline/device/)) works on the same copy as the check page. It appears only with one GitHub account, in a browser that opened a copy. It sends nothing by itself: only Sync now does.

- **Ready** is said only when the copy is open, [every record was read back](offline-copy.md#records-and-edits) and the browser holds the page that opens it offline. It gives the date and the time this ends. Every change of the copy is told to the browser's other tabs, so an open panel stops saying it the moment another tab starts a new download, and says it again only after that download was read back whole.
- **A conflict** shows both values for each field in question. Nothing is picked beforehand, and nothing is written until every field has a choice. A newer value from the server starts the question again. The choice counts only for the version it was made on: [`change-record.ts`](../../surfsense_local/frontend/src/features/offline/sync/change-record.ts) checks that in the same transaction that settles it. If another tab brought a newer one, nothing is written, the edit keeps waiting, and the panel shows the new value and asks again.
- **A refused edit** (409, 413, 422) is marked on the device, sent again at every sync, and can be discarded after a confirmation. Only that edit goes. A later edit of the same record stays and is decided on its own.
- **Private values** leave the page with a lock in any tab, and are hidden while the page is put away. Nothing here is logged, searched or sent to a model.

## Where it is kept

`<data folder>/sync/rehearsal.db`, one SQLite file apart from the app's database. Contents are encrypted with the install's secret. An answer is given only after the write reached the disk. A [recovery](frostos-stack.md#recovery) gives the store a new identity, so a device that synced after the backup notices. To end the rehearsal, stop FrostOS and delete the `sync` folder.

## Check it

```bash
(cd surfsense_local/backend && python -m pytest tests/unit/sync)
(cd surfsense_local/frontend && pnpm exec vitest run --project desktop src/features/offline)
(cd surfsense_local/acceptance && pnpm test)
python3 docker/frostos/test_restored_sync.py   # with the same packages
```

The last one needs the [Docker-mode build](offline-copy.md#check-it-in-chromium) and a Python with [`requirements.txt`](../../surfsense_local/acceptance/requirements.txt): the backend's environment, or the one `FROSTOS_PYTHON` names. It kills the browser and the server while they work, drops requests and answers, and runs two tabs and two devices.

## Known gaps

- Only the rehearsal syncs. The [Study store](study-store.md#routes) has the same routes on PostgreSQL, and the browser has a [space](#what-the-server-answers) for it, which the [Study page](study-store.md#on-the-study-page) syncs once something else has opened it. Nothing in the app does yet.
- After a recovery the owner answers record by record; there is no answer for all of them. If two devices changed the same record since the backup, the second to rejoin may lose its change to it without a question ([ADR 0104](../adr/0104-a-device-joins-a-recovered-store-only-when-told-to.md)).
- The check page cannot rejoin. Settings can.
- An edit of more than 384 KB is refused before it is kept. It holds the text before and after, so a note can be about half as long.
- The check page still asks about a whole edit and cannot remove a refused one. Settings can do both.
- A refused edit shows its values, not the server's reason, which the server does not give.
- Receipts are never cleaned up.
- Tried in Chromium only. See [Check a device](offline-copy.md#check-a-device).
