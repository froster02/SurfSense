"""Check the FrostOS feature inventory: every source behaviour has evidence, an
owner, a destination and a test, and a tracker retires only when all are verified.

Run: python scripts/check_parity.py [--retire SOURCE] [FILE]
Exit code is 1 when a row is incomplete or a tracker has none, or when SOURCE still has unverified rows.
"""

import argparse
import csv
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INVENTORY = ROOT / "docs" / "proposals" / "frostos" / "inventory.csv"
FIELDS = (
    "source",
    "revision",
    "feature",
    "kind",
    "behaviour",
    "evidence",
    "owner",
    "destination",
    "test",
    "status",
)
SOURCES = ("study", "leetcode", "health", "expenses")
KINDS = {
    "screen",
    "workflow",
    "shortcut",
    "data",
    "export",
    "job",
    "integration",
    "rule",
    "question",
}
STATUSES = {"gap", "mapped", "verified"}
PLACEHOLDERS = {"", "?", "-", "n/a", "tbd", "todo", "unknown"}
REVISION = re.compile(r"[0-9a-f]{40}")
EVIDENCE = re.compile(r"[^:;]+:\d+(; [^:;]+:\d+)*")
# The names pytest, unittest, Vitest and Node's runner pick up in this repository.
TEST_FILE = re.compile(r"test_[^/]+\.py|[^/]+\.(test|spec)\.(ts|tsx|mjs|js)")
ROADMAP_PR = re.compile(r"\(PR (0[1-9]|1\d|20)\)$")


def is_test(path: str) -> bool:
    inside = not Path(path).is_absolute() and ".." not in Path(path).parts
    return (
        inside
        and bool(TEST_FILE.fullmatch(Path(path).name))
        and (ROOT / path).is_file()
    )


def row_problems(row: dict[str, str]) -> list[str]:
    blank = [f for f in FIELDS if (row.get(f) or "").strip().lower() in PLACEHOLDERS]
    if blank:
        return [f"no usable {field}" for field in blank]
    problems = [
        f"{field} {row[field]!r} is not known"
        for field, known in (("source", SOURCES), ("kind", KINDS), ("status", STATUSES))
        if row[field] not in known
    ]
    if not REVISION.fullmatch(row["revision"]):
        problems.append("revision is not a full commit SHA")
    if not EVIDENCE.fullmatch(row["evidence"]):
        problems.append("evidence is not a path:line in the source")
    if not ROADMAP_PR.search(row["destination"]):
        problems.append(
            "destination does not end with a roadmap item, (PR 01) to (PR 20)"
        )
    if row["status"] != "gap":
        if row["kind"] == "question":
            problems.append("an open question stays a gap until it becomes a behaviour")
        problems += [
            f"test {test} is not a test file in this repository"
            for test in row["test"].split("; ")
            if not is_test(test)
        ]
    return problems


def inventory_problems(rows: list[dict[str, str]]) -> list[str]:
    if not rows:
        return ["no rows"]
    present = {row["source"] for row in rows}
    problems = [f"no rows for {source}" for source in SOURCES if source not in present]
    seen = set()
    revisions: dict[str, str] = {}
    for line, row in enumerate(rows, 2):
        key = (row.get("source"), row.get("feature"))
        found = row_problems(row)
        if key in seen:
            found.append("repeated feature")
        seen.add(key)
        if revisions.setdefault(row["source"], row["revision"]) != row["revision"]:
            found.append("revision differs from the source's other rows")
        problems += [
            f"line {line}: {row['source']}/{row['feature']}: {p}" for p in found
        ]
    return problems


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--retire", choices=SOURCES, help="fail while this tracker has unverified rows"
    )
    parser.add_argument("file", nargs="?", type=Path, default=INVENTORY)
    args = parser.parse_args(argv)
    with args.file.open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream))

    problems = inventory_problems(rows)
    for problem in problems:
        print(problem)
    if problems:
        return 1

    if args.retire:
        own = [row for row in rows if row["source"] == args.retire]
        blocking = [row for row in own if row["status"] != "verified"]
        for row in blocking:
            print(f"{row['feature']}: {row['status']}, {row['destination']}")
        print(f"{args.retire}: {len(blocking)} of {len(own)} rows block retirement")
        return 1 if blocking or not own else 0

    for source in SOURCES:
        counts = Counter(row["status"] for row in rows if row["source"] == source)
        print(
            source,
            *(f"{status} {counts[status]}" for status in ("gap", "mapped", "verified")),
        )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
