"""Workouts since Monday, from the same Sentry Health read as sleep and steps."""

from datetime import date, timedelta

from modules.personal_intelligence.facts import Fact, WorkoutType, fact


def gym_facts(values: dict, today: date) -> list[Fact]:
    workouts = values["gym"]
    monday = today - timedelta(days=today.weekday())
    days = {workout["day"] for workout in workouts}
    kinds: dict[str, list[int]] = {}
    for workout in workouts:
        kinds.setdefault(workout["type"], []).append(workout["minutes"])
    types = sorted(
        (
            WorkoutType(type=kind, sessions=len(minutes), minutes=sum(minutes))
            for kind, minutes in kinds.items()
        ),
        key=lambda row: -row.minutes,
    )
    last = date.fromisoformat(max(days)) if days else None
    return [
        fact("gym_sessions", "sessions", len(workouts), monday, today),
        fact(
            "gym_minutes",
            "minutes",
            sum(workout["minutes"] for workout in workouts),
            monday,
            today,
        ),
        fact("gym_days", "days", len(days), monday, today),
        fact("gym_last_day", "date", last, monday, today, "recorded"),
        fact("gym_types", "minutes", tuple(types), monday, today),
    ]
