"""How an operation is decided and kept, whatever database holds the records.

One transaction decides an operation, changes the record and writes the
receipt, so an operation takes effect once however often it arrives.
"""

import json
from collections.abc import Sequence
from dataclasses import dataclass
from itertools import accumulate
from typing import Any, Literal, Protocol
from uuid import uuid4

from modules.sync.merge import Record, merged
from modules.sync.operation import Operation
from shared.secrets import decrypt, encrypt

# Words that SQLite and PostgreSQL both read; `{bytes}` is each one's own.
_SCHEMA = """
CREATE TABLE history (id TEXT NOT NULL);
CREATE TABLE records (
    id TEXT PRIMARY KEY,
    -- Rises with every change in the store: where a device reads on from.
    position BIGINT NOT NULL UNIQUE,
    version BIGINT NOT NULL,
    deleted INTEGER NOT NULL,
    fields {bytes} NOT NULL
);
CREATE TABLE receipts (
    operation TEXT PRIMARY KEY,
    digest {bytes} NOT NULL,
    device TEXT NOT NULL,
    record TEXT NOT NULL,
    outcome TEXT NOT NULL,
    version BIGINT NOT NULL,
    at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""
_PAGE = 500
# Long notes: a part must reach a phone before it gives up.
_PAGE_BYTES = 1024 * 1024


class Connection(Protocol):
    """Runs one statement with `?` for each value."""

    def execute(self, statement: str, values: Sequence[Any] = ..., /) -> Any: ...


class ReusedOperationError(Exception):
    """An operation number that already stands for another change."""


class RefusedRecordError(Exception):
    """The change would leave something the store does not hold."""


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


class Decisions:
    """The records inside one transaction that nobody else decides in."""

    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def check(self, name: str, record: Record) -> None:
        """For a store that knows its records: raises RefusedRecordError."""

    def prepare(self, bytes_type: str) -> None:
        """Makes the tables of a store that has none yet."""
        for statement in _SCHEMA.format(bytes=bytes_type).split(";\n"):
            if statement.strip():
                self._connection.execute(statement)
        self._connection.execute("INSERT INTO history VALUES (?)", (str(uuid4()),))

    def _history(self) -> tuple[str, int]:
        return self._connection.execute(
            "SELECT id, (SELECT coalesce(max(position), 0) FROM records) FROM history"
        ).fetchone()

    def record(self, name: str) -> Record:
        """As it is now; a name nobody used yet is version 0."""
        row = self._connection.execute(
            "SELECT version, deleted, fields FROM records WHERE id = ?", (name,)
        ).fetchone()
        return _opened(*row) if row else Record()

    def apply(
        self, operation: Operation, digest: bytes, device: str, history: str | None
    ) -> Decision:
        """Decides it once. Sent again, it gets the same outcome and does nothing."""
        here, position = self._history()
        if history is not None and history != here:
            raise OtherHistoryError
        current = self.record(operation.record)
        receipt = self._connection.execute(
            "SELECT digest, outcome FROM receipts WHERE operation = ?",
            (str(operation.id),),
        ).fetchone()
        if receipt:
            if receipt[0] != digest:
                raise ReusedOperationError
            return Decision(receipt[1], Kept(operation.record, current))

        after = merged(current, operation)
        if after is not None and after != current:
            self.check(operation.record, after)
            self._connection.execute(
                "INSERT INTO records VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT (id) DO UPDATE SET position = excluded.position, "
                "version = excluded.version, deleted = excluded.deleted, "
                "fields = excluded.fields",
                (
                    operation.record,
                    position + 1,
                    after.version,
                    int(after.deleted),
                    encrypt(json.dumps(after.fields)),
                ),
            )
        outcome = "conflict" if after is None else "applied"
        kept = current if after is None else after
        self._connection.execute(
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
        here, position = self._history()
        # A restored store may be the same one, but earlier.
        if (history is not None and history != here) or after > position:
            raise OtherHistoryError
        # Sizes first: a backlog of long notes must not be read to send one part.
        sizes = self._connection.execute(
            "SELECT position, length(fields) FROM records "
            "WHERE position > ? ORDER BY position LIMIT ?",
            (after, _PAGE),
        ).fetchall()
        totals = accumulate(size for _, size in sizes)
        # The first always goes, however long it is.
        fitting = max(1, sum(total <= _PAGE_BYTES for total in totals))
        until = sizes[:fitting][-1][0] if sizes else after
        rows = self._connection.execute(
            "SELECT id, version, deleted, fields FROM records "
            "WHERE position > ? AND position <= ? ORDER BY position",
            (after, until),
        ).fetchall()
        return Changes(
            history=here,
            records=[Kept(row[0], _opened(*row[1:])) for row in rows],
            after=until,
            more=len(rows) < len(sizes) or len(sizes) == _PAGE,
        )


def _opened(version: int, deleted: int, fields: bytes) -> Record:
    return Record(version, bool(deleted), json.loads(decrypt(fields)))
