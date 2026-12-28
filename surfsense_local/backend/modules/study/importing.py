"""Takes an export in, as often as needed, and can take the last one back.

What the source said last time is kept. So a repeated import finds nothing new,
a later one brings only what changed in the source, and an edit made here
meanwhile is a conflict instead of being overwritten.
"""

import json
from collections import Counter
from dataclasses import dataclass, field
from typing import Any
from uuid import uuid4

from modules.study.export_file import StudyExport
from modules.study.store import OtherOwnerError, StudyStore
from modules.sync.operation import Fields, Operation, same
from shared.secrets import decrypt, encrypt

_TABLES = (
    # What the source said about a record when it was last taken over.
    "CREATE TABLE IF NOT EXISTS imported (record TEXT PRIMARY KEY, fields BYTEA NOT NULL)",
    "CREATE TABLE IF NOT EXISTS imports ("
    "number BIGINT PRIMARY KEY, at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    # What each import replaced, here and in `imported`. NULL: nothing was there.
    "CREATE TABLE IF NOT EXISTS import_changes ("
    "import BIGINT NOT NULL REFERENCES imports ON DELETE CASCADE, "
    "record TEXT NOT NULL, version BIGINT NOT NULL, "
    "here BYTEA, source BYTEA, PRIMARY KEY (import, record))",
)


@dataclass
class Report:
    """Counts by type of record, and the names of those left as they were."""

    counts: Counter[tuple[str, str]] = field(default_factory=Counter)
    left: list[str] = field(default_factory=list)


def _sealed(fields: Fields | None) -> bytes | None:
    return None if fields is None else encrypt(json.dumps(fields))


def _opened(row: Any) -> Fields | None:
    return None if row is None or row[0] is None else json.loads(decrypt(row[0]))


def _said(store: StudyStore, record: str) -> Fields | None:
    return _opened(
        store.execute(
            "SELECT fields FROM imported WHERE record = ?", (record,)
        ).fetchone()
    )


def _say(store: StudyStore, record: str, fields: Fields | None) -> None:
    store.execute("DELETE FROM imported WHERE record = ?", (record,))
    if fields is not None:
        store.execute("INSERT INTO imported VALUES (?, ?)", (record, _sealed(fields)))


def _change(old: Fields, new: Fields) -> tuple[Fields, Fields]:
    """What the fields that differ were, and what they become."""
    names = [
        name
        for name in old.keys() | new.keys()
        if not same(old.get(name), new.get(name))
    ]
    return {n: old.get(n) for n in names}, {n: new.get(n) for n in names}


def _decide(store: StudyStore, by: str, **operation: Any) -> int | None:
    """The version it led to, or None for a conflict."""
    made = Operation(id=uuid4(), **operation)
    decision = store.apply(made, b"", by, None)
    return decision.kept.record.version if decision.outcome == "applied" else None


def take_in(store: StudyStore, owner: int, export: StudyExport) -> Report:
    if export.owner != owner:
        raise OtherOwnerError
    for statement in _TABLES:
        store.execute(statement)
    number = store.execute(
        "SELECT coalesce(max(number), 0) + 1 FROM imports"
    ).fetchone()[0]
    store.execute("INSERT INTO imports (number) VALUES (?)", (number,))
    report = Report()
    for part in export.records:
        new = part.model_dump(mode="json", exclude={"id"}, exclude_none=True)
        source, here = _said(store, part.id), store.record(part.id)
        if source is not None and same(source, new):
            report.counts["unchanged", part.type] += 1
            continue
        was, to = _change(source or {}, new)
        # Only an import that was taken back leaves a deletion the source may undo.
        kind = "restore" if here.deleted and source is None else "edit"
        version = _decide(
            store,
            f"import-{number}",
            record=part.id,
            kind=kind,
            base=here.version,
            was=was,
            set=to,
        )
        if version is None:
            report.counts["conflict", part.type] += 1
            report.left.append(part.id)
            continue
        report.counts["added" if source is None else "changed", part.type] += 1
        before = here.fields if here.version and not here.deleted else None
        store.execute(
            "INSERT INTO import_changes VALUES (?, ?, ?, ?, ?)",
            (number, part.id, version, _sealed(before), _sealed(source)),
        )
        _say(store, part.id, new)
    if not any(what in ("added", "changed") for what, _ in report.counts):
        # One that brought nothing must not hide the one before it from an undo.
        store.execute("DELETE FROM imports WHERE number = ?", (number,))
    return report


def take_back(store: StudyStore) -> Report:
    """Undoes the last import. A record edited here since then stays."""
    for statement in _TABLES:
        store.execute(statement)
    number = store.execute("SELECT max(number) FROM imports").fetchone()[0]
    report = Report()
    rows = store.execute(
        "SELECT record, version, here, source FROM import_changes "
        "WHERE import = ? ORDER BY record",
        (number,),
    ).fetchall()
    for record, version, *kept in rows:
        now = store.record(record)
        before, source = (_opened((value,)) for value in kept)
        what = str(now.fields.get("type", "deleted"))
        if now.version != version:
            report.counts["left", what] += 1
            report.left.append(record)
            continue
        if before is None:
            change = {"kind": "delete", "was": now.fields}
        else:
            was, to = _change(now.fields, before)
            change = {"kind": "edit", "was": was, "set": to}
        _decide(store, f"undo-{number}", record=record, base=version, **change)
        report.counts["undone", what] += 1
        _say(store, record, source)
    store.execute("DELETE FROM imports WHERE number = ?", (number,))
    return report
