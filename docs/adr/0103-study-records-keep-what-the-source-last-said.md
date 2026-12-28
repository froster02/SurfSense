# ADR 0103: Study records keep what the source last said, so an import can repeat

- **Status:** Accepted
- **Date:** 2026-12-28
- **Source:** The approved FrostOS roadmap, item 08. Made by Claude while Codex was away, and open to Codex's review.

## Context

Study Sprint stays in use until the switch, so its progress is imported more than once: first to compare, last to catch up. Between two imports the owner may already edit in FrostOS. The source saves by page, and in four pages by position, so an import must not decide by time or place.

## Decision

1. **PostgreSQL holds Study in a schema of its own, `study`,** with the records, receipts and rules of [ADR 0101](0101-an-edit-is-decided-once-by-the-server-and-conflicts-by-the-owner.md). The code that decides is the rehearsal's. Contents are encrypted with the install's secret.
2. **Everything is a record with a type:** goal, topic, material, question, progress, note or revision. Progress names its question and is not part of it, so new or reordered content cannot move or lose it.
3. **Each import keeps what the source said.** The next one compares with that. Nothing new in the source means nothing is done. A field that changed in the source and in FrostOS is a conflict and stays as it is in FrostOS.
4. **One import is one transaction,** and a preview is the same transaction without its end. What the preview shows is what the import does.
5. **The last import can be taken back.** Records edited since then stay and are named.
6. **A record missing from a later export stays.** An import never deletes.
7. **A store belongs to one GitHub account,** and so does an export. Neither is taken for another.
8. **The driver is an extra,** `trackers`, that only the Docker image installs. The desktop builds do not change.

## Consequences

- The app's container can reach the database, whose password it reads from a file.
- A dump of the database shows how many records there are, their names, versions and times. Names must say nothing private.
- A recovery gives the store a new identity, as it does for the rehearsal.

## Rejected

- **A table per type:** the sync rules would exist seven times, and every new field would be a migration.
- **Newest save wins:** the source has one time for a whole page.
- **Replacing everything at each import:** it would undo edits made in FrostOS.
