"""Write one encrypted archive of the tracker database and the app's files."""

import shutil
import sqlite3
import subprocess
import tarfile
import tempfile
from contextlib import closing
from pathlib import Path

DUMP = "trackers.dump"
FILES = "data"
# Downloaded again on demand, or copies of what is already here.
LEFT_OUT = {"models", "embeddings", "runtime", "backups", "tmp", "exercises"}
_SQLITE = b"SQLite format 3\x00"


def write_archive(target: Path, data: Path, recipient: Path) -> None:
    with tempfile.TemporaryDirectory() as folder:
        staging = Path(folder)
        dump = subprocess.run(
            ["pg_dump", "--format=custom", f"--file={staging / DUMP}"],
            capture_output=True,
            text=True,
            check=False,
        )
        if dump.returncode:
            raise RuntimeError(f"pg_dump: {dump.stderr.strip()}")
        with target.open("wb") as out:
            age = subprocess.Popen(
                ["age", "--encrypt", "--recipients-file", str(recipient)],
                stdin=subprocess.PIPE,
                stdout=out,
                stderr=subprocess.PIPE,
            )
            try:
                with tarfile.open(fileobj=age.stdin, mode="w|") as tar:
                    tar.add(staging / DUMP, DUMP)
                    _add_files(tar, data, staging)
            except BaseException:
                age.kill()
                raise
            finally:
                message = age.communicate()[1]
        if age.returncode:
            raise RuntimeError(f"age: {message.decode().strip()}")


def _add_files(tar: tarfile.TarFile, data: Path, staging: Path) -> None:
    tar.add(data, FILES, recursive=False)
    for path in sorted(data.rglob("*")):
        inside = path.relative_to(data)
        if inside.parts[0] in LEFT_OUT or path.is_socket() or path.is_fifo():
            continue
        # The snapshot below already holds what is in the write-ahead log.
        if path.name.endswith(("-wal", "-shm")) and _is_sqlite(
            path.with_name(path.name[:-4])
        ):
            continue
        name = f"{FILES}/{inside.as_posix()}"
        if _is_sqlite(path):
            snapshot = staging / "snapshot.db"
            _snapshot(path, snapshot)
            shutil.copystat(path, snapshot)
            tar.add(snapshot, name)
            snapshot.unlink()
        else:
            tar.add(path, name, recursive=False)


def _is_sqlite(path: Path) -> bool:
    if path.is_symlink() or not path.is_file():
        return False
    with path.open("rb") as stream:
        return stream.read(len(_SQLITE)) == _SQLITE


def _snapshot(source: Path, target: Path) -> None:
    """The app may be writing, so a plain copy could be torn."""
    with (
        closing(sqlite3.connect(source, timeout=30)) as live,
        closing(sqlite3.connect(target)) as copy,
    ):
        live.backup(copy)
