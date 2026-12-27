# FrostOS stack

The app's Docker container with two services beside it: PostgreSQL for the trackers this project takes over, and encrypted backups. It is for the owner's Mac. Private access from an iPhone goes through Tailscale on the Mac, not through a container.

**Code:** [`docker/frostos/`](../../docker/frostos/)
**Decisions:** [ADR 0098](../adr/0098-postgresql-holds-migrated-trackers-and-backups-leave-encrypted.md)
**Also:** [Docker](docker.md), [Docker access](docker-access.md), [the replacement plan](../proposals/frostos/README.md)

## Services

| Service | Holds | Reached by |
|---|---|---|
| `surfsense` | The app as [Docker](docker.md) describes it: chats, documents and settings in SQLite on `/data` | The Mac's loopback, then Tailscale |
| `postgres` | Migrated tracker records, on the volume `postgres_data` with page checksums | The `trackers` network only. No published port, and the network has no route out |
| `backup` | Nothing of its own. Reads both volumes and writes encrypted archives | Nothing. It calls PostgreSQL and Google Drive |

[`compose.yml`](../../docker/frostos/compose.yml) adds to the app's compose file and changes nothing for other installs. [`frostos.sh`](../../docker/frostos/frostos.sh) runs both files. It keeps everything private in `~/.frostos`, outside the checkout: `.env`, `secrets/`, `keys/`, `rclone/` and `backups/`.

## Setup

The owner's existing instance uses port 4929, so give this one its own ports until the switch.

1. Build the app image, once per version: `docker build --platform linux/amd64 -f docker/surfsense/Dockerfile -t froster02/surfsense:local .`
2. Run `docker/frostos/frostos.sh build backup`. It creates `~/.frostos`. In its `.env`, set `SURFSENSE_PORT=4931` and `SURFSENSE_HTTPS_PORT=4945`.
3. Run `docker/frostos/frostos.sh run --rm --no-deps backup new-key`. It prints the recovery key once. Save it in a password manager that opens without this Mac. It is not stored here, and no backup can be opened without it.
4. Run `docker/frostos/frostos.sh up -d`.

### Google Drive

1. In the owner's Google Cloud project, enable the Drive API and create a Desktop app OAuth client. rclone's shared client [is being retired](https://rclone.org/drive/#making-your-own-client-id). Publish the consent screen: in Testing, Google ends the permission after a week.
2. On the Mac, run `rclone --config ~/.frostos/rclone/rclone.conf config`. Name the remote `drive`, enter that client, and choose the scope `drive.file`, which reaches only files this client created.
3. Set `FROSTOS_DRIVE=drive:FrostOS` in `~/.frostos/.env` and run `up -d` again.

This permission is separate from Calendar and Gmail. The token stays in `~/.frostos/rclone`.

### Tailscale

1. Install Tailscale on the Mac and the iPhone, signed in to the same tailnet.
2. In `~/.frostos/.env`, set `SURFSENSE_ALLOWED_HOSTS` to `localhost,<mac>.<tailnet>.ts.net`. Leave `SURFSENSE_BIND` on `127.0.0.1` and `SURFSENSE_AUTH` empty, so the password still applies.
3. Run `tailscale serve --bg localhost:4931`. Do not use `tailscale funnel`, which opens the app to the internet.
4. `tailscale serve --https=443 off` stops it.

## Backups

One archive holds a `pg_dump` of the tracker database, a consistent snapshot of every SQLite file, and the app's other files, its secret included. Model weights, embedding models, the Office runtime, temporary files and the app's own migration backups are left out.

- **Encryption.** age encrypts each archive to the recovery key's public half. The Mac holds only that half, so the service cannot read its own backups.
- **Schedule.** A backup is due six hours after the last one, by the wall clock. A Mac that slept through several intervals makes one on waking. A failed backup or upload is tried again after 15 minutes.
- **Upload.** Only the encrypted archive leaves. It counts as uploaded once the size and checksum Drive reports match.
- **Late.** `docker/frostos/frostos.sh exec backup python3 -m frostos_backup status` shows the last good copy in each place and the last error. A copy older than seven hours is overdue, and `docker ps` then shows the service as unhealthy. So does a missing Drive setup.
- **Kept.** Every backup for a week, then one a day up to 30 days, and always the newest four. With Drive set up, old copies are removed only after a newer upload was verified.
- **Not covered.** Edits still waiting on a phone or another device.

`exec backup python3 -m frostos_backup now` runs a pass at once, for whatever is due.

## Recovery

This needs one archive, the recovery key and Docker. The original Mac is not needed.

1. On a clean installation, do setup steps 1 and 2. Do not start the app: a restore refuses a data folder or database that is not empty.
2. Download an archive from the Drive folder into `~/.frostos/backups`.
3. Run `docker/frostos/frostos.sh up -d --wait postgres`.
4. Run `docker/frostos/frostos.sh run --rm -T backup restore /backups/<file>`, paste the key, and press Return then Control-D.
5. Compare records, history and totals with the source before using the copy. Then run `new-key` for its own future backups and `up -d`.

The whole archive must decrypt before anything is put in place. A wrong key, a damaged file or a cut one stops there. The database is restored in one transaction.

## Tests

```bash
cd docker/frostos/backup && python3 -m unittest discover -s tests -t .   # schedule, retries, removal
docker/frostos/frostos.sh build backup && python3 docker/frostos/test_stack.py   # real containers
```

The second runs throwaway projects with invented records, publishes no port and uses a folder in place of Drive.

## Known gaps

- Nothing in the app reads PostgreSQL yet. The first tracker store arrives with Study.
- The app image exists for amd64 only, so Docker Desktop emulates it on Apple silicon. It has not been run that way, and local models may be too slow.
- The app does not show backup status. Only the command and `docker ps` do.
- Behind Tailscale the sign-in cookie lacks the `Secure` flag, because Caddy sees plain HTTP from the Mac.
- Google Drive, Tailscale, a sleeping Mac and a physical iPhone have not been tested.
