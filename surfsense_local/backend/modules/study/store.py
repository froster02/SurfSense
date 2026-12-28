"""The owner's Study records in PostgreSQL (ADR 0103), decided by the rules of ADR 0101."""

import os
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from modules.study.export_file import is_record
from modules.sync.decisions import Decisions, RefusedRecordError
from modules.sync.merge import Record

SCHEMA = "study"
# Any fixed number: whoever holds it decides alone.
_LOCK = 5_317_001


class OtherOwnerError(Exception):
    """The records in this store belong to another account."""


class StudyStore(Decisions):
    def execute(self, statement: str, values: Sequence[Any] = ()) -> Any:
        """For what is kept beside the records, in the same transaction."""
        return self._connection.execute(statement, values)

    def check(self, name: str, record: Record) -> None:
        if not record.deleted and not is_record(name, record.fields):
            raise RefusedRecordError


class _Connection:
    def __init__(self, connection: Any) -> None:
        self._connection = connection

    def execute(self, statement: str, values: Sequence[Any] = ()) -> Any:
        return self._connection.execute(statement.replace("?", "%s"), values)


@contextmanager
def study_store(owner: int) -> Iterator[StudyStore]:
    """All of it is kept, or none. Where the server is comes from the PG* settings."""
    # Only the FrostOS image has it.
    import psycopg

    password = os.environ.get("SURFSENSE_LOCAL_TRACKERS_PASSWORD_FILE")
    secret = {"password": Path(password).read_text().strip()} if password else {}
    with psycopg.connect(
        client_encoding="utf8", connect_timeout=5, **secret
    ) as connection:
        connection.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK,))
        connection.execute(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA}")
        connection.execute(f"SET LOCAL search_path TO {SCHEMA}")
        store = StudyStore(_Connection(connection))
        if connection.execute("SELECT to_regclass('receipts')").fetchone()[0] is None:
            store.prepare("BYTEA")
            store.execute("CREATE TABLE owner (github_id BIGINT NOT NULL)")
            store.execute("INSERT INTO owner VALUES (?)", (owner,))
        if store.execute("SELECT github_id FROM owner").fetchone()[0] != owner:
            raise OtherOwnerError
        yield store
