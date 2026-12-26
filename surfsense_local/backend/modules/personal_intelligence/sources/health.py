"""Sentry Health: sleep and steps. No scores, and no word on what they mean."""

from datetime import date, timedelta

from modules.personal_intelligence.facts import Fact, fact


def health_facts(values: dict, today: date) -> list[Fact]:
    days = [{**row, "day": date.fromisoformat(row["day"])} for row in values["days"]]
    first = days[0]["day"]
    last_night = days[-1]
    nights = [row for row in days if row["asleepMinutes"] is not None]
    latest = nights[-1] if nights else None
    # Today is still being walked, so it would pull the average down.
    walked = [
        row["steps"] for row in days if row["day"] < today and row["steps"] is not None
    ]
    yesterday = today - timedelta(days=1)
    return [
        fact(
            "sleep_last_night",
            "minutes",
            last_night["asleepMinutes"],
            today,
            quality=last_night["sleepStatus"],
        ),
        fact(
            "sleep_latest",
            "minutes",
            latest and latest["asleepMinutes"],
            latest["day"] if latest else first,
            latest["day"] if latest else today,
            latest["sleepStatus"] if latest else "missing",
        ),
        fact(
            "sleep_average",
            "minutes",
            _mean([row["asleepMinutes"] for row in nights]),
            first,
            today,
        ),
        fact("sleep_nights", "days", len(nights), first, today),
        fact("steps_today", "steps", values["steps"], today, quality="recorded"),
        fact("steps_average", "steps", _mean(walked), first, yesterday),
        fact("steps_days", "days", len(walked), first, yesterday),
    ]


def _mean(values: list) -> float | None:
    return sum(values) / len(values) if values else None
