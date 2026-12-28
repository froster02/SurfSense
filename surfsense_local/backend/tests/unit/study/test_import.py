import copy
import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from uuid import uuid4

import pytest

from api.config import get_settings
from modules.study.__main__ import main
from modules.study.export_file import ExportError, read_export
from modules.study.importing import take_back, take_in
from modules.study.store import OtherOwnerError, study_store
from modules.sync.operation import Operation

pytestmark = [pytest.mark.unit, pytest.mark.usefixtures("database")]

OWNER = 1001
PRIVATE = "invented private note 7f3a"
EXPORT = {
    "format": "frostos-study-1",
    "owner": OWNER,
    "records": [
        {"id": "g1", "type": "goal", "title": "Java", "order": 0, "archived": False},
        {"id": "g2", "type": "goal", "title": "Old", "order": 1, "archived": True},
        {"id": "t1", "type": "topic", "goal": "g1", "title": "Streams", "order": 0},
        {
            "id": "m1",
            "type": "material",
            "goal": "g1",
            "title": "Tips",
            "order": 0,
            "body": "Read twice",
        },
        {
            "id": "q1",
            "type": "question",
            "goal": "g1",
            "topic": "t1",
            "title": "What is a stream?",
            "order": 0,
        },
        {
            "id": "q2",
            "type": "question",
            "goal": "g2",
            "title": "What is a list?",
            "order": 0,
        },
        {"id": "p1", "type": "progress", "item": "q1", "kind": "status", "value": 2},
        {"id": "p2", "type": "progress", "item": "q2", "kind": "done", "value": True},
        {"id": "n1", "type": "note", "item": "q1", "text": PRIVATE * 4000},
        {
            "id": "r1",
            "type": "revision",
            "item": "q1",
            "stage": 1,
            "next": "2026-12-30",
        },
    ],
}


def export(**fields):
    """The export with single fields changed, such as p1={"value": 3}."""
    made = copy.deepcopy(EXPORT)
    for record in made["records"]:
        record |= fields.get(record["id"], {})
    return read_export(json.dumps(made))


def bring(made=None):
    """One import in a transaction of its own, as counts without the types."""
    with study_store(OWNER) as store:
        return summed(take_in(store, OWNER, made or export()))


def undo():
    """Takes the last import back, in a transaction of its own."""
    with study_store(OWNER) as store:
        return summed(take_back(store))


def summed(report):
    """The report without the types of record."""
    counts = {}
    for (what, _), count in report.counts.items():
        counts[what] = counts.get(what, 0) + count
    return SimpleNamespace(counts=counts, left=report.left)


def here(record):
    """The record as FrostOS has it now."""
    with study_store(OWNER) as store:
        return store.record(record)


def edit(record, **fields):
    """The owner changes a record in FrostOS."""
    with study_store(OWNER) as store:
        now = store.record(record)
        was = {name: now.fields.get(name) for name in fields}
        operation = Operation(
            id=uuid4(),
            record=record,
            kind="edit",
            base=now.version,
            was=was,
            set=fields,
        )
        assert store.apply(operation, b"", "phone", None).outcome == "applied"


def everything():
    """Every record, as a device would read them."""
    with study_store(OWNER) as store:
        return store.changes(0, None).records


def test_an_import_keeps_every_record_as_it_was():
    """Archived goals and a note far over the sync's 48 KB included."""
    assert bring().counts == {"added": 10}
    kept = {k.id: k.record.fields for k in everything()}
    assert kept == {
        r["id"]: {name: value for name, value in r.items() if name != "id"}
        for r in EXPORT["records"]
    }


def test_the_same_import_again_changes_nothing():
    """Not even a version, so no device reads anything again."""
    bring()
    before = everything()
    assert bring().counts == {"unchanged": 10}
    assert everything() == before


def test_a_later_import_brings_only_what_changed_in_the_source():
    """The final import before a switch is this one."""
    bring()
    assert bring(export(p1={"value": 3})).counts == {"unchanged": 9, "changed": 1}
    assert here("p1").fields["value"] == 3
    assert here("p2").version == 1


def test_reordered_questions_keep_their_own_progress():
    """The source app moved it to whatever took the place."""
    bring()
    bring(export(q1={"order": 1, "title": "What is a stream, again?"}))
    assert here("q1").fields["order"] == 1
    progress = here("p1")
    assert (progress.version, progress.fields["item"]) == (1, "q1")


def test_an_edit_made_here_is_never_overwritten():
    """It is reported until the two agree."""
    bring()
    edit("p1", value=1)
    # The source says what it said before: nothing to bring.
    assert bring().counts == {"unchanged": 10}
    later = bring(export(p1={"value": 3}))
    assert later.left == ["p1"]
    assert here("p1").fields["value"] == 1
    # Not settled by being asked once.
    assert bring(export(p1={"value": 3})).left == ["p1"]


def test_an_edit_here_and_another_field_in_the_source_are_both_kept():
    """Fields are decided one by one, as between two devices."""
    bring()
    edit("q1", title="My words")
    bring(export(q1={"order": 5}))
    assert here("q1").fields["title"] == "My words"
    assert here("q1").fields["order"] == 5


def test_a_record_deleted_here_does_not_come_back():
    """Also not when the source changed it since."""
    bring()
    with study_store(OWNER) as store:
        now = store.record("n1")
        gone = Operation(
            id=uuid4(), record="n1", kind="delete", base=now.version, was=now.fields
        )
        store.apply(gone, b"", "phone", None)
    assert bring().counts == {"unchanged": 10}
    assert bring(export(n1={"text": "new words"})).left == ["n1"]
    assert here("n1").deleted


def test_a_first_import_can_be_taken_back_and_made_again():
    """What an undo removed is not what the owner deleted."""
    bring()
    assert undo().counts == {"undone": 10}
    assert all(kept.record.deleted for kept in everything())
    assert bring().counts == {"added": 10}
    assert here("n1").fields["text"] == PRIVATE * 4000


def test_undo_goes_back_one_import_and_spares_later_edits():
    """One that brought nothing in between does not count."""
    bring()
    bring(export(p1={"value": 3}, p2={"value": 7}))
    bring(export(p1={"value": 3}, p2={"value": 7}))
    edit("p2", value=9)
    back = undo()
    assert back.counts == {"undone": 1, "left": 1}
    assert back.left == ["p2"]
    assert here("p1").fields["value"] == 2
    assert here("p2").fields["value"] == 9
    # The source's value counts as new again.
    assert bring(export(p1={"value": 3}, p2={"value": 7})).counts["changed"] == 1


def test_a_database_that_names_no_encoding(monkeypatch):
    """A server set up without a locale makes one, and gives text back as bytes."""
    import psycopg

    with psycopg.connect(autocommit=True) as connection:
        connection.execute("DROP DATABASE IF EXISTS plain")
        connection.execute(
            "CREATE DATABASE plain ENCODING 'SQL_ASCII' LOCALE 'C' TEMPLATE template0"
        )
    monkeypatch.setenv("PGDATABASE", "plain")
    bring()
    assert set(undo().counts) == {"undone"}


def test_undo_with_nothing_to_undo():
    """It says so and does not fail."""
    assert undo().counts == {}


def test_two_imports_at_once_make_one():
    """The second waits, then finds nothing new."""
    with ThreadPoolExecutor(4) as pool:
        counts = [done.counts for done in pool.map(lambda _: bring(), range(4))]
    assert sorted(counts, key=str) == [{"added": 10}] + [{"unchanged": 10}] * 3


def test_another_owners_export_or_store_is_refused():
    """Neither side may be another account's."""
    theirs = read_export(json.dumps(EXPORT | {"owner": 2002}))
    with pytest.raises(OtherOwnerError):
        bring(theirs)
    bring()
    with pytest.raises(OtherOwnerError), study_store(2002):
        pass
    assert len(everything()) == 10


def test_a_failure_halfway_keeps_nothing():
    """One transaction holds the whole import."""
    broken = export()
    broken.records.append(SimpleNamespace(id="x", type="x"))
    with pytest.raises(AttributeError):
        bring(broken)
    assert everything() == []


def test_nothing_private_is_readable_in_the_database():
    """A dump of the database alone shows no content."""
    import psycopg

    bring()
    with psycopg.connect() as connection:
        rows = connection.execute(
            "SELECT encode(fields, 'escape') FROM study.records "
            "UNION ALL SELECT encode(fields, 'escape') FROM study.imported"
        ).fetchall()
    assert len(rows) == 20
    assert not any("private" in text or "stream" in text for (text,) in rows)


@pytest.mark.parametrize(
    "change",
    [
        {"q1": {"goal": "t1"}},
        {"q1": {"topic": "nowhere"}},
        {"p1": {"item": "p2"}},
        {"q1": {"extra": PRIVATE}},
        {"n1": {"text": [PRIVATE]}},
        {"t1": {"id": "g1"}},
        {"n1": {"type": PRIVATE}},
    ],
)
def test_a_file_that_does_not_hold_together_is_refused(change):
    """And the reason never quotes it."""
    with pytest.raises(ExportError) as refused:
        export(**change)
    assert PRIVATE not in str(refused.value)


def command(monkeypatch, *words, given=EXPORT):
    """Runs it with an export on standard input."""
    text = io.TextIOWrapper(io.BytesIO(json.dumps(given).encode()))
    monkeypatch.setattr(sys, "stdin", text)
    return main(list(words))


def test_the_command_previews_without_writing_then_imports_and_undoes(
    monkeypatch, capsys
):
    """And prints counts only, never a title or a note."""
    import psycopg

    monkeypatch.setenv("SURFSENSE_LOCAL_OWNER_GITHUB_ID", str(OWNER))
    get_settings.cache_clear()
    assert command(monkeypatch, "preview") == 0
    assert "Nothing was written" in capsys.readouterr().out
    with psycopg.connect() as connection:
        made = connection.execute("SELECT to_regnamespace('study')").fetchone()
    assert made == (None,)
    assert command(monkeypatch, "import") == 0
    assert len(everything()) == 10
    assert command(monkeypatch, "undo") == 0
    out = capsys.readouterr().out
    assert "undone" in out
    assert "private" not in out
    assert "stream" not in out
    assert command(monkeypatch, "import", given=EXPORT | {"owner": 2002}) == 1
    monkeypatch.delenv("SURFSENSE_LOCAL_OWNER_GITHUB_ID")
    get_settings.cache_clear()
    assert command(monkeypatch, "import") == 1
    get_settings.cache_clear()
