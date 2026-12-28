"""Explicit weekly availability, in minutes from midnight in India."""

from secrets import token_hex
from threading import Lock
from typing import Annotated, Literal, Self

from fastapi import HTTPException
from pydantic import Field, model_validator

from modules.personal_intelligence.policy import Policy, Stored
from modules.trackers import accounts
from shared.secrets import UnreadableSecretError

_lock = Lock()


class Window(Stored):
    kind: Literal["active", "protected", "focus", "gym"]
    days: list[Annotated[int, Field(ge=1, le=7)]] = Field(min_length=1, max_length=7)
    start: int = Field(ge=0, lt=1440)
    end: int = Field(gt=0, le=1440)

    @model_validator(mode="after")
    def valid(self) -> Self:
        if self.start >= self.end or len(set(self.days)) != len(self.days):
            raise ValueError
        return self


class Routine(Stored):
    revision: str | None
    windows: list[Window] = Field(min_length=1, max_length=64)
    buffer: int = Field(ge=0, le=120)
    duration: int = Field(ge=1, le=720)
    sleep: int | None = Field(ge=1, le=1440)

    @model_validator(mode="after")
    def active(self) -> Self:
        if not any(w.kind == "active" for w in self.windows):
            raise ValueError
        return self


def routine() -> Routine | None:
    """Never replace unreadable settings with defaults."""
    if not Policy.load().enabled:
        raise HTTPException(403)
    try:
        return Routine.model_validate(accounts.load("routine"))
    except FileNotFoundError:
        return None
    except (UnreadableSecretError, ValueError):
        raise HTTPException(503) from None


def save_routine(body: Routine) -> Routine:
    with _lock:
        old = routine()
        if body.revision != (old.revision if old else None):
            raise HTTPException(409)
        updated = body.model_copy(update={"revision": token_hex(16)})
        accounts.save("routine", updated.model_dump())
        return updated
