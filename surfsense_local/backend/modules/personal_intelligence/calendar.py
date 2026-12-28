"""Keep Google connection and availability separate from tracker credentials."""

import secrets
from datetime import datetime
from threading import Lock
from time import time

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import Field

from api.dependencies import SessionDep
from modules.personal_intelligence.policy import Policy, Stored
from modules.trackers import accounts
from modules.trackers.calendar import freebusy, google
from modules.trackers.reading import Network
from modules.trackers.sync import IST

router = APIRouter(prefix="/calendar")
_lock = Lock()
ACCOUNT = "calendar"
PENDING = "calendar_pending"
INVALID = (
    ValueError,
    KeyError,
    TypeError,
    AttributeError,
    OverflowError,
    httpx.HTTPError,
)


class Read(Stored):
    connection: str = Field(min_length=1, max_length=128)


def _load(name: str) -> dict | None:
    try:
        return accounts.load(name)
    except FileNotFoundError:
        return None


def _require():
    if not Policy.load().enabled:
        raise HTTPException(403)


def _connected() -> dict | None:
    row = _load(ACCOUNT)
    if row and row["expires"] <= time():
        accounts.path(ACCOUNT).unlink(missing_ok=True)
        return None
    return row


@router.get("")
def status(request: Request, session: SessionDep):
    _require()
    with _lock:
        row = _connected()
        pending = _load(PENDING)
    try:
        client_id, _, _ = google.credentials(request)
    except (*INVALID, OSError):
        return {"status": "setup"}
    if not google.permitted(session):
        return {"status": "network"}
    if pending and pending["until"] > time():
        return {"status": "pending"}
    if row and row["client"] == client_id:
        return {"status": "connected", "connection": row["connection"]}
    return {"status": "disconnected"}


@router.post("/connect")
def connect(request: Request, session: SessionDep):
    _require()
    try:
        client_id, _, redirect = google.credentials(request)
    except (*INVALID, OSError):
        return {"status": "setup"}
    if not google.permitted(session):
        return {"status": "network"}
    google.check(session, google.AUTH)
    flow, url = google.begin(client_id, redirect)
    with _lock:
        _require()
        accounts.path(ACCOUNT).unlink(missing_ok=True)
        accounts.save(PENDING, flow)
    return {"status": "pending", "url": url}


@router.delete("")
def disconnect():
    with _lock:
        for name in (PENDING, ACCOUNT):
            accounts.path(name).unlink(missing_ok=True)
    return {"status": "disconnected"}


@router.get("/oauth/finish")
def finish(request: Request, session: SessionDep, client: Network):
    headers = {"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"}
    failed = PlainTextResponse(
        "Sign-in incomplete. Return to Today.", 400, headers=headers
    )
    state = request.query_params.get("state", "")
    code = request.query_params.get("code", "")
    with _lock:
        flow = _load(PENDING)
        if (
            not flow
            or flow.get("used")
            or not secrets.compare_digest(flow["state"].encode(), state.encode())
        ):
            return failed
        flow["used"] = True
        accounts.save(PENDING, flow)
    try:
        if (
            not code
            or len(code) > 4096
            or flow["until"] <= time()
            or not Policy.load().enabled
        ):
            return failed
        client_id, secret, redirect = google.credentials(request)
        if (client_id, redirect) != (
            flow["client"],
            flow["redirect"],
        ) or not google.permitted(session):
            return failed

        def active():
            return (
                _load(PENDING) == flow
                and flow["until"] > time()
                and Policy.load().enabled
            )

        row = google.exchange(client, session, flow, secret, code, active)
        with _lock:
            if (
                _load(PENDING) != flow
                or flow["until"] <= time()
                or not Policy.load().enabled
                or not google.permitted(session)
            ):
                return failed
            accounts.save(ACCOUNT, row)
    except (*INVALID, OSError):
        return failed
    finally:
        with _lock:
            if _load(PENDING) == flow:
                accounts.path(PENDING).unlink(missing_ok=True)
    return PlainTextResponse("Calendar connected. Return to Today.", headers=headers)


@router.post("/availability")
def availability(body: Read, request: Request, session: SessionDep, client: Network):
    _require()
    with _lock:
        row = _connected()
        if not row or row["connection"] != body.connection:
            return {"status": "disconnected"}
    day = datetime.now(IST).date()
    try:
        if row["client"] != google.credentials(request)[0]:
            return {"status": "disconnected"}
        if not google.permitted(session):
            return {"status": "network"}
        google.check(session, freebusy.URL)
        intervals = freebusy.busy(client, row["access"], day)
    except httpx.HTTPStatusError as error:
        if error.response.status_code == 401:
            with _lock:
                if _connected() == row:
                    accounts.path(ACCOUNT).unlink(missing_ok=True)
            return {"status": "disconnected"}
        return {"status": "unavailable"}
    except (*INVALID, OSError):
        return {"status": "unavailable"}
    with _lock:
        _require()
        if _connected() != row:
            return {"status": "disconnected"}
        if not google.permitted(session) or day != datetime.now(IST).date():
            return {"status": "unavailable"}
        return {
            "status": "live",
            "day": day,
            "busy": intervals,
            "connection": body.connection,
        }
