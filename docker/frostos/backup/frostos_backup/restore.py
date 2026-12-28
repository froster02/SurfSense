"""Restore one archive into an empty database and an empty data folder."""

import json
import os
import secrets
import shutil
import sqlite3
import subprocess
import tarfile
from contextlib import closing
from pathlib import Path
from uuid import uuid4

from frostos_backup.archive import DUMP, FILES

STAGING = ".frostos-restore"
# Read by headless/access/github-session-version.ts.
SESSIONS = "github-access.json"
# One file per store, written by backend/modules/sync/ledger.py.
SYNC = "sync"
# The stores in PostgreSQL, such as backend/modules/study/store.py: one schema each.
_OTHER_HISTORIES = """
do $$ declare store text; begin
  for store in select schemaname from pg_tables where tablename = 'history'
    and schemaname not in ('information_schema', 'pg_catalog') loop
    execute format('update %I.history set id = gen_random_uuid()::text', store);
  end loop;
end $$
"""
_COUNT = (
    "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace"
    " where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'"
)


class RestoreError(Exception):
    pass


def restore(archive: Path, identity: str, data: Path) -> None:
    """Nothing is put in place until the whole archive has decrypted."""
    _require_empty(data)
    staging = data / STAGING
    staging.mkdir(mode=0o700)
    try:
        _decrypt(archive, identity, staging)
        _run(
            [
                "pg_restore",
                "--exit-on-error",
                "--single-transaction",
                "--no-owner",
                f"--dbname={os.environ['PGDATABASE']}",
                str(staging / DUMP),
            ],
            "The database could not be restored",
        )
        _run(
            [
                "psql",
                "--no-psqlrc",
                "--quiet",
                "--set=ON_ERROR_STOP=1",
                f"--command={_OTHER_HISTORIES}",
            ],
            "The restored stores could not be told apart from the old ones",
        )
        _end_earlier_sessions(staging / FILES)
        _begin_other_histories(staging / FILES)
        for path in (staging / FILES).iterdir():
            path.rename(data / path.name)
    finally:
        shutil.rmtree(staging)


def _end_earlier_sessions(files: Path) -> None:
    """A session signed out after the backup was made must not come back with it."""
    state = files / SESSIONS
    state.unlink(missing_ok=True)
    with open(os.open(state, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as out:
        json.dump({"version": secrets.randbelow(2**48)}, out)


def _begin_other_histories(files: Path) -> None:
    """A device may have synced after the backup: it must notice, not mix the two."""
    for store in (files / SYNC).glob("*.db"):
        with closing(sqlite3.connect(store)) as connection, connection:
            connection.execute("UPDATE history SET id = ?", (str(uuid4()),))


def _require_empty(data: Path) -> None:
    if any(data.iterdir()):
        raise RestoreError(
            "The data folder is not empty. Restore into a new installation."
        )
    tables = _run(
        [
            "psql",
            "--no-psqlrc",
            "--tuples-only",
            f"--command={_COUNT}",
        ],
        "The database could not be read",
    )
    if int(tables):
        raise RestoreError(
            "The database is not empty. Restore into a new installation."
        )


def _decrypt(archive: Path, identity: str, staging: Path) -> None:
    plain = staging / "archive.tar"
    # age checks every chunk and the end, so a damaged or cut file fails here.
    with plain.open("wb") as out:
        age = subprocess.run(
            ["age", "--decrypt", "--identity", "-", str(archive)],
            input=identity.encode(),
            stdout=out,
            stderr=subprocess.PIPE,
            check=False,
        )
    if age.returncode:
        raise RestoreError(
            "Wrong recovery key, or a damaged backup. Nothing was changed."
        )
    with tarfile.open(plain) as tar:
        tar.extractall(staging, filter="data")
    plain.unlink()


def _run(command: list[str], problem: str) -> str:
    done = subprocess.run(command, capture_output=True, text=True, check=False)
    if done.returncode:
        raise RestoreError(f"{problem}: {done.stderr.strip()}")
    return done.stdout
