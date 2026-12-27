"""Google OAuth for foreground availability only. Never request offline access."""

import base64
import hashlib
import json
import secrets
from collections.abc import Callable
from time import time
from urllib.parse import urlencode

import httpx
from fastapi import Request
from sqlalchemy.orm import Session

from api.config import get_settings
from modules.egress import service
from modules.plugins.remote.sign_in.oauth.browser_origin import browser_origin
from modules.trackers.calendar.freebusy import URL
from shared.config import get_storage_settings

AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
IDENTITY = "https://openidconnect.googleapis.com/v1/userinfo"
SCOPES = "openid https://www.googleapis.com/auth/calendar.freebusy"
HOSTS = (AUTH, TOKEN, IDENTITY, URL)
CALLBACK = "/trackers/intelligence/calendar/oauth/finish"


def check(session: Session, url: str, *, calling: bool = True) -> None:
    session.expire_all()
    service.require(session, service.host_destination(url), calling=calling)
    session.commit()


def permitted(session: Session) -> bool:
    try:
        for url in HOSTS:
            check(session, url, calling=False)
    except service.EgressDeniedError:
        return False
    return True


def credentials(request: Request) -> tuple[str, str, str]:
    data = json.loads(
        (get_storage_settings().data_dir / "google-calendar-client.json").read_text()
    )
    web = get_settings().in_container()
    app = data["web" if web else "installed"]
    origin = browser_origin(request)
    redirect = origin.url + ("/api" if web else "") + CALLBACK
    if web and (
        redirect not in app["redirect_uris"]
        or (not origin.is_loopback and origin.scheme != "https")
    ):
        raise ValueError
    if (
        not app["client_id"].endswith(".apps.googleusercontent.com")
        or not isinstance(app["client_secret"], str)
        or not app["client_secret"]
    ):
        raise ValueError
    return app["client_id"], app["client_secret"], redirect


def begin(client_id: str, redirect: str) -> tuple[dict, str]:
    verifier = secrets.token_urlsafe(48)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    state = secrets.token_urlsafe(32)
    query = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect,
            "response_type": "code",
            "scope": SCOPES,
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "access_type": "online",
            "prompt": "select_account",
        }
    )
    return {
        "state": state,
        "verifier": verifier,
        "redirect": redirect,
        "client": client_id,
        "until": time() + 600,
    }, AUTH + "?" + query


def exchange(
    client: httpx.Client,
    session: Session,
    flow: dict,
    secret: str,
    code: str,
    active: Callable[[], bool],
) -> dict:
    check(session, TOKEN)
    data = (
        client.post(
            TOKEN,
            data={
                "client_id": flow["client"],
                "client_secret": secret,
                "redirect_uri": flow["redirect"],
                "code_verifier": flow["verifier"],
                "code": code,
                "grant_type": "authorization_code",
            },
            follow_redirects=False,
        )
        .raise_for_status()
        .json()
    )
    token = data["access_token"]
    ttl = data["expires_in"]
    if (
        not isinstance(token, str)
        or not token
        or data["token_type"].lower() != "bearer"
        or type(ttl) is not int
        or ttl <= 60
        or set(data["scope"].split()) != set(SCOPES.split())
    ):
        raise ValueError
    if not active():
        raise ValueError
    check(session, IDENTITY)
    profile = (
        client.get(
            IDENTITY,
            headers={"Authorization": "Bearer " + token},
            follow_redirects=False,
        )
        .raise_for_status()
        .json()
    )
    if not isinstance(profile["sub"], str) or not profile["sub"]:
        raise ValueError
    return {
        "access": token,
        "subject": profile["sub"],
        "expires": time() + min(ttl, 3600) - 60,
        "connection": secrets.token_hex(16),
        "client": flow["client"],
    }
