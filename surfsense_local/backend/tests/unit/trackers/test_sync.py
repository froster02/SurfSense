from datetime import date

import httpx
import pytest

from modules.trackers.sync import read

pytestmark = pytest.mark.unit

TODAY = date(2026, 12, 26)


def source(data, tracker):
    """Run the adapter against an invented upstream response."""

    def serve(request):
        assert request.url.scheme == "https"
        assert (
            request.headers.get("x-api-key" if tracker == "leetcode" else "apikey")
            == "synthetic"
        )
        if tracker != "leetcode":
            assert request.headers["authorization"] == "Bearer owner"
            # A project may expose other schemas first; PostgREST then defaults there.
            assert request.headers["accept-profile"] == "public"
            assert request.headers["content-profile"] == "public"
        return httpx.Response(200, json=data)

    with httpx.Client(transport=httpx.MockTransport(serve)) as client:
        return read(
            client,
            tracker,
            {"project": "a" * 20, "key": "synthetic", "access": "owner"},
            TODAY,
        )


def test_reviews_only_counts_and_ist_boundary():
    """Count each review once and include the final minute of the local day."""
    rows = [
        {
            "titleSlug": str(i),
            "mastered": False,
            "nextReviewAt": f"2026-12-26T18:3{i}:00Z",
            "note": "private",
        }
        for i in range(2)
    ]
    rows[0]["nextReviewAt"] = "2026-12-26T18:29:59Z"
    rows.append({"titleSlug": "done", "mastered": True, "nextReviewAt": None})
    assert source({"reviews": rows}, "leetcode") == {
        "reviews": 3,
        "due": 1,
        "mastered": 1,
    }
    with pytest.raises(ValueError):
        source({"reviews": rows + rows}, "leetcode")


def test_dossier_only_and_no_cross_page_inflation():
    """Treat absent progress as unknown and reject malformed records."""
    assert source([{"data": {"0": 1, "4": 1}}], "study") == {"completed": 2}
    assert source([], "study") == {"completed": None}
    with pytest.raises(ValueError):
        source([{"data": {"0": "private"}}], "study")


def test_manual_workouts_missing_steps_and_monday_cutoff():
    """Keep missing steps distinct from a recorded zero."""
    entries = [
        {"day": d, "check_in": {"gym": [{"minutes": 35}], "energy": 2}}
        for d in ["2026-12-20", "2026-12-21"]
    ]
    assert source({"points": [], "answers": entries}, "health") == {
        "steps": None,
        "sessions": 1,
        "minutes": 35,
        "gym": [{"day": "2026-12-21", "type": "Other", "minutes": 35}],
    }
    assert source(
        {
            "points": [
                {"day": TODAY.isoformat(), "type": "steps", "payload": {"value": 87}}
            ],
            "answers": [],
        },
        "health",
    ) == {"steps": 87, "sessions": 0, "minutes": None, "gym": []}


def test_gym_week_lists_each_workout_with_its_kind():
    """List this week's workouts by day and kind; unknown kinds stay visible as Other."""
    entries = [
        {
            "day": "2026-12-22",
            "check_in": {
                "gym": [
                    {"type": "Strength", "minutes": 50},
                    {"type": "Yoga", "minutes": 20},
                ]
            },
        },
        {"day": "2026-12-20", "check_in": {"gym": [{"type": "Cardio", "minutes": 30}]}},
    ]
    result = source({"points": [], "answers": entries}, "health")
    assert result["sessions"] == 2
    assert result["minutes"] == 70
    assert result["gym"] == [
        {"day": "2026-12-22", "type": "Strength", "minutes": 50},
        {"day": "2026-12-22", "type": "Other", "minutes": 20},
    ]


def test_spend_with_cash_matching_override_and_exclusions():
    """Offset cash withdrawals only once and respect filing overrides."""

    def debit(i, cat, amount):
        return {
            "id": i,
            "cat": cat,
            "d": "D",
            "a": amount,
            "date": "2026-12-01",
            "ts": 1,
            "mer": "Synthetic",
        }

    docs = [
        {
            "path": "months/2026-12",
            "data": {
                "rows": [
                    debit("a", "Cash withdrawal", 50),
                    debit("b", "Food", 13.01),
                    debit("c", "Investments", 20),
                    debit("d", "Other", 75),
                    debit("e", "Other", 5.03),
                ]
            },
        },
        {"path": "marks/b", "data": {"cat": "Self transfer"}},
        {"path": "hand/f", "data": debit("f", "Food", 20)},
        {"path": "hand/g", "data": dict(debit("g", "Food", 30), by="Her")},
        {"path": "rules/SYNTHETIC", "data": {"cat": "Card bill payment", "d": "C"}},
    ]
    assert source(docs, "expenses") == {"spent": 13003, "purchases": 4}
    assert source([], "expenses") == {"spent": None, "purchases": 0}
