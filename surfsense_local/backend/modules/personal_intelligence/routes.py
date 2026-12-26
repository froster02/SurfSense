from typing import Annotated, Literal, get_args

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from api.dependencies import SessionDep
from modules.personal_intelligence.current_facts import current_facts
from modules.personal_intelligence.facts import SourceFacts
from modules.personal_intelligence.policy import (
    Policy,
    allow,
    turn,
    withdraw,
)
from modules.trackers.accounts import connection_of
from modules.trackers.reading import Network
from modules.trackers.routes import private
from modules.trackers.sync import Tracker

# Under /trackers, where the desktop shell hands its launch key to the main window.
router = APIRouter(
    prefix="/trackers/intelligence",
    tags=["personal intelligence"],
    dependencies=[Depends(private)],
)


class SourceSetting(BaseModel):
    # Null while no account is connected.
    connection: str | None
    allowed: bool


class SettingsRead(BaseModel):
    enabled: bool
    revision: str
    sources: dict[Tracker, SourceSetting]


class Switch(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    enabled: bool


class Allow(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    allowed: Literal[True]
    # The account the owner was shown; another may have taken its place since.
    connection: str = Field(min_length=1)


class Withdraw(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    allowed: Literal[False]


def _read(policy: Policy) -> SettingsRead:
    sources = {}
    for source in get_args(Tracker):
        connection = connection_of(source)
        sources[source] = SourceSetting(
            connection=connection,
            allowed=connection is not None and policy.sources.get(source) == connection,
        )
    return SettingsRead(
        enabled=policy.enabled, revision=policy.revision, sources=sources
    )


@router.get("/settings")
def read_settings() -> SettingsRead:
    return _read(Policy.load())


@router.put("/settings")
def switch(body: Switch) -> SettingsRead:
    return _read(turn(body.enabled))


@router.put("/settings/{source}")
def set_source(
    source: Tracker,
    body: Annotated[Allow | Withdraw, Field(discriminator="allowed")],
) -> SettingsRead:
    if isinstance(body, Withdraw):
        return _read(withdraw(source))
    if connection_of(source) != body.connection:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "This tracker is connected to another account."
        )
    return _read(allow(source, body.connection))


@router.get("/facts/{source}")
def read_facts(source: Tracker, session: SessionDep, client: Network) -> SourceFacts:
    return current_facts(source, session, client)
