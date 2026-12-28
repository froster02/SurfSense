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

    def guard(account=connection):
        current = Policy.load()
        if denied := refusal(current, source, account, Purpose.LOCAL_FACTS):
            return denied
        return None if current.sources[source] == grant else "stale"

    reply = read_tracker(
        source,
        session,
        client,
        include_details=True,
        connection=connection,
        guard=guard,
    )
    if reply["status"] == "replaced":
        return SourceFacts(status="not_allowed")
    if reply["status"] != "live":
        return SourceFacts(status=reply["status"])
    fetched = datetime.fromisoformat(reply["updated"])

    def invalidated():
        current = still_connected(source, session)
        if current is None:
            return "disconnected"
        if denied := guard(current):
            return denied
        return "stale" if datetime.now(IST).date() != fetched.date() else None

    if denied := invalidated():
        return SourceFacts(status=denied)
    values = reply["values"]
    imported = values.get("lastImportAt")
    try:
        facts = tuple(_facts(source, values, fetched.date()))
    except (ValueError, KeyError, TypeError, IndexError):
        return SourceFacts(status="unavailable")
    result = SourceFacts(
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
    # Derivation can outlive the grant, connection, host consent or India day.
    if denied := invalidated():
        return SourceFacts(status=denied)
    return result
