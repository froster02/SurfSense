"""A trusted device of the owner, as far as the sync routes can tell."""

import base64
import json
import os
from uuid import uuid4

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from shared.secrets import derived_key

OWNER = 1001
PHONE = "phone-0123456789abcdef"


def change(kind="edit", record="r1", base=0, was=None, to=None, id=None) -> dict:
    """An operation as the device words it."""
    return {
        "id": id or str(uuid4()),
        "record": record,
        "kind": kind,
        "base": base,
        "was": was or {},
        "set": to or {},
    }


def sealed(operation, device=PHONE, owner=OWNER, store="rehearsal-edits", **over):
    """An operation as the device seals it, or as a stranger would."""
    key = derived_key(device, f"surfsense-device-key-github-{owner}")
    iv = os.urandom(12)
    place = json.dumps([owner, store, operation["id"]], separators=(",", ":"))
    data = AESGCM(key).encrypt(iv, json.dumps(operation).encode(), place.encode())
    return {
        "owner": owner,
        "device": device,
        "id": operation["id"],
        "iv": base64.b64encode(iv).decode(),
        "data": base64.b64encode(data).decode(),
    } | over
