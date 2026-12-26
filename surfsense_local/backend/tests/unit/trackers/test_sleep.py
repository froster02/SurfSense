import json
from datetime import date

import httpx
import pytest

from modules.trackers.sync import read

pytestmark = pytest.mark.unit


def health(points, answers=None):
    """Read the seven-day view through the same authenticated RPC as the summary."""

    def serve(req):
        assert req.url.path == "/rest/v1/rpc/health_load"
        assert req.headers["Content-Profile"] == "public"
        assert json.loads(req.content) == {"p_from": "2026-12-22"}
        return httpx.Response(
            200,
            json={
                "points": points,
                "answers": answers or [],
                "connection": {
                    "last_import_at": "2026-12-27T09:00:00Z",
                    "last_error": "private",
                },
            },
        )

    with httpx.Client(transport=httpx.MockTransport(serve)) as client:
        return read(
            client,
            "health",
            {"project": "a" * 20, "access": "synthetic", "key": "synthetic"},
            date(2026, 12, 28),
            include_details=True,
        )


def night(day, **extra):
    """Use minutes relative to midnight of the wake date."""
    return {
        "day": f"2026-12-{day}",
        "type": "sleep",
        "payload": {
            "bed": -60,
            "wake": 420,
            "asleep": 411.5,
            "nap": False,
            "main": None,
            "stages": [],
            **extra,
        },
    }


def test_history_does_not_invent_sleep():
    """Prefer the main night, ignore naps, and distinguish missing, pending and zero."""
    points = [
        night(22, nap=True),
        night(23),
        night(23, main=True, bed=0, asleep=380),
        night(24),
        night(24, wake=480, asleep=500),
        night(25, asleep=None),
        night(26),
        night(28, processed=False),
        night(29),
        {"day": "2026-12-28", "type": "steps", "payload": {"value": 0}},
        {"day": "2026-12-27", "type": "steps", "payload": {"value": 130}},
    ]
    values = health(
        points,
        [
            {
                "day": "2026-12-27",
                "check_in": {"note": "private", "gym": [{"minutes": 25}]},
            },
            {"day": "2026-12-28", "check_in": {"gym": [{"minutes": 15}]}},
        ],
    )
    assert values["steps"] == 0 and values["minutes"] == 15
    assert values["lastImportAt"] == "2026-12-27T09:00:00+00:00"
    assert "private" not in str(values)
    days = values["days"]
    assert [d["asleepMinutes"] for d in days] == [
        None,
        380,
        500,
        None,
        411.5,
        None,
        None,
    ]
    assert days[-1]["sleepStatus"] == "pending"
    assert days[0]["sleepStatus"] == "missing"
    assert days[-2]["steps"] == 130 and days[0]["steps"] is None


def test_correction_uses_five_minute_slots():
    """Added slots count while awake, gaps and unknown stages do not."""
    result = health(
        [
            night(
                28,
                stages=[
                    [-60, 0, "light"],
                    [0, 10, "awake"],
                    [10, 15, "unknown"],
                    [20, 420, "deep"],
                ],
            )
        ],
        [
            {
                "day": "2026-12-28",
                "check_in": None,
                "correction": {"bedMin": -65, "wakeMin": 30},
            }
        ],
    )
    last = result["days"][-1]
    assert last["sleepStatus"] == "corrected"
    assert last["asleepMinutes"] == 75


def test_invalid_data_fails_closed():
    """Reject malformed or implausible readings."""
    with pytest.raises(ValueError):
        health([night(28, asleep=-1)])
    with pytest.raises(ValueError):
        health(
            [night(28)],
            [
                {
                    "day": "2026-12-28",
                    "check_in": None,
                    "correction": {"bedMin": 20, "wakeMin": -30},
                }
            ],
        )


def corrected(bed, wake, **extra):
    """One corrected night beside a normal one."""
    answer = {"check_in": None, "correction": {"bedMin": bed, "wakeMin": wake}}
    return health([night(27), night(28, **extra)], [{"day": "2026-12-28", **answer}])[
        "days"
    ]


def test_a_correction_wider_than_the_night_is_cut_to_it():
    """The wearable can shorten a night after the owner corrected it."""
    # Slots run from 90 minutes before the night to 90 minutes after it.
    last = corrected(-240, 900)[-1]
    assert last["sleepStatus"] == "corrected"
    assert last["asleepMinutes"] == 480 + 90 + 90


def test_a_correction_that_misses_the_night_hides_only_that_night():
    """No slot is left to count, which is unknown sleep and not zero."""
    days = corrected(900, 1000)
    assert days[-1]["sleepStatus"] == "missing"
    assert days[-1]["asleepMinutes"] is None
    assert days[-2]["asleepMinutes"] == 411.5


def test_details_keep_this_weeks_workouts_under_gym():
    """The wider sleep window must not widen the Monday week."""
    values = health(
        [],
        [
            {
                "day": "2026-12-27",
                "check_in": {"gym": [{"type": "Cardio", "minutes": 25}]},
            },
            {
                "day": "2026-12-28",
                "check_in": {
                    "gym": [
                        {"type": "Strength", "minutes": 45},
                        {"type": "Yoga", "minutes": 15},
                    ]
                },
            },
        ],
    )
    assert values["sessions"] == 2 and values["minutes"] == 60
    assert values["gym"] == [
        {"day": "2026-12-28", "type": "Strength", "minutes": 45},
        {"day": "2026-12-28", "type": "Other", "minutes": 15},
    ]
    assert len(values["days"]) == 7
