from uuid import uuid4

import pytest

from modules.sync.merge import Record, merged
from modules.sync.operation import Operation

pytestmark = pytest.mark.unit

NOW = Record(3, False, {"title": "a", "done": False})


def operation(kind="edit", base=3, **given) -> Operation:
    """One change, with only what the test is about spelled out."""
    return Operation(id=uuid4(), record="r", kind=kind, base=base, **given)


def test_a_new_record():
    """The first edit of an unknown record makes it, at version 1."""
    made = merged(Record(), operation(base=0, set={"title": "a"}))
    assert made == Record(1, False, {"title": "a"})


def test_an_edit_of_what_was_seen():
    """An edit of current values changes its own fields only."""
    after = merged(NOW, operation(was={"title": "a"}, set={"title": "b"}))
    assert after == Record(4, False, {"title": "b", "done": False})


def test_edits_of_different_fields_are_both_kept():
    """A stale edit fits when nobody touched its field."""
    stale = operation(base=1, was={"done": False}, set={"done": True})
    assert merged(NOW, stale) == Record(4, False, {"title": "a", "done": True})


def test_edits_of_one_field_ask():
    """A field changed by someone else is never overwritten."""
    stale = operation(base=1, was={"title": "old"}, set={"title": "b"})
    assert merged(NOW, stale) is None


def test_one_field_in_conflict_holds_back_the_whole_edit():
    """An edit is taken whole or not at all."""
    stale = operation(
        base=1, was={"title": "old", "done": False}, set={"title": "b", "done": True}
    )
    assert merged(NOW, stale) is None


def test_the_same_edit_made_twice_is_not_a_conflict():
    """Two devices that agree have nothing to decide."""
    stale = operation(base=1, was={"title": "old"}, set={"title": "a"})
    assert merged(NOW, stale) is NOW


def test_true_is_not_one():
    """Python's equality would take 1 for what the person saw as true."""
    now = Record(1, False, {"done": True})
    assert merged(now, operation(base=1, was={"done": 1}, set={"done": 0})) is None


def test_a_number_never_given_out_asks():
    """A version from before a restore proves nothing here."""
    ahead = operation(base=9, was={"title": "a"}, set={"title": "b"})
    assert merged(NOW, ahead) is None


def test_a_record_made_twice_under_one_name_asks():
    """A new record never replaces one that is there."""
    assert merged(NOW, operation(base=0, set={"title": "b"})) is None


class TestDeletion:
    MARK = Record(4, True)

    def test_of_what_was_seen_leaves_a_mark_without_the_content(self):
        assert merged(NOW, operation("delete", was=NOW.fields)) == self.MARK

    @pytest.mark.parametrize(
        "was", [{"title": "old", "done": False}, {"title": "a"}], ids=["edited", "new"]
    )
    def test_of_something_changed_meanwhile_asks(self, was):
        assert merged(NOW, operation("delete", base=1, was=was)) is None

    def test_twice_is_one(self):
        assert merged(self.MARK, operation("delete", was=NOW.fields)) is self.MARK

    def test_a_late_edit_never_brings_it_back(self):
        late = operation(was={"title": "a"}, set={"title": "b"})
        assert merged(self.MARK, late) is None
        assert merged(self.MARK, operation(base=0, set={"title": "b"})) is None

    def test_only_a_restore_that_saw_the_deletion_does(self):
        assert merged(self.MARK, operation("restore", base=3, set={"x": 1})) is None
        assert merged(self.MARK, operation("restore", base=4, set={"x": 1})) == Record(
            5, False, {"x": 1}
        )
