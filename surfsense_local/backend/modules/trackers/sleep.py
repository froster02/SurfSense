"""Sentry Health wake-day summaries. Never forward raw stages or check-ins."""

from datetime import date, datetime, timedelta
from math import ceil, floor, isfinite

SLOT = 5
MARGIN = 90


def _minutes(value):
    if type(value) not in (int, float) or not isfinite(value):
        raise ValueError
    return value


def _corrected(sleep, correction):
    """Match Sentry's slot starts for corrections and midpoints for recorded stages."""
    bed, wake = sleep["bed"], sleep["wake"]
    first = floor((bed - MARGIN) / SLOT) * SLOT
    end = ceil((wake + MARGIN) / SLOT) * SLOT
    start = _minutes(correction["bedMin"])
    stop = _minutes(correction["wakeMin"])
    if start >= stop:
        raise ValueError
    stages = sleep["stages"]
    previous = bed
    for a, b, label in stages:
        if not previous <= _minutes(a) < _minutes(b) <= wake or label not in (
            "awake",
            "unknown",
            "light",
            "deep",
            "rem",
            "asleep",
        ):
            raise ValueError
        previous = b
    # A later import can move the night away from a saved correction.
    slots = [slot for slot in range(first, end, SLOT) if start <= slot < stop]
    if not slots:
        return None
    minutes = 0
    for slot in slots:
        mid = slot + SLOT / 2
        if bed <= mid < wake and stages:
            label = next((kind for a, b, kind in stages if a <= mid < b), "unknown")
            if label in ("awake", "unknown"):
                continue
        minutes += SLOT
    return minutes


def _night(nights, correction):
    if not nights:
        return None, "missing"
    sleep = max(nights, key=lambda s: (bool(s.get("main")), s["wake"] - s["bed"]))
    if sleep.get("processed") is False:
        return None, "pending"
    if correction is not None:
        minutes = _corrected(sleep, correction)
        return minutes, "missing" if minutes is None else "corrected"
    minutes = sleep["asleep"]
    if minutes is None:
        return None, "missing"
    if not 0 <= _minutes(minutes) <= sleep["wake"] - sleep["bed"] + 1:
        raise ValueError
    return minutes, "recorded"


def history(data: dict, today: date) -> dict:
    """Report seven calendar dates, even when the latest night has not arrived."""
    dates = [(today - timedelta(days=n)).isoformat() for n in range(6, -1, -1)]
    nights = {day: [] for day in dates}
    steps = {}
    for point in data["points"]:
        day = point["day"]
        if day not in nights:
            continue
        payload = point["payload"]
        if point["type"] == "steps":
            value = payload["value"]
            if value is not None and (type(value) is not int or value < 0):
                raise ValueError
            steps[day] = value
        elif point["type"] == "sleep" and not payload.get("nap"):
            if not 0 < _minutes(payload["wake"]) - _minutes(payload["bed"]) <= 1440:
                raise ValueError
            nights[day].append(payload)
    corrections = {a["day"]: a.get("correction") for a in data["answers"]}
    days = []
    for day in dates:
        minutes, status = _night(nights[day], corrections.get(day))
        days.append(
            {
                "day": day,
                "steps": steps.get(day),
                "asleepMinutes": minutes,
                "sleepStatus": status,
            }
        )
    imported = (data.get("connection") or {}).get("last_import_at")
    if imported is not None:
        stamp = datetime.fromisoformat(imported)
        if stamp.tzinfo is None:
            raise ValueError
        imported = stamp.isoformat()
    return {"days": days, "lastImportAt": imported}
