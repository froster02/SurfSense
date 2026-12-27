# ADR 0101: The server decides an edit once, and the owner decides a conflict

- **Status:** Accepted
- **Date:** 2026-12-27
- **Source:** The approved FrostOS roadmap, item 05, and Codex's requirements for it of the same day: one-time effects under retries, proof of owner and device, merging of independent fields, confirmation of conflicts, safe deletion, and a rehearsal apart from the real trackers.

## Context

The owner edits on a phone, in several tabs and on the Mac, often while the Mac is asleep. A request or its answer can be lost at any moment, and a tab or the server can be killed. Clocks on two devices disagree. Study, health and money records must neither be changed twice nor overwritten in silence.

## Decision

1. **An edit is an operation with a number of its own.** The device makes the number once and seals the operation as it was made, in the same write as the edit. A retry sends the same bytes.
2. **An operation says what the person saw and what they want,** field by field, with the version they were looking at. The server compares values, never clocks. A field nobody else touched is merged. A field that changed meanwhile is a conflict, and then none of that edit is applied.
3. **One transaction decides.** The changed record and a receipt with the operation's number are committed together. The same number again gets the same outcome and changes nothing. The same number for other content is refused.
4. **A conflict is final for its number.** The owner sees both sides and chooses. The choice is a new operation that saw exactly the values shown, so if the record changed again they are asked again.
5. **A deletion leaves a mark.** The content goes, the version stays. A late edit is a conflict and never brings the record back. Only a restore that saw the deletion does.
6. **The seal proves the device.** The operation is sealed with the key of [ADR 0100](0100-a-device-key-from-the-server-opens-the-offline-copy.md), bound to owner, device, store and number. The server derives the same key and opens it. The session is checked again before each send.
7. **The device removes an edit only in the write that keeps the server's answer.** An answer that never arrived, or in another form, leaves the edit waiting.
8. **A store has an identity.** The device keeps it with its place in the changes. A store that was replaced, or restored to an earlier point, is refused instead of mixed.
9. **The rehearsal is separate.** It has its own routes, its own file, `sync/rehearsal.db`, and its own stores in the browser. The store's name is part of the seal. No tracker reads or writes it, and only invented records go in.

A tracker gets its own store with its roadmap item, in PostgreSQL ([ADR 0098](0098-postgresql-holds-migrated-trackers-and-backups-leave-encrypted.md)). The rules above and their tests stay.

## Consequences

- A conflict stops later edits of the same record until the owner decides. Other records go on.
- Receipts are kept for good. One is a few hundred bytes.
- Proving the session before each edit costs a request per edit.
- Record names, versions and times are readable in the file, contents are not. Names must say nothing private.
- A restore must give the store a new identity. Until recovery does that, a restored store that has already grown past the device's place is not noticed.

## Rejected

- **Last write wins:** it needs clocks that agree, and it loses an edit in silence.
- **Merging text or numbers automatically (CRDT):** a wrong amount or weight that nobody chose is worse than a question.
- **Applying the fitting half of an edit:** the owner made one change, and half of it may be wrong alone.
- **Background Sync in the service worker:** [Safari does not have it](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API#browser_compatibility), so the iPhone would need the other way anyway.
