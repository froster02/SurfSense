"""One source's facts, for as long as every permission behind them holds."""

from datetime import date, datetime, time, timedelta

import httpx
from sqlalchemy.orm import Session

from modules.personal_intelligence.facts import Fact, Provenance, SourceFacts
from modules.personal_intelligence.policy import Policy, Purpose, refusal
from modules.personal_intelligence.sources.expenses import expense_facts
from modules.personal_intelligence.sources.gym import gym_facts
from modules.personal_intelligence.sources.health import health_facts
from modules.personal_intelligence.sources.leetcode import leetcode_facts
from modules.personal_intelligence.sources.study import study_facts
from modules.trackers.reading import read_tracker, still_connected
from modules.trackers.sync import IST, Tracker


def _facts(source: Tracker, values: dict, today: date) -> list[Fact]:
    match source:
        case "study":
            return study_facts(values, today)
        case "leetcode":
            return leetcode_facts(values, today)
        case "health":
            return health_facts(values, today) + gym_facts(values, today)
        case "expenses":
            return expense_facts(values, today)


def current_facts(
    source: Tracker, session: Session, client: httpx.Client
) -> SourceFacts:
    """Reads the source now, once. Nothing is kept, so there is nothing to purge."""
    policy = Policy.load()
    grant = policy.sources.get(source)
    connection = grant and grant.connection
    if refused := refusal(policy, source, connection, Purpose.LOCAL_FACTS):
        return SourceFacts(status=refused)
    reply = read_tracker(
        source, session, client, include_details=True, connection=connection
    )
    if reply["status"] == "replaced":
        return SourceFacts(status="not_allowed")
    if reply["status"] != "live":
        return SourceFacts(status=reply["status"])
    # The source may have taken seconds, and the owner may have changed their mind.
    connection = still_connected(source, session)
    policy = Policy.load()
    if connection is None:
        return SourceFacts(status="disconnected")
    if refused := refusal(policy, source, connection, Purpose.LOCAL_FACTS):
        return SourceFacts(status=refused)
    fetched = datetime.fromisoformat(reply["updated"])
    # Allowed again is not the same as allowed all along: the permission now may
    # be a later one, or for another account than the one that answered.
    if policy.sources[source] != grant or datetime.now(IST).date() != fetched.date():
        return SourceFacts(status="stale")
    values = reply["values"]
    imported = values.get("lastImportAt")
    try:
        facts = tuple(_facts(source, values, fetched.date()))
    except (ValueError, KeyError, TypeError, IndexError):
        return SourceFacts(status="unavailable")
    return SourceFacts(
        status="live",
        facts=facts,
        provenance=Provenance(
            source=source,
            connection=grant.connection,
            policy_revision=grant.revision,
            fetched_at=fetched,
            imported_at=imported and datetime.fromisoformat(imported),
            expires_at=datetime.combine(
                fetched.date() + timedelta(days=1), time(), tzinfo=IST
            ),
        ),
    )
