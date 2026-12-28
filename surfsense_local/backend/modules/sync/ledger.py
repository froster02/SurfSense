"""The rehearsal's store: records and receipts in one SQLite file."""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from modules.sync.decisions import Changes, Decision, Decisions
from modules.sync.operation import Operation
from shared.sqlite import enable_wal


class Ledger:
    def __init__(self, path: Path) -> None:
        self._path = path

    @contextmanager
    def _transaction(self) -> Iterator[Decisions]:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self._path, timeout=5, isolation_level=None)
        try:
            enable_wal(connection)
            # An answer promises that the change survives a power cut.
            connection.execute("PRAGMA synchronous = FULL")
            # Takes the one write lock first: two devices never decide at once.
            connection.execute("BEGIN IMMEDIATE")
            try:
                decisions = Decisions(connection)
                if not connection.execute(
                    "SELECT 1 FROM sqlite_master WHERE name = 'receipts'"
                ).fetchone():
                    decisions.prepare("BLOB")
                yield decisions
            except BaseException:
                connection.execute("ROLLBACK")
                raise
            connection.execute("COMMIT")
        finally:
            connection.close()

    def apply(
        self, operation: Operation, digest: bytes, device: str, history: str | None
    ) -> Decision:
        with self._transaction() as decisions:
            return decisions.apply(operation, digest, device, history)

    def changes(self, after: int, history: str | None) -> Changes:
        with self._transaction() as decisions:
            return decisions.changes(after, history)
