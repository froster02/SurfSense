"""The owner's own links to tracker apps, kept out of git."""

import json
from pathlib import Path
from typing import get_args
from urllib.parse import urlsplit

from modules.trackers.sync import Tracker

LIMIT = 12


def _usable(row) -> bool:
    if not isinstance(row, dict):
        return False
    title, url = row.get("title"), row.get("url")
    if not isinstance(title, str) or not title.strip() or not isinstance(url, str):
        return False
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return parts.scheme == "https" and bool(parts.hostname)


def _link(row) -> dict[str, str]:
    link = {"title": row["title"], "url": row["url"]}
    # Names the live card whose app this is; without it the link is its own tracker.
    if row.get("source") in get_args(Tracker):
        link["source"] = row["source"]
    return link


def read_links(file: Path) -> list[dict[str, str]]:
    # A hand-edited file: one bad row or a typo must not break the panel.
    try:
        rows = json.loads(file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    if not isinstance(rows, list):
        return []
    return [_link(row) for row in rows if _usable(row)][:LIMIT]
