"""One pass of the loop: back up if due, upload what Google Drive lacks, report."""

import json
import os
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from typing import Protocol

from frostos_backup.schedule import RETRY, backup_name, due, expired, late, taken_at

STATE = "state.json"


class Drive(Protocol):
    remote: str

    def upload(self, path: Path) -> None:
        """Return only once the remote copy is verified."""

    def names(self) -> list[str]: ...

    def delete(self, name: str) -> None: ...


def run_once(
    now: datetime, folder: Path, archive: Callable[[Path], None], drive: Drive | None
) -> None:
    state = _load(folder, drive)
    if due(now, _newest(folder, now), _time(state, "backup_tried")):
        _attempt(folder, state, "backup", now, lambda: _back_up(now, folder, archive))
    newest = _newest(folder, now)
    if drive is None:
        if newest:
            _prune_local(folder, now)
        return
    if newest is None or newest == _time(state, "uploaded"):
        return
    # A backup made since the last try is new work, not a retry.
    tried = _time(state, "upload_tried")
    if tried and tried >= newest and tried <= now and now - tried < RETRY:
        return

    def upload():
        drive.upload(folder / backup_name(newest))
        state["uploaded"] = newest.isoformat()

    if _attempt(folder, state, "upload", now, upload):
        _attempt(folder, state, "cleanup", now, lambda: _prune(folder, drive, now))


def status(now: datetime, folder: Path, drive: Drive | None) -> tuple[bool, str]:
    """Whether both copies are recent enough, and the lines that say so."""
    state = _load(folder, drive)
    local, remote = _newest(folder, now), _time(state, "uploaded")
    lines = [
        _line("Backup on this Mac", now, local),
        _line("Google Drive", now, remote) if drive else "Google Drive: not set up",
    ]
    lines += [
        f"Last {step} failed: {state[f'{step}_error']}"
        for step in ("backup", "upload", "cleanup")
        if state.get(f"{step}_error")
    ]
    lines.append(
        "Edits still waiting on a phone or another device are not in any backup."
    )
    good = drive is not None and not late(now, local) and not late(now, remote)
    return good, "\n".join(lines)


def _line(place: str, now: datetime, taken: datetime | None) -> str:
    if taken is None:
        return f"{place}: OVERDUE, none yet"
    word = "OVERDUE" if late(now, taken) else "ok"
    return f"{place}: {word}, last good copy {taken:%Y-%m-%d %H:%M} UTC"


def _attempt(folder: Path, state: dict, step: str, now: datetime, work) -> bool:
    state[f"{step}_tried"] = now.isoformat()
    try:
        work()
        state.pop(f"{step}_error", None)
        return True
    except Exception as error:  # noqa: BLE001
        # The loop must outlive any failure; the status carries it until a success.
        state[f"{step}_error"] = str(error) or type(error).__name__
        return False
    finally:
        _save(folder, state)


def _back_up(now: datetime, folder: Path, archive: Callable[[Path], None]) -> None:
    target = folder / backup_name(now)
    partial = target.with_name(target.name + ".partial")
    try:
        archive(partial)
        with partial.open("rb") as stream:
            os.fsync(stream.fileno())
        partial.replace(target)
    finally:
        partial.unlink(missing_ok=True)


def _prune(folder: Path, drive: Drive, now: datetime) -> None:
    for name in expired(drive.names(), now):
        drive.delete(name)
    _prune_local(folder, now)


def _prune_local(folder: Path, now: datetime) -> None:
    for name in expired([path.name for path in folder.iterdir()], now):
        (folder / name).unlink()


def _newest(folder: Path, now: datetime) -> datetime | None:
    """The newest that `now` allows: a clock set back leaves files from its future."""
    times = (taken_at(path.name) for path in folder.iterdir())
    return max((taken for taken in times if taken and taken <= now), default=None)


def _time(state: dict, key: str) -> datetime | None:
    return datetime.fromisoformat(state[key]) if state.get(key) else None


def _load(folder: Path, drive: Drive | None) -> dict:
    try:
        state = json.loads((folder / STATE).read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        # Losing it costs one repeated upload.
        state = {}
    if drive and state.get("destination") != drive.remote:
        # What happened at another destination says nothing about this one.
        for key in [key for key in state if key.startswith(("upload", "cleanup"))]:
            del state[key]
        state["destination"] = drive.remote
    return state


def _save(folder: Path, state: dict) -> None:
    partial = folder / f"{STATE}.partial"
    partial.write_text(json.dumps(state, indent=1))
    partial.replace(folder / STATE)
