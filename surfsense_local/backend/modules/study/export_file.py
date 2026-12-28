"""The file a Study migration hands over: content and progress as single records."""

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    TypeAdapter,
    ValidationError,
    model_validator,
)

from modules.sync.operation import Name


class ExportError(Exception):
    """Says where the file is wrong, never what stands there: that is private."""


class _Part(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    id: Name


class Goal(_Part):
    type: Literal["goal"]
    title: str
    order: int
    archived: bool


class Topic(_Part):
    type: Literal["topic"]
    goal: Name
    title: str
    order: int
    body: str | None = None


class _Content(_Part):
    goal: Name
    topic: Name | None = None
    title: str
    order: int
    body: str | None = None
    link: str | None = None
    # What the source shows as labels: a difficulty, "Interview", a kind of task.
    tags: list[str] | None = None
    # The kinds of answer it takes. Its answer of a kind is named `<kind>-<item>`,
    # so that two devices never answer it twice.
    answers: list[Name] | None = None
    minutes: int | None = None
    # When the source planned it, as 2030-01-31.
    day: Annotated[str, Field(pattern=r"^\d{4}-\d{2}-\d{2}$")] | None = None


class Material(_Content):
    type: Literal["material"]


class Question(_Content):
    type: Literal["question"]


class Progress(_Part):
    """Apart from its item, so that new content never touches it."""

    type: Literal["progress"]
    item: Name
    kind: Name
    value: JsonValue


class Note(_Part):
    type: Literal["note"]
    item: Name
    text: str


class Revision(_Part):
    type: Literal["revision"]
    item: Name
    stage: int
    next: str


_Record = Annotated[
    Goal | Topic | Material | Question | Progress | Note | Revision,
    Field(discriminator="type"),
]
# What each field that names another record may name.
_NAMES = {
    "goal": ("goal",),
    "topic": ("topic",),
    "item": ("goal", "topic", "material", "question"),
}


_RECORD: TypeAdapter[_Record] = TypeAdapter(_Record)


def is_record(name: str, fields: dict[str, JsonValue]) -> bool:
    """Whether a store may hold it, whoever wrote it."""
    try:
        _RECORD.validate_python({**fields, "id": name})
    except ValidationError:
        return False
    return True


class StudyExport(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    format: Literal["frostos-study-1"]
    owner: int
    records: list[_Record]

    @model_validator(mode="after")
    def holds_together(self) -> "StudyExport":
        types = {record.id: record.type for record in self.records}
        if len(types) != len(self.records):
            raise ValueError("a record is in it twice")
        for record in self.records:
            for name, allowed in _NAMES.items():
                named = getattr(record, name, None)
                if named is not None and types.get(named) not in allowed:
                    raise ValueError(f"{record.id} names a {name} that is not in it")
        return self


def read_export(text: str | bytes) -> StudyExport:
    try:
        return StudyExport.model_validate_json(text)
    except ValidationError as error:
        first = error.errors(include_input=False, include_url=False)[0]
        where = ".".join(map(str, first["loc"])) or "file"
        # Only our own words may name a record; pydantic's could quote one.
        words = str(first["ctx"]["error"]) if first["type"] == "value_error" else ""
        raise ExportError(f"{where}: {words or first['type']}") from None
