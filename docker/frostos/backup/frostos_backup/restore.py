"""Restore one archive into an empty database and an empty data folder."""

import os
import shutil
import subprocess
import tarfile
from pathlib import Path

from frostos_backup.archive import DUMP, FILES

STAGING = ".frostos-restore"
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
        for path in (staging / FILES).iterdir():
            path.rename(data / path.name)
    finally:
        shutil.rmtree(staging)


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
