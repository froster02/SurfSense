"""The exercises SurfSense knows, taken from talktofit-3d-exercises at one commit."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel

_FILE = Path(__file__).parent / "catalogue" / "exercises.json"


class Muscle(BaseModel):
    name: str
    # The hardest working one has 1. The source calls it a rough share, not a measurement.
    share: float


class Mistake(BaseModel):
    id: str
    label: str
    region: str


class Exercise(BaseModel):
    id: str
    name: str
    muscles: list[Muscle]
    mistakes: list[Mistake]
    equipment: list[str]
    kind: Literal["strength", "power", "cardio", "mobility"]
    # Exercises of one movement, such as rows: two of them train much the same.
    family: str

    def share(self, muscle: str) -> float:
        return next((one.share for one in self.muscles if one.name == muscle), 0)


class Catalogue(BaseModel):
    source: str
    commit: str
    exercises: list[Exercise]

    def find(self, exercise_id: str) -> Exercise | None:
        return next((one for one in self.exercises if one.id == exercise_id), None)


@lru_cache
def catalogue() -> Catalogue:
    return Catalogue.model_validate_json(_FILE.read_bytes())
