# Study store

Where the owner's Study goals, content and progress go when they move from Study Sprint into FrostOS. Today it can be filled and emptied by hand, with invented records only, and a device can keep a copy of it and sync. No page shows it or opens such a copy yet. Study Sprint stays the source.

**Code:** [`backend/modules/study/`](../../surfsense_local/backend/modules/study/), on the rules in [`backend/modules/sync/decisions.py`](../../surfsense_local/backend/modules/sync/decisions.py)
**Decisions:** [ADR 0103](../adr/0103-study-records-keep-what-the-source-last-said.md), [ADR 0098](../adr/0098-postgresql-holds-migrated-trackers-and-backups-leave-encrypted.md)
**Also:** [FrostOS stack](frostos-stack.md), [Offline sync](offline-sync.md), [the migration preview](../../scripts/study_migration/README.md)

## Records

| Type | Says |
|---|---|
| `goal` | Title, order, archived or not |
| `topic` | Its goal, title, order and what the page says about all of it |
| `material`, `question` | Their goal and topic, title and order. Where the source has them: a text in Markdown, a link, labels such as a difficulty, minutes, the planned day and the kinds of answer it takes |
| `progress` | The item it is about, a kind such as `done` or `status`, and the value |
| `note` | The item and the text |
| `revision` | The item, the stage and the next day |

Each has a version and a place in the order of changes, as in [offline sync](offline-sync.md).

An answer is named `<kind>-<item>`, by the export and by every device. Two devices that answer the same question while offline then change one record, and the owner is asked if they differ.

| Kind | Value |
|---|---|
| `done`, `star`, `closed` | `true`, or the time of the tick in milliseconds |
| `status` | 1 learning, 2 mastered, 3 to revise. No record means not started |
| `rating` | 1 weak, 2 okay, 3 strong |
| `minutes`, `score`, `problem` | Minutes spent, a mock's score as text, the dealt problem's name in its link |
| `note`, `revision` | Records of their own type, above |

## Import

[`export.mjs`](../../scripts/study_migration/README.md#make-the-export) makes the file. It is JSON: `format` (`frostos-study-1`), `owner` (the GitHub account number) and `records`. [`export_file.py`](../../surfsense_local/backend/modules/study/export_file.py) has every field. A file with an unknown field, a record twice or a name that leads nowhere is refused whole, and the reason never quotes it.

```bash
study() { docker/frostos/frostos.sh exec -T --workdir /app/surfsense_local/backend surfsense .venv/bin/python -m modules.study "$@"; }
study preview < export.json   # the counts an import would give; writes nothing
study import < export.json
study undo                    # takes back the last import that changed something
```

| Count | Meaning |
|---|---|
| `added`, `changed` | Taken over |
| `unchanged` | The source says what it said last time. An edit made in FrostOS stays |
| `conflict` | Changed in the source and in FrostOS. FrostOS keeps its own, and the next import says it again |
| `undone`, `left` | Taken back, or edited since the import and therefore kept |

Only counts and record names are printed.

## Routes

`POST /api/sync/study/operations` and `GET /api/sync/study/records` work and answer as those of the [rehearsal](offline-sync.md#what-the-server-answers), behind the same sign-in and with the same proof of the device. An edit must be sealed for this store. What differs:

| Status | When |
|---|---|
| 404 | Also where the install has no tracker database, as in the desktop app |
| 412 | Also when the store belongs to another account |
| 422 | Also when the edit would leave something that is not one of the records above. Nothing of it is kept |
| 503 | PostgreSQL does not answer. The device keeps its edits and asks again |

Whether the item that a note or an answer names still exists is not checked, because undoing an import may take it away first.

## Check it

```bash
cd surfsense_local/backend && uv run --extra trackers pytest tests/unit/study
```

It starts a PostgreSQL of its own when one is installed, and is skipped otherwise. FrostOS Offline runs it on every pull request that touches it.

## Known gaps

- Text written straight into a page is not exported yet: most of the archived system design sprint, the interview round notes, the dossier's tips, the company table and the rules above each plan.
- No real capture has been exported or imported.
- No page opens the browser's `study` [space](offline-sync.md#what-the-server-answers). Real records may be kept there only after the [device check](offline-copy.md#check-a-device). A device cannot tell an install without a tracker database from a server that is away.
- A conflict of an import can be seen but not settled.
- Not tried inside the app's container, nor on the Mac.
