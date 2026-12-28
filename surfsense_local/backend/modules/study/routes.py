"""The Study store for the owner's devices, by the rules of ADR 0101."""

import os
from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException

from modules.study.store import OtherOwnerError, StudyStore, study_store
from modules.sync.decisions import Changes, Decision, OtherHistoryError
from modules.sync.operation import Operation
from modules.sync.routes import Owner, sync_routes


class StudyRecords:
    def __init__(self, owner: int) -> None:
        self._owner = owner

    @contextmanager
    def _store(self) -> Iterator[StudyStore]:
        # Only the FrostOS image has it.
        from psycopg import OperationalError

        try:
            with study_store(self._owner) as store:
                yield store
        except OtherOwnerError as error:
            raise OtherHistoryError from error
        except OperationalError as error:
            # The device keeps its edits and asks again. The reason names the server.
            raise HTTPException(503) from error

    def apply(
        self, operation: Operation, digest: bytes, device: str, history: str | None
    ) -> Decision:
        with self._store() as store:
            return store.apply(operation, digest, device, history)

    def changes(self, after: int, history: str | None) -> Changes:
        with self._store() as store:
            return store.changes(after, history)


def study_records(owner: Owner) -> StudyRecords:
    """An install without the tracker database has no Study store."""
    if "PGHOST" not in os.environ:
        raise HTTPException(404)
    return StudyRecords(owner)


router = sync_routes("study", study_records)
