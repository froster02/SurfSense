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


class Policy(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid", strict=True)

    enabled: bool = False
    # New on every change, so what was worked out earlier can be told apart.
    revision: str = ""
    # Each allowed source with the connection it was allowed for. An account
    # connected later has another name, so it is never allowed by mistake.
    sources: dict[Tracker, str] = {}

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
    if connection is None or policy.sources.get(source) != connection:
        return "not_allowed"
    return None


def turn(on: bool) -> Policy:
    with _changing:
        return _save(Policy.load(), enabled=on)


def allow(source: Tracker, connection: str) -> Policy:
    with _changing:
        policy = Policy.load()
        return _save(policy, sources={**policy.sources, source: connection})


def withdraw(source: Tracker) -> Policy:
    with _changing:
        policy = Policy.load()
        kept = {name: c for name, c in policy.sources.items() if name != source}
        return _save(policy, sources=kept)


def _save(policy: Policy, **changes) -> Policy:
    changed = policy.model_copy(update={**changes, "revision": token_hex(8)})
    accounts.save(STORED_AS, changed.model_dump())
    return changed
