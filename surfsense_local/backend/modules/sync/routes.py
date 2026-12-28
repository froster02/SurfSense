"""Where a device's waiting edits arrive, whatever store decides them (ADR 0101)."""

import hashlib
import hmac
from collections.abc import Callable
from typing import Annotated, Literal, Protocol

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field, JsonValue, ValidationError

from api.config import get_settings
from modules.sync.decisions import (
    Changes,
    Decision,
    Kept,
    OtherHistoryError,
    RefusedRecordError,
    ReusedOperationError,
)
from modules.sync.device_proof import NotThisDeviceError, opened
from modules.sync.ledger import Ledger
from modules.sync.operation import Operation
from shared.config import get_storage_settings
from shared.secrets import install_digest

# A phone on a slow line sends this much in the ten seconds the browser waits.
_MAX_DATA = 512 * 1024


def the_owner(response: Response) -> int:
    """Only FrostOS names an owner (ADR 0099); elsewhere this does not exist."""
    owner = get_settings().owner_github_id
    if owner is None:
        raise HTTPException(404)
    response.headers["Cache-Control"] = "private, no-store"
    return owner


Owner = Annotated[int, Depends(the_owner)]


class Store(Protocol):
    """Decides and reads, each in a transaction of its own."""

    def apply(
        self, operation: Operation, digest: bytes, device: str, history: str | None
    ) -> Decision: ...

    def changes(self, after: int, history: str | None) -> Changes: ...


class Sent(BaseModel):
    """An operation as the device sealed it."""

    owner: int
    device: Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{16,64}$")]
    id: Annotated[str, Field(max_length=64)]
    iv: Annotated[str, Field(max_length=32)]
    data: Annotated[str, Field(max_length=_MAX_DATA)]
    history: str | None = None


class RecordOut(BaseModel):
    id: str
    version: int
    deleted: bool
    fields: dict[str, JsonValue]


class Decided(BaseModel):
    id: str
    outcome: Literal["applied", "conflict"]
    record: RecordOut


class ChangesOut(BaseModel):
    owner: int
    history: str
    records: list[RecordOut]
    after: int
    more: bool


def _out(kept: Kept) -> RecordOut:
    record = kept.record
    return RecordOut(
        id=kept.id,
        version=record.version,
        deleted=record.deleted,
        fields=record.fields,
    )


def sync_routes(space: str, store_of: Callable[..., Store]) -> APIRouter:
    """The two routes of one store. Its name is part of what a device seals."""
    router = APIRouter(prefix=f"/sync/{space}", tags=["sync"])

    @router.post("/operations")
    def decide(
        sent: Sent, owner: Owner, store: Annotated[Store, Depends(store_of)]
    ) -> Decided:
        """403: not the owner's device. 409: a number used twice. 412: another store."""
        if sent.owner != owner:
            raise HTTPException(403)
        try:
            text = opened(
                owner, sent.device, f"{space}-edits", sent.id, sent.iv, sent.data
            )
        except NotThisDeviceError as error:
            raise HTTPException(403) from error
        try:
            operation = Operation.model_validate_json(text)
        except ValidationError as error:
            # Without pydantic's own words, which quote the record.
            raise HTTPException(422, "not an operation") from error
        if str(operation.id) != sent.id:
            raise HTTPException(422, "not an operation")
        # Keyed: a bare hash of a short record could be guessed from the file.
        digest = hmac.new(install_digest("sync-receipt"), text, hashlib.sha256).digest()
        try:
            decision = store.apply(operation, digest, sent.device, sent.history)
        except ReusedOperationError as error:
            raise HTTPException(409) from error
        except RefusedRecordError as error:
            raise HTTPException(422, "not a record of this store") from error
        except OtherHistoryError as error:
            raise HTTPException(412) from error
        return Decided(id=sent.id, outcome=decision.outcome, record=_out(decision.kept))

    @router.get("/records")
    def changes(
        owner: Owner,
        store: Annotated[Store, Depends(store_of)],
        after: Annotated[int, Query(ge=0)] = 0,
        history: str | None = None,
    ) -> ChangesOut:
        try:
            found = store.changes(after, history)
        except OtherHistoryError as error:
            raise HTTPException(412) from error
        return ChangesOut(
            owner=owner,
            history=found.history,
            records=[_out(kept) for kept in found.records],
            after=found.after,
            more=found.more,
        )

    return router


def ledger() -> Ledger:
    """Invented records in a file of their own, which no tracker reads."""
    return Ledger(get_storage_settings().data_dir / "sync" / "rehearsal.db")


router = sync_routes("rehearsal", ledger)
