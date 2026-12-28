"""frostos-backup: run, now, status, new-key, restore."""

import argparse
import fcntl
import os
import signal
import subprocess
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

from frostos_backup.archive import write_archive
from frostos_backup.drive import RcloneDrive
from frostos_backup.restore import RestoreError, restore
from frostos_backup.run import run_once, status

BACKUPS = Path("/backups")
DATA = Path("/data")
RECIPIENT = Path("/keys/recipient.txt")
POLL_SECONDS = 60


def main() -> int:
    parser = argparse.ArgumentParser(prog="frostos-backup")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("run", help="back up and upload on schedule, until stopped")
    commands.add_parser("now", help="back up and upload whatever is due, once")
    commands.add_parser("status", help="exit 1 when a copy is overdue")
    commands.add_parser("new-key", help="print a new recovery key once")
    commands.add_parser(
        "restore", help="read the recovery key from standard input"
    ).add_argument("file", type=Path)
    args = parser.parse_args()
    if args.command == "new-key":
        return _new_key()
    if args.command == "restore":
        try:
            restore(args.file, sys.stdin.read(), DATA)
        except RestoreError as error:
            print(error, file=sys.stderr)
            return 1
        print("Restored. Compare it with the source before using it.")
        return 0
    if args.command == "status":
        return _report()
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    said = None
    while True:
        _pass()
        text = status(datetime.now(UTC), BACKUPS, _drive())[1]
        if text != said:
            print(text, flush=True)
            said = text
        if args.command == "now":
            return _report(quiet=True)
        time.sleep(POLL_SECONDS)


def _pass() -> None:
    # `now` can run beside the loop; one of them does the work and the other finds it done.
    with (BACKUPS / ".lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        run_once(
            datetime.now(UTC),
            BACKUPS,
            lambda target: write_archive(target, DATA, RECIPIENT),
            _drive(),
        )


def _drive() -> RcloneDrive | None:
    remote = os.environ.get("FROSTOS_DRIVE", "").rstrip("/")
    return RcloneDrive(remote) if remote else None


def _report(quiet: bool = False) -> int:
    good, text = status(datetime.now(UTC), BACKUPS, _drive())
    if not quiet:
        print(text)
    return 0 if good else 1


def _new_key() -> int:
    if RECIPIENT.exists():
        print(
            "A recovery key is already in use. Older backups need the old key.",
            file=sys.stderr,
        )
        return 1
    made = subprocess.run(["age-keygen"], check=True, capture_output=True, text=True)
    public = next(
        line for line in made.stdout.splitlines() if line.startswith("# public key: ")
    )
    RECIPIENT.write_text(public.removeprefix("# public key: ") + "\n")
    print(made.stdout, end="")
    print(
        "\nSave all three lines in a password manager that works without this Mac."
        "\nThey are not stored here, and without them no backup can be opened.",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
