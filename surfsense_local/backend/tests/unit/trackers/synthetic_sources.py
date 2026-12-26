"""Invented replies from the four tracker sources, for the contract test and the preview.

Every value is made up. Nothing here comes from a real account.
"""

import json
from datetime import date, timedelta

import httpx

from modules.trackers.study import TOPICS

PROJECT = "a" * 20
SUPABASE = {"project": PROJECT, "key": "synthetic", "access": "synthetic"}
ACCOUNTS = {
    "study": {**SUPABASE, "connection": "synthetic-study"},
    "leetcode": {"key": "synthetic", "connection": "synthetic-leetcode"},
    "health": {**SUPABASE, "connection": "synthetic-health"},
    "expenses": {**SUPABASE, "connection": "synthetic-expenses"},
}
PROBLEMS = [
    ("two-sum", "Two Sum", -3),
    ("merge-intervals", "Merge Intervals", -1),
    ("course-schedule", "Course Schedule", 0),
    ("word-search-ii", "Word Search II", 0),
    ("koko-eating-bananas", "Koko Eating Bananas", 0),
]
# Rupees per purchase: (day of the month, category, amount).
PURCHASES = [
    (1, "Bills & utilities", 1499),
    (2, "Groceries", 842.5),
    (5, "Eating out", 460),
    (9, "Fuel", 1250),
    (12, "Shopping", 3299),
    (15, "Groceries", 1120),
    (18, "Eating out", 785),
    (22, "Health & fitness", 640),
    (24, "Subscriptions", 299),
    (26, "Eating out", 350),
]
EARLIER_MONTHS = {1: 18250, 2: 15600, 4: 21900, 5: 12480}


def _reviews(today: date) -> dict:
    def row(slug, title, **extra):
        return {"titleSlug": slug, "problemName": title, "mastered": False, **extra}

    def due(offset):
        return f"{today + timedelta(days=offset)}T06:00:00+05:30"

    rows = [row(s, t, nextReviewAt=due(offset)) for s, t, offset in PROBLEMS]
    rows += [
        row(f"later-{n}", f"Later {n}", nextReviewAt=due(n + 1)) for n in range(1, 24)
    ]
    rows += [
        row(f"mastered-{n}", f"Mastered {n}", mastered=True, nextReviewAt=None)
        for n in range(1, 13)
    ]
    rows.append(row("friends-one", "Friend's", owner="friend", nextReviewAt=due(-5)))
    return {"reviews": rows}


def _progress() -> list:
    # Three topics started: positions in the source page, as the source stores them.
    first = len(next(iter(TOPICS.values())))
    done = [0, 1, 2, 3, 4, first, first + 1, first + 4]
    return [{"data": {str(position): 1 for position in done}}]


def _health(today: date, logged: list) -> dict:
    def day(back):
        return (today - timedelta(days=back)).isoformat()

    def steps(back, value):
        return {"day": day(back), "type": "steps", "payload": {"value": value}}

    def night(back, asleep, **extra):
        payload = {"bed": -30, "wake": 450, "asleep": asleep, "stages": [], **extra}
        return {"day": day(back), "type": "sleep", "payload": payload}

    points = [steps(6, 8120), steps(5, 10432), steps(4, 0), steps(2, 6904)]
    points += [steps(1, 9250), steps(0, 3410)]
    points += [night(6, 402), night(5, 431.5), night(4, 388), night(2, 455)]
    points += [night(1, 415), night(0, None, processed=False)]
    monday = today - timedelta(days=today.weekday())
    sessions = [
        (monday, "Strength", 50),
        (monday + timedelta(days=2), "Cardio", 30),
        (monday + timedelta(days=2), "Yoga", 20),
    ]
    answers = {}
    for when, kind, minutes in sessions:
        if when <= today:
            gym = answers.setdefault(when.isoformat(), {"gym": []})["gym"]
            gym.append({"type": kind, "minutes": minutes})
    for kind, minutes in logged:
        gym = answers.setdefault(today.isoformat(), {"gym": []})["gym"]
        gym.append({"type": kind, "minutes": minutes})
    rows = [{"day": d, "check_in": check} for d, check in answers.items()]
    corrected = {"day": day(2), "correction": {"bedMin": 0, "wakeMin": 440}}
    match = next((r for r in rows if r["day"] == corrected["day"]), None)
    if match:
        match.update(corrected)
    else:
        rows.append({"check_in": None, **corrected})
    imported = f"{today}T07:42:00+05:30"
    return {
        "points": points,
        "answers": rows,
        "connection": {"last_import_at": imported},
    }


def _documents(today: date) -> list:
    def row(ident, when, category, amount):
        return {
            "id": ident,
            "date": when.isoformat(),
            "a": amount,
            "d": "D",
            "mer": "Invented shop",
            "cat": category,
            "ts": 1,
        }

    current = [
        row(f"now-{n}", today.replace(day=d), category, amount)
        for n, (d, category, amount) in enumerate(PURCHASES)
        if d <= today.day
    ]
    documents = [{"path": f"months/{today:%Y-%m}", "data": {"rows": current}}]
    for back, amount in EARLIER_MONTHS.items():
        index = today.year * 12 + today.month - 1 - back
        when = date(index // 12, index % 12 + 1, 10)
        rows = [row(f"then-{back}", when, "Shopping", amount)]
        documents.append({"path": f"months/{when:%Y-%m}", "data": {"rows": rows}})
    return documents


def client(today: date, logged: list | None = None) -> httpx.Client:
    """An HTTP client that answers for all four sources and reaches no network."""
    logged = [] if logged is None else logged

    def serve(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/api/reviews":
            return httpx.Response(200, json=_reviews(today))
        if path == "/rest/v1/user_progress":
            return httpx.Response(200, json=_progress())
        if path == "/rest/v1/rpc/health_load":
            return httpx.Response(200, json=_health(today, logged))
        if path == "/rest/v1/docs":
            return httpx.Response(200, json=_documents(today))
        if path == "/rest/v1/rpc/health_append_gym":
            entry = json.loads(request.content)
            logged.append((entry["p_type"], entry["p_minutes"]))
            return httpx.Response(200, json=None)
        return httpx.Response(404)

    return httpx.Client(transport=httpx.MockTransport(serve))
