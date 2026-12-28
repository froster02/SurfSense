# ADR 0098: PostgreSQL holds migrated trackers, and backups leave the Mac encrypted

- **Status:** Accepted
- **Date:** 2026-12-27
- **Source:** The approved FrostOS roadmap, item 02. The owner chose the scope of PostgreSQL on 2026-12-27.

## Context

The roadmap moves four trackers into PostgreSQL on the owner's Mac. The app itself runs on SQLite, in Docker and on the desktop ([ADR 0035](0035-docker-compose-runs-the-desktop-stack.md)). The records are personal, the Mac sleeps, and recovery must work without it.

## Decision

1. **PostgreSQL holds only migrated tracker records.** Chats, documents and settings stay in SQLite, so the desktop build and existing data do not change.
2. **It runs as its own container** on an internal network without a published port. The app keeps its single container.
3. **An added compose file, not a changed one.** Installs without the trackers get no new service. FrostOS is a Compose project of its own, so its volumes, ports and image are never those of a SurfSense already on the machine.
4. **Backups are encrypted to a public key.** The private half is shown once and kept by the owner. A stolen Mac, Drive account or backup folder does not open a backup.
5. **One archive for both stores,** so a restore brings back the tracker records with the app's files and secret.
6. **Schedules use the wall clock.** A timer that counts running time would drift with every sleep.
7. **Private access is Tailscale Serve on the Mac.** The app stays on loopback, and no container holds a Tailscale key.
8. **The app runs emulated on Apple silicon, for now.** Its image is amd64 only. A native arm64 build is out of scope until a smoke test on the Mac shows it is needed.

## Consequences

- Losing the recovery key loses every backup. Nothing can recover it.
- The two stores are read moments apart, not in one transaction. Nothing may depend on both agreeing to the second.
- Restores need the same PostgreSQL major version or a newer one.
- The owner needs their own Google OAuth client.

## Rejected

- **The whole app on PostgreSQL:** a rewrite of storage and search that the desktop build cannot use.
- **A passphrase stored on the Mac:** whoever takes the Mac would have both the backups and the key.
- **`rclone crypt`:** its key would sit beside the token in the same file.
- **Continuous archiving:** the roadmap asks for six hours, and a full copy of this size is simpler to restore.
