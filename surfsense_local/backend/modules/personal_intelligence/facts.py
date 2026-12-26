"""The only form in which a tracker's data reaches anything beyond its own page."""

from datetime import date, datetime
from secrets import token_hex
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictFloat,
    StrictInt,
    model_validator,
)

from modules.trackers.sync import Tracker


class Frozen(BaseModel):
    """Closed, so no field of a source's reply can ride along unnoticed."""

    model_config = ConfigDict(frozen=True, extra="forbid")


class Question(Frozen):
    # No id: the source numbers questions by position, which can shift.
    title: str
    topic: str
    difficulty: str
    must_do: bool


class Topic(Frozen):
    name: str
    completed: int
    total: int


class Review(Frozen):
    slug: str
    title: str
    due: date


class WorkoutType(Frozen):
    type: str
    sessions: int
    minutes: int


class Category(Frozen):
    label: str
    paise: int


class Month(Frozen):
    first: date
    paise: int


Metric = Literal[
    "study_completed",
    "study_total",
    "study_remaining",
    "study_percent",
    "study_must_do_left",
    "study_topics",
    "study_next",
    "reviews_total",
    "reviews_mastered",
    "reviews_due",
    "reviews_overdue",
    "reviews_oldest_due",
    "reviews_queue",
    "sleep_last_night",
    "sleep_latest",
    "sleep_average",
    "sleep_nights",
    "steps_today",
    "steps_average",
    "steps_days",
    "gym_sessions",
    "gym_minutes",
    "gym_days",
    "gym_last_day",
    "gym_types",
    "spent_month",
    "purchases_month",
    "spent_categories",
    "spent_top_category",
    "spent_history",
    "spent_change",
]
Unit = Literal[
    "questions",
    "problems",
    "percent",
    "minutes",
    "steps",
    "sessions",
    "purchases",
    "days",
    "date",
    "paise",
]
# Recorded and corrected are the source's own readings; calculated is ours.
Quality = Literal["recorded", "corrected", "calculated", "pending", "missing"]
Value = (
    StrictInt
    | StrictFloat
    | date
    | Question
    | Category
    | tuple[Topic, ...]
    | tuple[Review, ...]
    | tuple[WorkoutType, ...]
    | tuple[Category, ...]
    | tuple[Month, ...]
)


class Fact(Frozen):
    # Names this fact and nothing about it, and only until the next read.
    ref: str = Field(default_factory=lambda: token_hex(8))
    metric: Metric
    value: Value | None
    unit: Unit
    quality: Quality
    # The India days it is about, which is not when it was read.
    start: date
    end: date

    @model_validator(mode="after")
    def unknown_is_never_a_number(self):
        if (self.value is None) != (self.quality in ("pending", "missing")):
            raise ValueError
        return self


class Provenance(Frozen):
    """Where one source's facts come from, and what they stop being true with."""

    source: Tracker
    connection: str
    policy_revision: str
    fetched_at: datetime
    # When the source itself last took in new data, where it says so.
    imported_at: datetime | None
    # The next midnight in India: "today" is another day after it.
    expires_at: datetime


class SourceFacts(Frozen):
    status: Literal[
        "live",
        "off",
        "not_allowed",
        "disconnected",
        "expired",
        "unavailable",
        "stale",
    ]
    provenance: Provenance | None = None
    facts: tuple[Fact, ...] = ()


def fact(
    metric: Metric,
    unit: Unit,
    value,
    start: date,
    end: date | None = None,
    quality: Quality = "calculated",
) -> Fact:
    """A fact over `start` to `end`; without a value it is missing, or still pending."""
    if value is None and quality != "pending":
        quality = "missing"
    return Fact(
        metric=metric,
        value=value,
        unit=unit,
        quality=quality,
        start=start,
        end=end or start,
    )
