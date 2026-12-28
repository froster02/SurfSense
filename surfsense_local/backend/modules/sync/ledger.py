"""Records and the receipts of the operations that made them, in one file.

One transaction decides an operation, changes the record and writes the
receipt, so an operation takes effect once however often it arrives.
"""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Literal
from uuid import uuid4

from modules.sync.merge import Record, merged
from modules.sync.operation import Operation
from shared.secrets import decrypt, encrypt
from shared.sqlite import enable_wal

_SCHEMA = """
CREATE TABLE IF NOT EXISTS history (id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY,
    -- Rises with every change in the store: where a device reads on from.
    position INTEGER NOT NULL UNIQUE,
    version INTEGER NOT NULL,
    deleted INTEGER NOT NULL,
    fields BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS receipts (
    operation TEXT PRIMARY KEY,
    digest BLOB NOT NULL,
    device TEXT NOT NULL,
    record TEXT NOT NULL,
    outcome TEXT NOT NULL,
    version INTEGER NOT NULL,
    at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""
_PAGE = 500


class ReusedOperationError(Exception):
    """An operation number that already stands for another change."""


class OtherHistoryError(Exception):
    """The device's records come from a store that this one does not continue."""


@dataclass(frozen=True)
class Kept:
    id: str
    record: Record


@dataclass(frozen=True)
class Decision:
    outcome: Literal["applied", "conflict"]
    kept: Kept


@dataclass(frozen=True)
class Changes:
    history: str
    records: list[Kept]
    after: int
    more: bool


class Ledger:
    def __init__(self, path: Path) -> None:
        self._path = path

    @contextmanager
    def _transaction(self) -> Iterator[sqlite3.Connection]:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self._path, timeout=5, isolation_level=None)
        try:
            enable_wal(connection)
            # An answer promises that the change survives a power cut.
            connection.execute("PRAGMA synchronous = FULL")
            # Takes the one write lock first: two devices never decide at once.
            connection.execute("BEGIN IMMEDIATE")
            try:
                self._prepare(connection)
                yield connection
            except BaseException:
                connection.execute("ROLLBACK")
                raise
            connection.execute("COMMIT")
        finally:
            connection.close()

    @staticmethod
    def _prepare(connection: sqlite3.Connection) -> None:
        if connection.execute(
            "SELECT 1 FROM sqlite_master WHERE name = 'receipts'"
        ).fetchone():
            return
        for statement in _SCHEMA.split(";\n"):
            connection.execute(statement)
        connection.execute("INSERT INTO history VALUES (?)", (str(uuid4()),))

    @staticmethod
    def _history(connection: sqlite3.Connection) -> tuple[str, int]:
        return connection.execute(
            "SELECT id, (SELECT coalesce(max(position), 0) FROM records) FROM history"
        ).fetchone()

    @staticmethod
    def _record(connection: sqlite3.Connection, name: str) -> Record:
        row = connection.execute(
            "SELECT version, deleted, fields FROM records WHERE id = ?", (name,)
        ).fetchone()
        return _opened(*row) if row else Record()

    def apply(
        self, operation: Operation, digest: bytes, device: str, history: str | None
    ) -> Decision:
        """Decides it once. Sent again, it gets the same outcome and does nothing."""
        with self._transaction() as connection:
            here, position = self._history(connection)
            if history is not None and history != here:
                raise OtherHistoryError
            current = self._record(connection, operation.record)
            receipt = connection.execute(
                "SELECT digest, outcome FROM receipts WHERE operation = ?",
                (str(operation.id),),
            ).fetchone()
            if receipt:
                if receipt[0] != digest:
                    raise ReusedOperationError
                return Decision(receipt[1], Kept(operation.record, current))

            after = merged(current, operation)
            if after is not None and after != current:
                connection.execute(
                    "INSERT OR REPLACE INTO records VALUES (?, ?, ?, ?, ?)",
                    (
                        operation.record,
                        position + 1,
                        after.version,
                        after.deleted,
                        encrypt(json.dumps(after.fields)),
                    ),
                )
            outcome = "conflict" if after is None else "applied"
            kept = current if after is None else after
            connection.execute(
                "INSERT INTO receipts "
                "(operation, digest, device, record, outcome, version) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (
                    str(operation.id),
                    digest,
                    device,
                    operation.record,
                    outcome,
                    kept.version,
                ),
            )
            return Decision(outcome, Kept(operation.record, kept))

    def changes(self, after: int, history: str | None) -> Changes:
        """What changed since `after`, deletions included, oldest first."""
        with self._transaction() as connection:
            here, position = self._history(connection)
            # A restored store may be the same one, but earlier.
            if (history is not None and history != here) or after > position:
                raise OtherHistoryError
            rows = connection.execute(
                "SELECT position, id, version, deleted, fields FROM records "
                "WHERE position > ? ORDER BY position LIMIT ?",
                (after, _PAGE),
            ).fetchall()
        return Changes(
            history=here,
            records=[Kept(row[1], _opened(*row[2:])) for row in rows],
            after=rows[-1][0] if rows else after,
            more=len(rows) == _PAGE,
        )


def _opened(version: int, deleted: int, fields: bytes) -> Record:
    return Record(version, bool(deleted), json.loads(decrypt(fields)))
