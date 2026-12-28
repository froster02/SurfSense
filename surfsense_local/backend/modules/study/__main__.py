"""Moves a Study export into FrostOS: preview, import, undo. Prints no content."""

import argparse
import sys

from api.config import get_settings
from modules.study.export_file import ExportError, read_export
from modules.study.importing import Report, take_back, take_in
from modules.study.store import OtherOwnerError, study_store


class _PreviewOver(Exception):  # noqa: N818
    """Leaves the transaction, so nothing of a preview is kept."""


def _say(text: str) -> None:
    sys.stdout.write(f"{text}\n")


def _refuse(text: str) -> int:
    sys.stderr.write(f"{text}\n")
    return 1


def _show(report: Report) -> None:
    for (what, kind), count in sorted(report.counts.items()):
        _say(f"{what:10} {kind:10} {count}")
    if not report.counts:
        _say("nothing to do")
    for record in report.left:
        _say(f"left as it is: {record}")


def main(words: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m modules.study", description=__doc__
    )
    parser.add_argument("action", choices=["preview", "import", "undo"])
    action = parser.parse_args(words).action
    owner = get_settings().owner_github_id
    if owner is None:
        return _refuse("This install has no GitHub owner.")
    try:
        export = None if action == "undo" else read_export(sys.stdin.buffer.read())
        with study_store(owner) as store:
            _show(take_in(store, owner, export) if export else take_back(store))
            if action == "preview":
                raise _PreviewOver
    except _PreviewOver:
        _say("Preview only. Nothing was written.")
    except ExportError as error:
        return _refuse(f"Not a Study export. {error}")
    except OtherOwnerError:
        return _refuse("It belongs to another account. Nothing was written.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
