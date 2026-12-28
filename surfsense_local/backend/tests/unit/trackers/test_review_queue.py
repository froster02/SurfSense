from datetime import date

import httpx
import pytest

from modules.trackers.sync import read

pytestmark = pytest.mark.unit


def review(slug, due, **extra):
    """One stored review, the owner's unless told otherwise."""
    return {
        "titleSlug": slug,
        "problemName": slug.title(),
        "mastered": False,
        "nextReviewAt": due,
        "owner": "me",
        **extra,
    }


def leetcode(rows, include_details=True):
    """Read an invented review list on 26 December, India time."""

    def serve(request):
        return httpx.Response(200, json={"reviews": rows})

    with httpx.Client(transport=httpx.MockTransport(serve)) as client:
        return read(
            client,
            "leetcode",
            {"key": "synthetic"},
            date(2026, 12, 26),
            include_details=include_details,
        )


def test_a_friends_problems_stay_out_of_every_number():
    """LeetcodeAgain leaves them out of its own due list, emails and progress."""
    rows = [
        review("mine", "2026-12-20T06:00:00Z"),
        review("theirs", "2026-12-19T06:00:00Z", owner="friend"),
        review("done", None, mastered=True),
        review("theirs-done", None, mastered=True, owner="friend"),
    ]
    summary = {"reviews": 2, "due": 1, "mastered": 1}
    assert leetcode(rows, include_details=False) == summary
    assert leetcode(rows) == {
        **summary,
        "queue": [{"slug": "mine", "title": "Mine", "dueDate": "2026-12-20"}],
    }


def test_problems_due_on_one_day_keep_the_source_order():
    """The first three must be the three LeetcodeAgain shows first."""
    rows = [
        review("a-late", "2026-12-24T12:00:00Z"),
        review("z-early", "2026-12-24T01:00:00Z"),
        review("tie-b", "2026-12-24T06:00:00Z"),
        review("tie-a", "2026-12-24T06:00:00Z"),
    ]
    queue = leetcode(rows)["queue"]
    assert [row["slug"] for row in queue] == ["z-early", "tie-a", "tie-b", "a-late"]


def test_the_queue_ends_with_the_india_day():
    """18:30 UTC is midnight in India."""
    rows = [
        review("tonight", "2026-12-26T18:29:59.999Z"),
        review("tomorrow", "2026-12-26T18:30:00Z"),
    ]
    values = leetcode(rows)
    assert values["due"] == 1
    assert values["queue"] == [
        {"slug": "tonight", "title": "Tonight", "dueDate": "2026-12-26"}
    ]


def test_nothing_due_is_an_empty_queue():
    """An empty list means nothing is due; a missing one means it was not asked for."""
    assert leetcode([]) == {"reviews": 0, "due": 0, "mastered": 0, "queue": []}


@pytest.mark.parametrize(
    "broken",
    [
        {"nextReviewAt": None},
        {"nextReviewAt": "soon"},
        {"nextReviewAt": "2026-12-20T06:00:00"},
        {"problemName": " "},
        {"problemName": None},
        {"titleSlug": "../other"},
        {"titleSlug": "good"},
    ],
)
def test_one_broken_row_never_gives_a_shorter_queue(broken):
    """An incomplete list would look like less work than there is."""
    rows = [
        review("good", "2026-12-20T06:00:00Z"),
        {**review("bad", "2026-12-20T06:00:00Z"), **broken},
    ]
    with pytest.raises((ValueError, TypeError)):
        leetcode(rows)
