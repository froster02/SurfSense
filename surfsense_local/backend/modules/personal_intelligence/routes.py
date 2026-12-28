from typing import Annotated, Literal, get_args

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from api.dependencies import SessionDep
from modules.personal_intelligence import calendar
from modules.personal_intelligence.current_facts import current_facts
from modules.personal_intelligence.daily_tasks import save_tasks, tasks
from modules.personal_intelligence.facts import SourceFacts
from modules.personal_intelligence.policy import (
    Policy,
    allow,
    turn,
    withdraw,
)
from modules.personal_intelligence.routine import routine, save_routine
from modules.trackers.accounts import account_now
from modules.trackers.reading import Network, reachable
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
    # Which permission this is; facts name the one they were read under.
    revision: str | None
    # Whether its host may be contacted, which is a permission of its own.
    network: bool


class SettingsRead(BaseModel):
    enabled: bool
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


def _read(policy: Policy, session: Session) -> SettingsRead:
    sources = {}
    for source in get_args(Tracker):
        account = account_now(source)
        connection = account and account["connection"]
        grant = policy.sources.get(source)
        # One given for an earlier account is no permission for this one.
        if grant and grant.connection != connection:
            grant = None
        sources[source] = SourceSetting(
            connection=connection,
            allowed=grant is not None,
            revision=grant and grant.revision,
            network=account is not None and reachable(source, account, session),
        )
    return SettingsRead(enabled=policy.enabled, sources=sources)


@router.get("/settings")
def read_settings(session: SessionDep) -> SettingsRead:
    return _read(Policy.load(), session)


@router.put("/settings")
def switch(body: Switch, session: SessionDep) -> SettingsRead:
    policy = turn(body.enabled)
    if not policy.enabled:
        calendar.disconnect()
    return _read(policy, session)


@router.put("/settings/{source}")
def set_source(
    source: Tracker,
    body: Annotated[Allow | Withdraw, Field(discriminator="allowed")],
    session: SessionDep,
) -> SettingsRead:
    if isinstance(body, Withdraw):
        return _read(withdraw(source), session)
    account = account_now(source)
    if account is None or account["connection"] != body.connection:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "This tracker is connected to another account."
        )
    return _read(allow(source, body.connection), session)


@router.get("/facts/{source}")
def read_facts(source: Tracker, session: SessionDep, client: Network) -> SourceFacts:
    return current_facts(source, session, client)


router.get("/routine")(routine)
router.put("/routine")(save_routine)
router.get("/tasks")(tasks)
router.put("/tasks")(save_tasks)
router.include_router(calendar.router)
