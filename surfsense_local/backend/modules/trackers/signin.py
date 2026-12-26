import base64
import hashlib
import json
import re
import secrets
from time import time
from urllib.parse import urlencode

from modules.trackers.sync import origin


def public_key(key: str) -> bool:
    if re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{16,256}", key):
        return True
    try:
        _, body, _ = key.split(".")
        return json.loads(base64.urlsafe_b64decode(body + "==="))["role"] == "anon"
    except (ValueError, KeyError, TypeError):
        return False


def start(tracker, account, redirect: str):
    verifier = secrets.token_urlsafe(48)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    query = urlencode(
        {
            "provider": "github",
            "redirect_to": redirect,
            "code_challenge": challenge,
            "code_challenge_method": "s256",
        }
    )
    return (
        {
            "tracker": tracker,
            "account": account,
            "verifier": verifier,
            "expires": time() + 600,
        },
        {
            "status": "pending",
            "url": origin(tracker, account) + "/auth/v1/authorize?" + query,
            "callback": redirect,
        },
    )


def exchange(client, tracker, account, grant, payload):
    data = (
        client.post(
            origin(tracker, account) + "/auth/v1/token",
            params={"grant_type": grant},
            headers={"apikey": account["key"]},
            json=payload,
        )
        .raise_for_status()
        .json()
    )
    if not all(
        isinstance(data[k], str) and data[k] for k in ("access_token", "refresh_token")
    ):
        raise ValueError
    return {
        **account,
        "access": data["access_token"],
        "refresh": data["refresh_token"],
        "expires": time() + int(data["expires_in"]),
    }
