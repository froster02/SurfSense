"""The inventory rejects rows nobody can act on, and holds a tracker back until all are verified."""

import contextlib
import csv
import io
import tempfile
import unittest
from pathlib import Path

from check_parity import FIELDS, SOURCES, main

ROW = {
    "source": "study",
    "revision": "a" * 40,
    "feature": "notes",
    "kind": "workflow",
    "behaviour": "Invented note with autosave",
    "evidence": "page.html:12",
    "owner": "Study Sprint",
    "destination": "Study notes (PR 09)",
    "test": "Reload keeps the note",
    "status": "gap",
}
EXISTING_TEST = "scripts/test_check_parity.py"


class CheckParity(unittest.TestCase):
    def run_check(self, *rows, args=(), without=None):
        # Every tracker needs a row, so those the test does not name get one.
        named = {(ROW | row)["source"] for row in rows}
        fill = [
            {"source": source}
            for source in SOURCES
            if rows and source not in named and source != without
        ]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "inventory.csv"
            with path.open("w", encoding="utf-8", newline="") as stream:
                writer = csv.DictWriter(stream, FIELDS)
                writer.writeheader()
                writer.writerows(ROW | row for row in [*rows, *fill])
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                code = main([*args, str(path)])
        return code, out.getvalue()

    def assert_rejected(self, reason, *rows):
        code, out = self.run_check(*rows)
        self.assertEqual(code, 1, out)
        self.assertIn(reason, out)

    def test_accepts_a_complete_row(self):
        self.assertEqual(self.run_check({})[0], 0)

    def test_rejects_an_empty_inventory(self):
        self.assert_rejected("no rows")

    def test_rejects_an_inventory_that_lost_a_tracker(self):
        for source in SOURCES:
            with self.subTest(source=source):
                other = "health" if source == "study" else "study"
                code, out = self.run_check({"source": other}, without=source)
                self.assertEqual(code, 1, out)
                self.assertIn(f"no rows for {source}", out)

    def test_rejects_a_blank_or_placeholder_cell(self):
        for value in ("", " ", "TBD", "unknown", "?"):
            for field in FIELDS:
                with self.subTest(field=field, value=value):
                    self.assert_rejected(field, {field: value})

    def test_rejects_a_repeated_feature(self):
        self.assert_rejected("repeated", {}, {})

    def test_rejects_two_revisions_of_one_source(self):
        self.assert_rejected("revision", {}, {"feature": "timer", "revision": "b" * 40})

    def test_rejects_a_branch_name_as_revision(self):
        self.assert_rejected("revision", {"revision": "main"})

    def test_rejects_a_kind_status_or_source_it_does_not_know(self):
        for field in ("kind", "status", "source"):
            with self.subTest(field=field):
                self.assert_rejected(field, {field: "invented"})

    def test_rejects_evidence_without_a_line(self):
        self.assert_rejected("evidence", {"evidence": "page.html"})

    def test_rejects_a_destination_outside_the_roadmap(self):
        for destination in (
            "Study notes",
            "Study notes (PR 21)",
            "Study notes (PR 00)",
        ):
            with self.subTest(destination=destination):
                self.assert_rejected("destination", {"destination": destination})

    def test_a_mapped_row_needs_a_test_that_exists(self):
        self.assertEqual(
            self.run_check({"status": "mapped", "test": EXISTING_TEST})[0], 0
        )
        self.assert_rejected(
            "test", {"status": "mapped", "test": "scripts/test_gone.py"}
        )
        self.assert_rejected(
            "test",
            {"status": "verified", "test": f"{EXISTING_TEST}; scripts/test_gone.py"},
        )

    def test_a_file_that_is_not_a_test_proves_nothing(self):
        for status in ("mapped", "verified"):
            for path in (
                "README.md",
                "scripts/check_parity.py",
                "docs/proposals/frostos/inventory.csv",
                f"{EXISTING_TEST}; README.md",
                # Outside the repository, or a folder of tests.
                f"../{Path(__file__).resolve().parents[1].name}/{EXISTING_TEST}",
                str(Path(__file__).resolve()),
                "scripts",
            ):
                with self.subTest(status=status, path=path):
                    self.assert_rejected("test", {"status": status, "test": path})

    def test_a_question_cannot_be_mapped_before_it_is_answered(self):
        self.assert_rejected(
            "question", {"kind": "question", "status": "mapped", "test": EXISTING_TEST}
        )

    def test_retirement_waits_for_every_row_of_that_tracker(self):
        done = {"status": "verified", "test": EXISTING_TEST}
        other = {"source": "health", "feature": "steps"}
        half = {"feature": "timer", "status": "mapped", "test": EXISTING_TEST}
        self.assertEqual(self.run_check(done, other, args=["--retire", "study"])[0], 0)
        code, out = self.run_check(done, half, args=["--retire", "study"])
        self.assertEqual(code, 1)
        self.assertIn("timer", out)

    def test_a_tracker_without_rows_cannot_retire(self):
        code, _ = self.run_check({}, args=["--retire", "expenses"], without="expenses")
        self.assertEqual(code, 1)


if __name__ == "__main__":
    unittest.main()
