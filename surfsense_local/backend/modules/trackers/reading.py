"""The one way to read a tracker: consent, credentials and account checked every time."""

from collections.abc import Callable, Iterator
from datetime import datetime
from time import time
from typing import Annotated

import httpx
from fastapi import Depends
from sqlalchemy.orm import Session

from modules.egress import service
from modules.trackers.accounts import account_now, connected, locks, save
from modules.trackers.ownership import proven
from modules.trackers.signin import exchange
from modules.trackers.sync import IST, Tracker, origin, read


def network() -> Iterator[httpx.Client]:
    with httpx.Client(timeout=12, follow_redirects=False, trust_env=False) as client:
        yield client


Network = Annotated[httpx.Client, Depends(network)]


def allow(session, tracker, account):
    service.require(session, service.host_destination(origin(tracker, account)))
    session.commit()


def refreshed(tracker, account, client):
    if tracker != "leetcode" and account["expires"] < time() + 60:
        account = exchange(
            client,
            tracker,
            account,
            "refresh_token",
            {"refresh_token": account["refresh"]},
        )
        save(tracker, account)
    return account


ReadGuard = Callable[[], str | None]


def fetch(
    tracker,
    account,
    session,
    client,
    *,
    include_details=False,
    guard: ReadGuard | None = None,
):
    allow(session, tracker, account)
    try:
        prior = account
        account = refreshed(tracker, account, client)
        # Refresh can block long enough for the owner to withdraw permission.
        if guard and account is not prior:
            if denied := guard():
                return {"status": denied}
            allow(session, tracker, account)
        # Before the read: one that crosses midnight is still about this day.
        asked = datetime.now(IST)
        values = read(
            client, tracker, account, asked.date(), include_details=include_details
        )
        return {
            "status": "live",
            "values": values,
            "updated": asked.isoformat(),
            "connection": account["connection"],
        }
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (400, 401, 403):
            return {"status": "expired"}
    except (
        httpx.HTTPError,
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
        ArithmeticError,
        OverflowError,
    ):
        pass
    return {"status": "unavailable"}


def read_tracker(
    tracker: Tracker,
    session: Session,
    client: httpx.Client,
    *,
    include_details: bool = False,
    connection: str | None = None,
    guard: ReadGuard | None = None,
) -> dict:
    """Read the connected account, or only the one named by `connection`."""
    with locks[tracker]:
        account = connected(tracker)
        if account is None:
            return {"status": "disconnected"}
        if connection not in (None, account["connection"]):
            return {"status": "replaced"}
        if not proven(tracker, account):
            return {"status": "expired"}
        # The request may have waited behind another read or a workout write.
        if guard and (denied := guard()):
            return {"status": denied}
        return fetch(
            tracker,
            account,
            session,
            client,
            include_details=include_details,
            guard=guard,
        )


def reachable(tracker: Tracker, account: dict, session: Session) -> bool:
    """Whether the owner allows its host, without counting as a call to it."""
    destination = service.host_destination(origin(tracker, account))
    try:
        service.require(session, destination, calling=False)
    except service.EgressDeniedError:
        return False
    return True


def still_connected(tracker: Tracker, session: Session) -> str | None:
    """The connection in place after a read, refused if its host was switched off."""
    account = account_now(tracker)
    if account is None:
        return None
    session.expire_all()  # The grant is still in this session as the read saw it.
    destination = service.host_destination(origin(tracker, account))
    service.require(session, destination, calling=False)
    return account["connection"]
