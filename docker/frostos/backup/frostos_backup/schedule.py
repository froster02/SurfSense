"""When a backup is due or late, and which old backups may be removed."""

from datetime import UTC, datetime, timedelta

EVERY = timedelta(hours=6)
RETRY = timedelta(minutes=15)
# A backup and its upload get this long before they count as late.
GRACE = timedelta(hours=1)
KEEP_ALL = timedelta(days=7)
KEEP_DAILY = timedelta(days=30)
KEEP_NEWEST = 4

_NAME = "frostos-%Y%m%dT%H%M%SZ.tar.age"


def due(now: datetime, last: datetime | None, tried: datetime | None) -> bool:
    """Wall-clock ages, so a Mac that slept through intervals owes one backup."""
    return _reached(now, last, EVERY) and _reached(now, tried, RETRY)


def _reached(now: datetime, since: datetime | None, wait: timedelta) -> bool:
    # A time in the future means the clock was set back.
    return since is None or since > now or now - since >= wait


def late(now: datetime, taken: datetime | None) -> bool:
    # One dated in the future was made under a wrong clock and proves nothing now.
    return taken is None or taken > now or now - taken > EVERY + GRACE


def backup_name(taken: datetime) -> str:
    return taken.strftime(_NAME)


def taken_at(name: str) -> datetime | None:
    """None for a file this service did not name, which it must never remove."""
    try:
        return datetime.strptime(name, _NAME).replace(tzinfo=UTC)
    except ValueError:
        return None


def expired(names: list[str], now: datetime) -> list[str]:
    """Everything stays a week, then one a day for a month."""
    # Those dated in the future wait until the clock reaches them.
    ours = sorted((n for n in names if (at := taken_at(n)) and at <= now), reverse=True)
    gone = []
    days = set()
    for position, name in enumerate(ours):
        taken = taken_at(name)
        age = now - taken
        if position < KEEP_NEWEST or age <= KEEP_ALL:
            continue
        if age <= KEEP_DAILY and taken.date() not in days:
            days.add(taken.date())
            continue
        gone.append(name)
    return gone
