"""What the facts say, against numbers worked out by hand from the invented sources.

It is Saturday 26 December 2026 in India unless a test moves the clock.
"""

import json
import os
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from modules.personal_intelligence.facts import fact
from modules.trackers.study import TOPICS
from modules.trackers.sync import IST
from tests.unit.trackers.synthetic_sources import ACCOUNTS

pytestmark = pytest.mark.unit

CONTRACT = Path(__file__).with_name("facts_contract.json")
WEEK = ("2026-12-21", "2026-12-26")
MONTH = ("2026-12-01", "2026-12-26")
TODAY = ("2026-12-26", "2026-12-26")
SEVEN_DAYS = ("2026-12-20", "2026-12-26")


@pytest.fixture
def allowed(install):
    """Everything allowed, so that only the sources decide what comes back."""
    install.turn(True)
    for source in ACCOUNTS:
        install.allow(source)
    return install


def by_metric(install, source):
    """Return one source's facts, named, as (value, unit, quality, days)."""
    reply = install.facts(source).json()
    assert reply["status"] == "live", reply
    rows = {
        f["metric"]: (f["value"], f["unit"], f["quality"], (f["start"], f["end"]))
        for f in reply["facts"]
    }
    assert len(rows) == len(reply["facts"])
    return rows


def test_study_facts(allowed):
    """Counts, what is left, topics and the one next question."""
    facts = by_metric(allowed, "study")
    calculated = {
        "study_completed": (8, "questions"),
        "study_total": (50, "questions"),
        "study_remaining": (42, "questions"),
        "study_percent": (16.0, "percent"),
        "study_must_do_left": (15, "questions"),
    }
    for metric, (value, unit) in calculated.items():
        assert facts[metric] == (value, unit, "calculated", TODAY)
    topics = facts["study_topics"][0]
    assert topics[:3] == [
        {"name": "Arrays, Strings & Hashing", "completed": 5, "total": 9},
        {"name": "Sliding Window", "completed": 2, "total": 4},
        {"name": "Binary Search", "completed": 1, "total": 4},
    ]
    assert len(topics) == 9
    assert facts["study_next"][0] == {
        "title": "Number of Islands",
        "topic": "Graphs — BFS / DFS / Topological Sort",
        "difficulty": "Medium",
        "must_do": True,
    }


def progress(*done):
    """Return Study Sprint's stored form of these completed positions."""
    return [{"data": {str(position): 1 for position in done}}]


def test_the_next_question_is_a_fixed_rule(allowed):
    """Pending must-do first, then a topic already begun, then source order."""
    items = [question for topic in TOPICS.values() for question in topic]
    must_do = [n for n, (_, _, needed) in enumerate(items) if needed]

    def next_title(*done):
        allowed.replies["user_progress"] = progress(*done)
        value = by_metric(allowed, "study")["study_next"][0]
        return value and value["title"]

    assert next_title() == "Two Sum"
    # Every topic has begun once its must-do questions are done.
    assert next_title(*must_do) == "Container With Most Water"
    assert next_title(*range(50)) is None
    assert by_metric(allowed, "study")["study_remaining"][0] == 0


def test_study_progress_that_never_synced_is_unknown_not_zero(allowed):
    """No row in the source means nobody knows, for every study fact."""
    allowed.replies["user_progress"] = []
    for value, _, quality, _ in by_metric(allowed, "study").values():
        assert (value, quality) == (None, "missing")


def test_leetcode_facts(allowed):
    """The owner's own problems only, in the source's order."""
    facts = by_metric(allowed, "leetcode")
    assert facts["reviews_total"] == (40, "problems", "calculated", TODAY)
    assert facts["reviews_mastered"][0] == 12
    assert facts["reviews_due"][0] == 5
    assert facts["reviews_overdue"][0] == 2
    assert facts["reviews_oldest_due"] == ("2026-12-23", "date", "recorded", TODAY)
    queue = facts["reviews_queue"][0]
    assert queue[:3] == [
        {"slug": "two-sum", "title": "Two Sum", "due": "2026-12-23"},
        {"slug": "merge-intervals", "title": "Merge Intervals", "due": "2026-12-25"},
        {"slug": "course-schedule", "title": "Course Schedule", "due": "2026-12-26"},
    ]
    assert len(queue) == 5 and "friends-one" not in json.dumps(queue)


def test_an_empty_review_queue_is_a_real_zero(allowed):
    """Nothing due is known, but there is no oldest date to give."""
    allowed.replies["/reviews"] = {"reviews": []}
    facts = by_metric(allowed, "leetcode")
    assert facts["reviews_due"][:3] == (0, "problems", "calculated")
    assert facts["reviews_overdue"][0] == 0
    assert facts["reviews_queue"][0] == []
    assert facts["reviews_oldest_due"][:3] == (None, "date", "missing")


def test_health_facts(allowed):
    """Averages are over measured nights and full days only."""
    facts = by_metric(allowed, "health")
    assert facts["sleep_last_night"] == (None, "minutes", "pending", TODAY)
    day = ("2026-12-25", "2026-12-25")
    assert facts["sleep_latest"] == (415, "minutes", "recorded", day)
    # (402 + 431.5 + 388 + 440 corrected + 415) / 5
    assert facts["sleep_average"] == (415.3, "minutes", "calculated", SEVEN_DAYS)
    assert facts["sleep_nights"][0] == 5
    assert facts["steps_today"] == (3410, "steps", "recorded", TODAY)
    # (8120 + 10432 + 0 + 6904 + 9250) / 5, without today, which is not over
    full_days = ("2026-12-20", "2026-12-25")
    assert facts["steps_average"] == (6941.2, "steps", "calculated", full_days)
    assert facts["steps_days"][0] == 5


def test_health_and_gym_come_from_one_read(allowed):
    """Two trackers in the interface, one account and one request."""
    facts = by_metric(allowed, "health")
    assert facts["gym_sessions"] == (3, "sessions", "calculated", WEEK)
    assert facts["gym_minutes"] == (100, "minutes", "calculated", WEEK)
    assert facts["gym_days"][0] == 2
    assert facts["gym_last_day"] == ("2026-12-23", "date", "recorded", WEEK)
    assert facts["gym_types"][0] == [
        {"type": "Strength", "sessions": 1, "minutes": 50},
        {"type": "Cardio", "sessions": 1, "minutes": 30},
        {"type": "Other", "sessions": 1, "minutes": 20},
    ]
    assert allowed.asked == ["/rest/v1/rpc/health_load"]


def night(day, asleep, **extra):
    """Return one recorded night as Sentry Health sends it."""
    payload = {"bed": -30, "wake": 450, "asleep": asleep, "stages": [], **extra}
    return {"day": day, "type": "sleep", "payload": payload}


def health(points=(), answers=()):
    """Return a whole Sentry Health reply."""
    return {"points": list(points), "answers": list(answers)}


def test_a_measured_zero_differs_from_no_measurement(allowed):
    """Zero minutes and zero steps are readings; an absent one is unknown."""
    today = "2026-12-26"
    steps = {"day": today, "type": "steps", "payload": {"value": 0}}
    allowed.replies["health_load"] = health([night(today, 0), steps])
    facts = by_metric(allowed, "health")
    assert facts["sleep_last_night"][:3] == (0, "minutes", "recorded")
    assert facts["sleep_average"][0] == 0 and facts["sleep_nights"][0] == 1
    assert facts["steps_today"][:3] == (0, "steps", "recorded")
    # No full day was counted, so there is no average, though today has a value.
    assert facts["steps_average"][:3] == (None, "steps", "missing")
    allowed.replies["health_load"] = health()
    facts = by_metric(allowed, "health")
    for metric in ("sleep_last_night", "sleep_latest", "sleep_average", "steps_today"):
        assert facts[metric][0] is None and facts[metric][2] == "missing"
    assert facts["sleep_nights"][:3] == (0, "days", "calculated")
    assert facts["gym_sessions"][0] == 0 and facts["gym_minutes"][0] == 0
    assert facts["gym_last_day"][:3] == (None, "date", "missing")


def test_a_corrected_and_a_fractional_night_keep_what_they_are(allowed):
    """The owner's correction is named as one, and half minutes are not rounded."""
    today = "2026-12-26"
    corrected = {
        "day": today,
        "check_in": None,
        "correction": {"bedMin": 0, "wakeMin": 440},
    }
    allowed.replies["health_load"] = health([night(today, 400)], [corrected])
    assert by_metric(allowed, "health")["sleep_last_night"][:3] == (
        440,
        "minutes",
        "corrected",
    )
    allowed.replies["health_load"] = health([night(today, 431.5)])
    assert by_metric(allowed, "health")["sleep_last_night"][0] == 431.5


def test_the_last_import_is_not_the_time_of_a_measurement(allowed):
    """Three different times: the night, Google's import and this read."""
    reply = allowed.facts("health").json()
    where = reply["provenance"]
    assert where["imported_at"] == "2026-12-26T07:42:00+05:30"
    assert where["fetched_at"] == "2026-12-26T14:30:00+05:30"
    latest = next(f for f in reply["facts"] if f["metric"] == "sleep_latest")
    assert latest["start"] == "2026-12-25"
    assert allowed.facts("study").json()["provenance"]["imported_at"] is None


def test_expense_facts(allowed):
    """Whole paise, with the categories Expense Filer's own rules gave."""
    facts = by_metric(allowed, "expenses")
    assert facts["spent_month"] == (1054450, "paise", "calculated", MONTH)
    assert facts["purchases_month"] == (10, "purchases", "calculated", MONTH)
    top = {"label": "Shopping", "paise": 329900}
    assert facts["spent_top_category"] == (top, "paise", "calculated", MONTH)
    categories = facts["spent_categories"][0]
    assert categories[0] == top and categories[-1]["label"] == "Subscriptions"
    assert sum(row["paise"] for row in categories) == 1054450
    half_year = ("2026-07-01", "2026-12-26")
    # September has no rows at all. It is left out, never shown as zero.
    assert facts["spent_history"] == (
        [
            {"first": "2026-07-01", "paise": 1248000},
            {"first": "2026-08-01", "paise": 2190000},
            {"first": "2026-10-01", "paise": 1560000},
            {"first": "2026-11-01", "paise": 1825000},
            {"first": "2026-12-01", "paise": 1054450},
        ],
        "paise",
        "calculated",
        half_year,
    )
    # November against October; December is not over.
    two_months = ("2026-10-01", "2026-11-30")
    assert facts["spent_change"] == (265000, "paise", "calculated", two_months)


def rows(month, *purchases):
    """Return one month of Expense Filer rows, each (day, amount, category)."""
    return {
        "path": f"months/{month}",
        "data": {
            "rows": [
                {
                    "id": f"{month}-{n}",
                    "date": f"{month}-{day:02}",
                    "a": amount,
                    "d": "D",
                    "mer": "Invented shop",
                    "cat": category,
                    "ts": 1,
                }
                for n, (day, amount, category) in enumerate(purchases)
            ]
        },
    }


def test_a_month_without_spending_is_zero_and_one_without_rows_unknown(allowed):
    """A month of transfers only cost nothing; a month nobody imported is unknown."""
    moved = (3, 900, "Self transfer")
    allowed.replies["/docs"] = [rows("2026-12", moved), rows("2026-11", moved)]
    facts = by_metric(allowed, "expenses")
    assert facts["spent_month"][:3] == (0, "paise", "calculated")
    assert facts["purchases_month"][0] == 0 and facts["spent_categories"][0] == []
    assert facts["spent_top_category"][:3] == (None, "paise", "missing")
    assert facts["spent_change"][:3] == (None, "paise", "missing")
    allowed.replies["/docs"] = [rows("2026-10", (3, 900, "Fuel"))]
    facts = by_metric(allowed, "expenses")
    for metric in ("spent_month", "purchases_month", "spent_categories"):
        assert facts[metric][0] is None and facts[metric][2] == "missing"
    assert facts["spent_history"][0] == [{"first": "2026-10-01", "paise": 90000}]


@pytest.mark.parametrize(
    ("now", "week", "month", "change"),
    [
        # Friday 1 January: the week began last year, the month today.
        ("2027-01-01T00:00:30", "2026-12-28", "2027-01-01", "2026-11-01"),
        ("2028-02-29T09:00:00", "2028-02-28", "2028-02-01", "2027-12-01"),
        ("2028-03-01T09:00:00", "2028-02-28", "2028-03-01", "2028-01-01"),
        ("2026-12-28T00:00:00", "2026-12-28", "2026-12-01", "2026-10-01"),
    ],
)
def test_weeks_and_months_follow_the_india_calendar(allowed, now, week, month, change):
    """Around new year, leap day and a Monday, whatever the server's own zone."""
    allowed.now = datetime.fromisoformat(now).replace(tzinfo=IST)
    today = now[:10]
    facts = by_metric(allowed, "health")
    assert facts["gym_sessions"][3] == (week, today)
    facts = by_metric(allowed, "expenses")
    assert facts["spent_month"][3] == (month, today)
    first, last = facts["spent_change"][3]
    ends = datetime.fromisoformat(month) - timedelta(days=1)
    assert (first, last) == (change, ends.date().isoformat())


def test_facts_expire_with_the_india_day(allowed):
    """Late in the evening in India, and still the day before elsewhere."""
    allowed.now = datetime(2026, 12, 31, 23, 59, tzinfo=IST)
    where = allowed.facts("study").json()["provenance"]
    assert where["expires_at"] == "2027-01-01T00:00:00+05:30"


def test_each_fact_has_a_name_of_its_own_that_says_nothing(allowed):
    """A later read gives new names, so an old reference matches nothing."""
    first = [f["ref"] for f in allowed.facts("health").json()["facts"]]
    second = [f["ref"] for f in allowed.facts("health").json()["facts"]]
    assert len({*first, *second}) == len(first) + len(second)


@pytest.mark.parametrize(
    ("value", "quality"), [(0, "missing"), (0, "pending"), (None, "recorded")]
)
def test_a_value_and_its_quality_must_agree(value, quality):
    """No code path can make a number of an unknown, or the reverse."""
    today = datetime(2026, 12, 26, tzinfo=IST).date()
    made = {"start": today, "end": today, "unit": "steps", "metric": "steps_today"}
    with pytest.raises(ValueError):
        type(fact("steps_today", "steps", 1, today))(
            value=value, quality=quality, **made
        )


def test_the_replies_the_interface_is_built_on(allowed):
    """The real routes' output, which the frontend's tests render too.

    After an intended change, rewrite it with UPDATE_TRACKER_CONTRACT=1.
    """
    replies = {source: allowed.facts(source).json() for source in ACCOUNTS}
    for reply in replies.values():
        reply["provenance"] |= {"connection": "synthetic", "policy_revision": "one"}
        for number, row in enumerate(reply["facts"]):
            row["ref"] = f"fact-{number}"
    if os.environ.get("UPDATE_TRACKER_CONTRACT"):
        CONTRACT.write_text(
            json.dumps(replies, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
    assert replies == json.loads(CONTRACT.read_text(encoding="utf-8"))
