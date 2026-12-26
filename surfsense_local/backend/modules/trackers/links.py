"""Trackers without an API: the owner's own links, kept out of git."""

import json
from pathlib import Path
from urllib.parse import urlsplit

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


def read_links(file: Path) -> list[dict[str, str]]:
    # A hand-edited file: one bad row or a typo must not break the panel.
    try:
        rows = json.loads(file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    if not isinstance(rows, list):
        return []
    links = [{"title": r["title"], "url": r["url"]} for r in rows if _usable(r)]
    return links[:LIMIT]
