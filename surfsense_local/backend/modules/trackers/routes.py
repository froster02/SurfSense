import json
import os
import re
import secrets
from collections.abc import Iterator
from datetime import date, datetime
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock
from time import time
from typing import Annotated, Literal, get_args
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from api.config import get_settings
from api.dependencies import SessionDep
from modules.egress import service
from modules.plugins.remote.sign_in.oauth.browser_origin import browser_origin
from modules.trackers.links import read_links
from modules.trackers.signin import exchange, public_key, start
from modules.trackers.sync import IST, Tracker, origin, read, rest_headers
from shared.config import get_storage_settings
from shared.secrets import decrypt, encrypt


def private(request: Request, response: Response):
    launch_key = os.getenv("SURFSENSE_LOCAL_TRACKER_KEY")
    if (
        launch_key
        and not request.url.path.endswith("/oauth/finish")
        and not secrets.compare_digest(
            launch_key.encode(), request.headers.get("x-tracker-key", "").encode()
        )
    ):
        raise HTTPException(403)
    origin_header = request.headers.get("origin")
    if get_settings().in_container():
        if request.headers.get(
            "sec-fetch-site"
        ) == "cross-site" and not request.url.path.endswith("/oauth/finish"):
            raise HTTPException(403)
    elif origin_header and origin_header not in (
        "null",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        browser_origin(request).url,
    ):
        raise HTTPException(403)
    if (
        request.method == "POST"
        and request.headers.get("content-type", "").split(";")[0] != "application/json"
    ):
        raise HTTPException(415)
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(
    prefix="/trackers", tags=["trackers"], dependencies=[Depends(private)]
)
pending_lock = Lock()
locks = {name: Lock() for name in get_args(Tracker)}


def network() -> Iterator[httpx.Client]:
    with httpx.Client(timeout=12, follow_redirects=False, trust_env=False) as client:
        yield client


Network = Annotated[httpx.Client, Depends(network)]


def path(name: str) -> Path:
    return get_storage_settings().data_dir / "trackers" / (name + ".enc")


def save(name: str, account: dict):
    dest = path(name)
    dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=dest.parent, delete=False) as tmp:
        tmp.write(encrypt(json.dumps(account)))
    os.replace(tmp.name, dest)


def load(name: str):
    return json.loads(decrypt(path(name).read_bytes()))


def named(account):
    """Tell this connection from the next, without saying whose it is."""
    return {"connection": secrets.token_hex(8), **account}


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


def fetch(tracker, account, session, client, *, include_details=False):
    allow(session, tracker, account)
    try:
        account = refreshed(tracker, account, client)
        values = read(
            client,
            tracker,
            account,
            datetime.now(IST).date(),
            include_details=include_details,
        )
        return {
            "status": "live",
            "values": values,
            "updated": datetime.now(IST).isoformat(),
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


@router.get("/links")
def links():
    return {
        "links": read_links(get_storage_settings().data_dir / "trackers" / "links.json")
    }


@router.get("/{tracker}")
def sync(
    tracker: Tracker,
    session: SessionDep,
    client: Network,
    include_details: bool = False,
):
    with locks[tracker]:
        if not path(tracker).exists():
            return {"status": "disconnected"}
        account = load(tracker)
        if "connection" not in account:  # Saved before connections had names.
            account = named(account)
            save(tracker, account)
        return fetch(tracker, account, session, client, include_details=include_details)


@router.delete("/{tracker}")
def disconnect(tracker: Tracker):
    with pending_lock, locks[tracker]:
        if path("pending").exists() and load("pending")["tracker"] == tracker:
            path("pending").unlink()
        path(tracker).unlink(missing_ok=True)
        return {"status": "disconnected"}


@router.post("/{tracker}")
def connect(
    tracker: Tracker, body: dict, session: SessionDep, client: Network, request: Request
):
    key = body.get("key")
    if not isinstance(key, str) or len(key) > 4096:
        return {"status": "invalid"}
    if tracker != "leetcode":
        project = body.get("project")
        if (
            not isinstance(project, str)
            or not re.fullmatch("[a-z0-9]{20}", project)
            or not public_key(key)
        ):
            return {"status": "invalid"}
        account = {"project": project, "key": key}
        allow(session, tracker, account)
        with pending_lock:
            prefix = "/api" if get_settings().in_container() else ""
            redirect = browser_origin(request).url + prefix + "/trackers/oauth/finish"
            pending, result = start(tracker, account, redirect)
            save("pending", pending)
            return result
    if not re.fullmatch("lcg_[0-9a-f]{64}", key):
        return {"status": "invalid"}
    with locks[tracker]:
        account = named({"key": key})
        result = fetch(tracker, account, session, client)
        if result["status"] == "live":
            save(tracker, account)
        return result


# One pending PKCE sign-in for this single-owner installation.
@router.get("/oauth/finish")
def finish(session: SessionDep, client: Network, code: str = ""):
    headers = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}
    failure = PlainTextResponse(
        "Sign-in incomplete. Return to Trackers and reconnect.", 400, headers=headers
    )
    with pending_lock:
        if not code or len(code) > 2048 or not path("pending").exists():
            return failure
        flow = load("pending")
        if flow["expires"] <= time():
            path("pending").unlink()
            return failure
        tracker = flow["tracker"]
        account = flow["account"]
        allow(session, tracker, account)
        with locks[tracker]:
            try:
                logged_in = exchange(
                    client,
                    tracker,
                    account,
                    "pkce",
                    {"auth_code": code, "code_verifier": flow["verifier"]},
                )
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                return failure
            save(tracker, named(logged_in))
            path("pending").unlink()
    return PlainTextResponse(
        "Signed in. Close this tab and refresh Trackers.", headers=headers
    )


class GymEntry(BaseModel):
    confirmed: Literal[True]
    # The connection it was reviewed for, as a read reported it.
    connection: str | None = None
    day: date
    id: UUID
    minutes: int = Field(strict=True, ge=1, le=1440)
    type: Literal["Strength", "Cardio", "Mobility", "Mixed"]


@router.post("/health/gym")
def log_gym(entry: GymEntry, session: SessionDep, client: Network):
    with locks["health"]:
        if not path("health").exists() or entry.day != datetime.now(IST).date():
            return {"status": "invalid"}
        account = load("health")
        if entry.connection not in (None, account.get("connection")):
            return {"status": "invalid"}
        allow(session, "health", account)
        try:
            account = refreshed("health", account, client)
            response = client.post(
                origin("health", account) + "/rest/v1/rpc/health_append_gym",
                headers=rest_headers(account),
                json={
                    "p_day": entry.day.isoformat(),
                    "p_type": entry.type,
                    "p_minutes": entry.minutes,
                    "p_id": str(entry.id),
                },
            )
            if response.status_code == 404:
                return {"status": "migration"}
            response.raise_for_status()
            return {"status": "saved"}
        except (httpx.HTTPError, KeyError, ValueError, TypeError):
            return {"status": "unavailable"}
