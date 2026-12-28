# FrostOS stack

The app's Docker container with two services beside it: PostgreSQL for the trackers this project takes over, and encrypted backups. It is for the owner's Mac. Private access from an iPhone goes through Tailscale on the Mac, not through a container.

**Code:** [`docker/frostos/`](../../docker/frostos/)
**Decisions:** [ADR 0098](../adr/0098-postgresql-holds-migrated-trackers-and-backups-leave-encrypted.md), [ADR 0099](../adr/0099-one-github-account-can-replace-the-docker-password.md)
**Also:** [Docker](docker.md), [Docker access](docker-access.md), [the replacement plan](../proposals/frostos/README.md)

## Services

| Service | Holds | Reached by |
|---|---|---|
| `surfsense` | The app as [Docker](docker.md) describes it: chats, documents and settings in SQLite on `/data` | The Mac's loopback, then Tailscale |
| `postgres` | Migrated tracker records, on the volume `postgres_data` with page checksums | The app and the backup service, on the `trackers` network only. No published port, and the network has no route out |
| `backup` | Nothing of its own. Reads both volumes and writes encrypted archives | Nothing. It calls PostgreSQL and Google Drive |

[`compose.yml`](../../docker/frostos/compose.yml) adds to the app's compose file and changes nothing for other installs. [`frostos.sh`](../../docker/frostos/frostos.sh) runs both files. It keeps everything private in `~/.frostos`, outside the checkout: `.env`, `secrets/`, `keys/`, `rclone/` and `backups/`.

**Apart from an installed SurfSense.** This is its own Compose project, `frostos`, with its own volumes, networks, image name and ports (4931 and 4945). `frostos.sh` names the project itself, so a `COMPOSE_PROJECT_NAME` left in the shell cannot join the two. It starts empty: nothing is read from, or moved out of, another installation.

## Setup

1. Build the app image, once per version: `docker build --platform linux/amd64 -f docker/surfsense/Dockerfile -t froster02/frostos:local .`
2. Run `docker/frostos/frostos.sh build backup`. It creates `~/.frostos`, with the ports and image name above in its `.env`.
3. Run `docker/frostos/frostos.sh run --rm --no-deps backup new-key`. It prints the recovery key once. Save it in a password manager that opens without this Mac. It is not stored here, and no backup can be opened without it.
4. Set up [Tailscale](#tailscale) and [GitHub sign-in](#github-sign-in). The app does not start without them.
5. Run `docker/frostos/frostos.sh up -d`.

### GitHub sign-in

Only the GitHub account `froster02` opens FrostOS. [`compose.yml`](../../docker/frostos/compose.yml) names it by its permanent number. No setting in `.env` or the shell changes that, sets a password or turns sign-in off ([Docker access](docker-access.md#one-github-account)).

1. On GitHub, under Settings › Developer settings › OAuth Apps, register an app. Its callback URL is `https://<mac>.<tailnet>.ts.net/access/github/callback`.
2. In `~/.frostos/.env`, set `SURFSENSE_GITHUB_CLIENT_ID`, `SURFSENSE_GITHUB_CLIENT_SECRET` and `SURFSENSE_ORIGIN=https://<mac>.<tailnet>.ts.net`.

To try it on the Mac before Tailscale is ready, use `http://localhost:4931` as the origin and in the callback URL.

### Google Drive

1. In the owner's Google Cloud project, enable the Drive API and create a Desktop app OAuth client. rclone's shared client [is being retired](https://rclone.org/drive/#making-your-own-client-id). Publish the consent screen: in Testing, Google ends the permission after a week.
2. On the Mac, run `rclone --config ~/.frostos/rclone/rclone.conf config`. Name the remote `drive`, enter that client, and choose the scope `drive.file`, which reaches only files this client created.
3. Set `FROSTOS_DRIVE=drive:FrostOS` in `~/.frostos/.env` and run `up -d` again.

This permission is separate from Calendar and Gmail. The token stays in `~/.frostos/rclone`.

### Tailscale

1. Install Tailscale on the Mac and the iPhone, signed in to the same tailnet.
2. In `~/.frostos/.env`, leave `SURFSENSE_BIND` on `127.0.0.1`. `SURFSENSE_ALLOWED_HOSTS` can stay empty: only the address in `SURFSENSE_ORIGIN` and this Mac are answered.
3. Run `tailscale serve --bg localhost:4931`. Do not use `tailscale funnel`, which opens the app to the internet.
4. `tailscale serve --https=443 off` stops it.

## Backups

One archive holds a `pg_dump` of the tracker database, a consistent snapshot of every SQLite file, and the app's other files, its secret included. Model weights, embedding models, the 3D files of exercises, the Office runtime, temporary files and the app's own migration backups are left out.

- **Encryption.** age encrypts each archive to the recovery key's public half. The Mac holds only that half, so the service cannot read its own backups.
- **Schedule.** A backup is due six hours after the last one, by the wall clock. A Mac that slept through several intervals makes one on waking. A failed backup or upload is tried again after 15 minutes. If the clock is set back, backups dated in its future are kept but count for nothing until the clock reaches them, and a new one is made at once.
- **Upload.** Only the encrypted archive leaves. It counts as uploaded once the size and checksum Drive reports match, and only for the destination in `FROSTOS_DRIVE` at the time. After a change of destination the status is overdue until the newest backup is there too. To move to another Google account, give the rclone remote a new name: the same name looks like the same destination.
- **Late.** `docker/frostos/frostos.sh exec backup python3 -m frostos_backup status` shows the last good copy in each place and the last error. A copy older than seven hours is overdue, and `docker ps` then shows the service as unhealthy. So does a missing Drive setup.
- **Kept.** Every backup for a week, then one a day up to 30 days, and always the newest four. With Drive set up, old copies are removed only after a newer upload was verified.
- **Not covered.** Edits still waiting on a phone or another device.

`exec backup python3 -m frostos_backup now` runs a pass at once, for whatever is due.

## Recovery

This needs one archive, the recovery key and Docker. The original Mac is not needed.

1. On a clean installation, do setup steps 1, 2 and 4. Do not start the app: a restore refuses a data folder or database that is not empty.
2. Download an archive from the Drive folder into `~/.frostos/backups`.
3. Run `docker/frostos/frostos.sh up -d --wait postgres`.
4. Run `docker/frostos/frostos.sh run --rm -T backup restore /backups/<file>`, paste the key, and press Return then Control-D.
5. Compare records, history and totals with the source before using the copy. Then run `new-key` for its own future backups and `up -d`.

The whole archive must decrypt before anything is put in place. A wrong key, a damaged file or a cut one stops there. The database is restored in one transaction.

Every device has to sign in with GitHub again after a recovery, also from a backup made before sessions were recorded. A session signed out after the backup was made would otherwise work again. The app's secret is restored as it was, so stored provider keys stay readable.

Then, on each device with an offline copy, press Sync now under Settings › Access and choose [Use restored records](offline-sync.md#after-a-recovery). It asks about whatever that device has and the backup does not.

## Tests

```bash
cd docker/frostos/backup && python3 -m unittest discover -s tests -t .   # schedule, retries, removal
python3 docker/frostos/test_isolation.py   # nothing shared with an installed SurfSense; starts nothing
python3 docker/frostos/test_owner_only.py   # no setting opens it another way; starts nothing
python3 docker/frostos/test_restored_sessions.py   # no earlier session opens a recovered copy; needs Node 24
docker/frostos/frostos.sh build backup && python3 docker/frostos/test_stack.py   # real containers
```

The last runs throwaway projects with invented records, publishes no port and uses a folder in place of Drive.

## Known gaps

- No page reads PostgreSQL yet. The [Study store](study-store.md) is filled by hand only.
- The app image exists for amd64 only, so Docker Desktop emulates it on Apple silicon. That is accepted for now and still needs a smoke test on the Mac. Local models may be too slow.
- The app does not show backup status. Only the command and `docker ps` do.
- Google Drive, GitHub, Tailscale, a sleeping Mac and a physical iPhone have not been tested.
