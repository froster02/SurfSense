"""Whether a change fits the record as it is now. Never picks a side by itself."""

from dataclasses import dataclass, field

from pydantic import JsonValue

from modules.sync.operation import Operation, same


@dataclass(frozen=True)
class Record:
    """A deleted one stays as a mark, so that a late edit cannot bring it back."""

    version: int = 0
    deleted: bool = False
    fields: dict[str, JsonValue] = field(default_factory=dict)


def merged(current: Record, operation: Operation) -> Record | None:
    """The record with the change, or None if the person has to decide.

    Clocks play no part. A field that is neither what the person saw nor what
    they want was changed by someone else meanwhile. A change to other fields
    is kept beside this one.
    """
    if operation.base > current.version:
        # From a history this store does not have, such as before a restore.
        return None
    if current.deleted:
        if operation.kind == "delete":
            return current
        if operation.kind == "edit" or operation.base != current.version:
            return None
        return Record(current.version + 1, False, dict(operation.set))

    if operation.kind == "delete":
        # Something in it is news to whoever deleted it.
        if any(
            not same(current.fields.get(name), operation.was.get(name))
            for name in current.fields.keys() | operation.was.keys()
        ):
            return None
        return Record(current.version + 1, True)

    changed = {
        name: value
        for name, value in operation.set.items()
        if not same(current.fields.get(name), value)
    }
    if any(
        not same(current.fields.get(name), operation.was.get(name)) for name in changed
    ):
        return None
    if not changed:
        return current
    return Record(current.version + 1, False, current.fields | changed)
