"""One encrypted list of manually entered tasks for the current India day."""

from datetime import datetime
from secrets import token_hex
from threading import Lock
from typing import Literal, Self

from fastapi import HTTPException
from pydantic import Field, model_validator

from modules.personal_intelligence.policy import Policy, Stored
from modules.trackers import accounts
from modules.trackers.sync import IST
from shared.secrets import UnreadableSecretError

_lock = Lock()


class Task(Stored):
    id: str = Field(pattern=r"^manual-[a-zA-Z0-9-]{1,64}$")
    kind: Literal["manual"]
    title: str = Field(min_length=1, max_length=120)
    priority: int = Field(ge=1, le=3)
    duration: int = Field(ge=1, le=720)
    pin: int | None = Field(default=None, ge=0, lt=1440)
    deadline: int | None = Field(default=None, gt=0, le=1440)
    done: bool = False


class DailyTasks(Stored):
    day: str
    revision: str | None
    tasks: list[Task] = Field(max_length=64)

    @model_validator(mode="after")
    def valid(self) -> Self:
        if any(not t.title.strip() for t in self.tasks) or len(
            {t.id for t in self.tasks}
        ) != len(self.tasks):
            raise ValueError
        return self


def tasks() -> DailyTasks:
    """The next save replaces yesterday's single encrypted file."""
    if not Policy.load().enabled:
        raise HTTPException(403)
    today = datetime.now(IST).date().isoformat()
    try:
        stored = DailyTasks.model_validate(accounts.load("daily_tasks"))
        if stored.day == today:
            return stored
    except FileNotFoundError:
        pass
    except (UnreadableSecretError, ValueError):
        raise HTTPException(503) from None
    return DailyTasks(day=today, revision=None, tasks=[])


def save_tasks(body: DailyTasks) -> DailyTasks:
    with _lock:
        old = tasks()
        if body.day != old.day or body.revision != old.revision:
            raise HTTPException(409)
        updated = body.model_copy(update={"revision": token_hex(16)})
        accounts.save("daily_tasks", updated.model_dump())
        return updated
