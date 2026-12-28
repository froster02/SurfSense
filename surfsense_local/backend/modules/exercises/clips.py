"""The 3D files of an exercise: fetched when it is first opened, then kept.

All of them are 300 MB, so the app ships none.
"""

import json
import os
import re
import struct
from collections.abc import Iterable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx

from modules.exercises.catalogue import catalogue
from shared.config import get_storage_settings

HOST = "raw.githubusercontent.com"
# The commit names the content: the same address can never give another file.
_BASE = f"https://{HOST}/cihataykas/talktofit-3d-exercises/{{commit}}/data/"
_FILE = re.compile(r"(clips|rigs|equipment|skins)/[A-Za-z0-9-]{1,80}\.(bin|json|jpg)")
# The largest at this commit is 1.3 MB.
_MOST_BYTES = 8 * 1024 * 1024


class ClipUnavailableError(Exception):
    """The files could not be fetched, or are not what the format says."""


def _folder() -> Path:
    return get_storage_settings().data_dir / "exercises" / catalogue().commit


def kept_file(name: str) -> Path | None:
    path = _folder() / name
    return path if _FILE.fullmatch(name) and path.is_file() else None


def missing_files(exercise_id: str, sex: str) -> list[str]:
    """What still has to be fetched. The clip itself says which others it needs."""
    clip = f"clips/{exercise_id}-{sex}.bin"
    kept = kept_file(clip)
    if kept is None:
        return [clip]
    needed = [f"skins/{sex}.jpg", *_named_in(kept.read_bytes())]
    return [name for name in dict.fromkeys(needed) if kept_file(name) is None]


def _named_in(clip: bytes) -> list[str]:
    try:
        if clip[:4] != b"TTF1":
            raise ValueError
        (start,) = struct.unpack("<I", clip[4:8])
        header = json.loads(clip[8:start])
        parts = [
            header.get("prop"),
            header.get("stationary"),
            *(piece[0] for piece in header.get("pieces", [])),
            *header.get("rigid", []),
        ]
        stems = [f"rigs/{header['rig']}"]
        stems += [f"equipment/{part}" for part in parts if part]
    except (ValueError, KeyError, IndexError, TypeError, struct.error) as error:
        raise ClipUnavailableError from error
    names = [f"{stem}.{kind}" for stem in stems for kind in ("json", "bin")]
    if not all(_FILE.fullmatch(name) for name in names):
        raise ClipUnavailableError
    return names


def fetch(client: httpx.Client, names: Iterable[str]) -> None:
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda name: _fetch_one(client, name), names))


def _fetch_one(client: httpx.Client, name: str) -> None:
    data = bytearray()
    try:
        with client.stream(
            "GET", _BASE.format(commit=catalogue().commit) + name
        ) as answer:
            # A redirect would lead to a host nobody was asked about.
            if answer.status_code != 200:
                raise ClipUnavailableError
            for chunk in answer.iter_bytes():
                data += chunk
                if len(data) > _MOST_BYTES:
                    raise ClipUnavailableError
    except httpx.HTTPError as error:
        raise ClipUnavailableError from error
    if name.startswith("clips/"):
        _named_in(bytes(data))
    path = _folder() / name
    path.parent.mkdir(parents=True, exist_ok=True)
    # Whole or not at all, also with two windows fetching the same one.
    with NamedTemporaryFile(dir=path.parent, delete=False) as file:
        file.write(data)
    os.replace(file.name, path)
