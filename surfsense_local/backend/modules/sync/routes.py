"""Where a device's waiting edits arrive. Rehearsal only: invented records in a
file of their own, which no tracker reads (ADR 0101)."""

import hashlib
import hmac
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field, JsonValue, ValidationError

from api.config import get_settings
from modules.sync.decisions import Kept, OtherHistoryError, ReusedOperationError
from modules.sync.device_proof import NotThisDeviceError, opened
from modules.sync.ledger import Ledger
from modules.sync.operation import Operation
from shared.config import get_storage_settings
from shared.secrets import install_digest

SPACE = "rehearsal"
_MAX_DATA = 64 * 1024


def the_owner(response: Response) -> int:
    """Only FrostOS names an owner (ADR 0099); elsewhere this does not exist."""
    owner = get_settings().owner_github_id
    if owner is None:
        raise HTTPException(404)
    response.headers["Cache-Control"] = "private, no-store"
    return owner


def ledger() -> Ledger:
    return Ledger(get_storage_settings().data_dir / "sync" / f"{SPACE}.db")


Owner = Annotated[int, Depends(the_owner)]
Store = Annotated[Ledger, Depends(ledger)]
router = APIRouter(prefix=f"/sync/{SPACE}", tags=["sync"])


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


@router.post("/operations")
def decide(sent: Sent, owner: Owner, store: Store) -> Decided:
    """403: not the owner's device. 409: a number used twice. 412: another store."""
    if sent.owner != owner:
        raise HTTPException(403)
    try:
        text = opened(owner, sent.device, f"{SPACE}-edits", sent.id, sent.iv, sent.data)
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
    except OtherHistoryError as error:
        raise HTTPException(412) from error
    return Decided(id=sent.id, outcome=decision.outcome, record=_out(decision.kept))


@router.get("/records")
def changes(
    owner: Owner,
    store: Store,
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
