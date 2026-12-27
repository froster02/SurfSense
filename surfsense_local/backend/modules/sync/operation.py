"""One change a device made, as it was made there (ADR 0101)."""

import json
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, JsonValue, model_validator

Name = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")]
Fields = Annotated[dict[Name, JsonValue], Field(max_length=64)]


class Operation(BaseModel):
    """`was` is what the person saw, not what the device knew when it was sent."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    id: UUID
    record: Name
    kind: Literal["edit", "delete", "restore"]
    # The server's version of the record the person was looking at; 0 for a new one.
    base: Annotated[int, Field(ge=0)]
    was: Fields = {}
    set: Fields = {}

    @model_validator(mode="after")
    def says_something(self) -> "Operation":
        if (self.kind == "delete") == bool(self.set):
            raise ValueError("an edit or a restore sets fields, a delete sets none")
        return self


def same(left: JsonValue, right: JsonValue) -> bool:
    """As JSON, where true is not 1 as it is in Python."""
    return json.dumps(left, sort_keys=True) == json.dumps(right, sort_keys=True)
