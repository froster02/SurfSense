"""Only busy minutes leave this module. Failed coverage is never free time."""

import math
import re
from datetime import date, datetime, time, timedelta

import httpx

from modules.trackers.sync import IST

URL = "https://www.googleapis.com/calendar/v3/freeBusy"


def instant(value: str) -> datetime:
    if not re.fullmatch(
        r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})", value
    ):
        raise ValueError
    return datetime.fromisoformat(value)


def busy(client: httpx.Client, token: str, day: date) -> list[list[int]]:
    start = datetime.combine(day, time(), IST)
    end = start + timedelta(days=1)
    response = client.post(
        URL,
        headers={"Authorization": "Bearer " + token},
        json={
            "timeMin": start.isoformat(),
            "timeMax": end.isoformat(),
            "timeZone": "Asia/Kolkata",
            "items": [{"id": "primary"}],
        },
        follow_redirects=False,
    )
    response.raise_for_status()
    data = response.json()
    if (
        data.get("error")
        or data.get("groups")
        or instant(data["timeMin"]) != start
        or instant(data["timeMax"]) != end
    ):
        raise ValueError
    calendar = data["calendars"]["primary"]
    if calendar.get("errors", []) != [] or not isinstance(calendar["busy"], list):
        raise ValueError
    intervals = []
    for entry in calendar["busy"]:
        left, right = instant(entry["start"]), instant(entry["end"])
        if right <= left:
            raise ValueError
        if left < end and right > start:
            intervals.append(
                (
                    max(0, math.floor((left - start).total_seconds() / 60)),
                    min(1440, math.ceil((right - start).total_seconds() / 60)),
                )
            )
    result: list[list[int]] = []
    for first, last in sorted(intervals):
        if result and first <= result[-1][1]:
            result[-1][1] = max(result[-1][1], last)
        else:
            result.append([first, last])
    return result
