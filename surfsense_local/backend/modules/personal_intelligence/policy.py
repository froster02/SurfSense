"""What the owner lets SurfSense work out from the trackers, and for what purpose."""

from enum import StrEnum
from secrets import token_hex
from threading import Lock
from typing import Literal

from pydantic import BaseModel, ConfigDict

from modules.trackers import accounts
from modules.trackers.sync import Tracker
from shared.secrets import UnreadableSecretError

# Beside the accounts it speaks of, in the same encrypted form.
STORED_AS = "intelligence"
_changing = Lock()


class Purpose(StrEnum):
    """Each needs a permission of its own; reaching a source's host grants none."""

    LOCAL_FACTS = "local_facts"
    CLOUD_SUMMARY = "cloud_summary"
    BACKGROUND = "background"
    WRITE = "write"


class Stored(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid", strict=True)


class Grant(Stored):
    """Permission to use one source, for the one connection it was given for."""

    # An account connected later has another name, so it is never allowed by mistake.
    connection: str
    # Tells this permission from one given later, even for the same connection.
    revision: str


class Policy(Stored):
    enabled: bool = False
    sources: dict[Tracker, Grant] = {}

    @classmethod
    def load(cls) -> "Policy":
        try:
            return cls.model_validate(accounts.load(STORED_AS))
        except (FileNotFoundError, UnreadableSecretError, ValueError):
            return cls()


def refusal(
    policy: Policy, source: Tracker, connection: str | None, purpose: Purpose
) -> Literal["off", "not_allowed"] | None:
    """Why this may not happen, or None when it may."""
    # No setting can allow the other purposes yet (ADR 0096).
    if purpose is not Purpose.LOCAL_FACTS:
        return "not_allowed"
    if not policy.enabled:
        return "off"
    grant = policy.sources.get(source)
    if grant is None or grant.connection != connection:
        return "not_allowed"
    return None


def turn(on: bool) -> Policy:
    """Every permission starts anew, so none spans a time the feature was off."""
    with _changing:
        kept = Policy.load().sources
        return _save(on, {name: _grant(old.connection) for name, old in kept.items()})


def allow(source: Tracker, connection: str) -> Policy:
    with _changing:
        policy = Policy.load()
        return _save(policy.enabled, {**policy.sources, source: _grant(connection)})


def withdraw(source: Tracker) -> Policy:
    with _changing:
        policy = Policy.load()
        kept = {name: old for name, old in policy.sources.items() if name != source}
        return _save(policy.enabled, kept)


def _grant(connection: str) -> Grant:
    return Grant(connection=connection, revision=token_hex(8))


def _save(enabled: bool, sources: dict[Tracker, Grant]) -> Policy:
    policy = Policy(enabled=enabled, sources=sources)
    accounts.save(STORED_AS, policy.model_dump())
    return policy
