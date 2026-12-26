"""The connected accounts: one encrypted file each, for this single-owner install."""

import json
import os
import secrets
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock
from typing import get_args

from modules.trackers.sync import Tracker
from shared.config import get_storage_settings
from shared.secrets import UnreadableSecretError, decrypt, encrypt

# Held for every read, sign-in, write and disconnect of that account.
locks = {name: Lock() for name in get_args(Tracker)}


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


def connected(tracker: Tracker) -> dict | None:
    """The account, always named. Call it with that account's lock held."""
    if not path(tracker).exists():
        return None
    account = load(tracker)
    if "connection" not in account:  # Saved before connections had names.
        account = named(account)
        save(tracker, account)
    return account


def connection_of(tracker: Tracker) -> str | None:
    """Which connection a tracker has now, without waiting for a read under way."""
    try:
        name = load(tracker).get("connection")
        if name is None:
            with locks[tracker]:
                name = (connected(tracker) or {}).get("connection")
    except (FileNotFoundError, UnreadableSecretError):
        return None
    return name
