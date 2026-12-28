# ADR 0104: A device joins a recovered store when the owner says so, and asks about what only it has

- **Status:** Accepted
- **Date:** 2026-12-28
- **Source:** The approved FrostOS roadmap, item 08. Made by Claude while Codex was away, and open to Codex's review.

## Context

A backup is up to six hours old. After a recovery, a device can hold the only copy of what was changed since. It also has edits that were never sent. [ADR 0101](0101-an-edit-is-decided-once-by-the-server-and-conflicts-by-the-owner.md) refuses to mix the two stores, which left every device stuck.

## Decision

1. **The owner starts it,** on each device, after a sync has said that the server was restored. Nothing joins by itself: a recovery may have been made to get rid of a change.
2. **The restored records take the place of the device's,** all in one write, once every one of them has arrived. Until then nothing changes.
3. **What only the device has becomes a question,** in the same review as any conflict. That is a record the server has in an earlier version, in the same version with other content, or not at all.
4. **Waiting edits stay as they are** and are sent, and the server decides them. Those of a record in question become part of the question, so nothing is asked twice.
5. **Where the server is in a later version, it counts.** The device was behind before the recovery, or another device has gone on since.

## Consequences

- After a recovery the owner may have to answer once per record changed in the last hours, on the first device. The others then usually find nothing newer.
- If two devices changed the same record after the backup, and one of them has rejoined and gone past the other's version, the other's older change to that record is dropped without a question.

## Rejected

- **Sending back everything newer without asking:** it would undo a recovery made to get rid of a change.
- **Dropping the device's copy and starting again:** it would lose the last hours, and the edits still waiting.
- **Asking about every record that differs:** a device that was away for a week would ask about all that others changed.
