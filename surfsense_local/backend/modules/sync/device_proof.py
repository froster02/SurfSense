"""Opens what a trusted device sealed, which proves the device and its owner.

The key is the one the access service gives the device (ADR 0100). Only a
signed-in session of the owner ever got it, and scripts there cannot export it.
"""

import base64
import json

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from shared.secrets import derived_key


class NotThisDeviceError(Exception):
    """Sealed with another key, for another owner, place or operation."""


def opened(owner: int, device: str, store: str, item: str, iv: str, data: str) -> bytes:
    key = derived_key(device, f"surfsense-device-key-github-{owner}")
    # `place` in the browser's device-store.ts, letter for letter.
    place = json.dumps([owner, store, item], separators=(",", ":"))
    try:
        return AESGCM(key).decrypt(
            base64.b64decode(iv, validate=True),
            base64.b64decode(data, validate=True),
            place.encode(),
        )
    except (InvalidTag, ValueError) as error:
        raise NotThisDeviceError from error
