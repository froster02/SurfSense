"""One pass of the backup loop, with the archive and Google Drive replaced."""

import json
import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path

from frostos_backup.run import run_once, status
from frostos_backup.schedule import backup_name

NOON = datetime(2026, 12, 27, 12, tzinfo=UTC)
SIX = timedelta(hours=6)


class Drive:
    def __init__(self, remote="drive:FrostOS"):
        self.remote = remote
        self.files = {}
        self.fails = False

    def upload(self, path):
        if self.fails:
            raise RuntimeError("synthetic outage")
        self.files[path.name] = path.read_bytes()

    def names(self):
        return list(self.files)

    def delete(self, name):
        del self.files[name]


class Run(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.drive = Drive()
        self.broken = False

    def archive(self, target):
        if self.broken:
            target.write_bytes(b"half")
            raise RuntimeError("synthetic disk error")
        target.write_bytes(b"encrypted")

    def tick(self, now, drive="default"):
        run_once(
            now, self.folder, self.archive, self.drive if drive == "default" else drive
        )

    def backups(self):
        return sorted(p.name for p in self.folder.glob("frostos-*"))

    def test_makes_and_uploads_one_backup_per_interval(self):
        self.tick(NOON)
        self.tick(NOON + timedelta(minutes=1))
        self.assertEqual(len(self.backups()), 1)
        self.assertEqual(self.drive.names(), self.backups())
        self.assertTrue(status(NOON, self.folder, self.drive)[0])

    def test_waking_after_missed_intervals_makes_one(self):
        self.tick(NOON)
        self.tick(NOON + 5 * SIX)
        self.tick(NOON + 5 * SIX + timedelta(minutes=1))
        self.assertEqual(len(self.backups()), 2)

    def test_a_failed_upload_is_reported_late_and_retried(self):
        self.tick(NOON)
        self.drive.fails = True
        later = NOON + SIX
        self.tick(later)
        self.assertEqual(len(self.drive.files), 1)
        good, text = status(later + timedelta(hours=2), self.folder, self.drive)
        self.assertFalse(good)
        self.assertIn("synthetic outage", text)
        self.assertIn("2026-12-27 12:00 UTC", text)
        self.drive.fails = False
        self.tick(later + timedelta(minutes=15))
        self.assertEqual(sorted(self.drive.names()), self.backups())
        good, text = status(later + timedelta(minutes=15), self.folder, self.drive)
        self.assertTrue(good)
        self.assertNotIn("outage", text)

    def test_a_failed_backup_leaves_the_last_good_one_and_no_partial(self):
        self.tick(NOON)
        before = self.backups()
        self.broken = True
        self.tick(NOON + SIX)
        self.assertEqual(self.backups(), before)
        self.assertFalse(status(NOON + 2 * SIX, self.folder, self.drive)[0])

    def test_without_drive_the_status_says_so_and_is_not_good(self):
        self.tick(NOON, drive=None)
        good, text = status(NOON, self.folder, None)
        self.assertFalse(good)
        self.assertIn("not set up", text)

    def test_a_new_destination_is_not_covered_by_the_old_ones_upload(self):
        self.tick(NOON)
        moved = Drive("drive:Elsewhere")
        # Before the next pass, and with that destination failing on the first.
        self.assertFalse(status(NOON, self.folder, moved)[0])
        moved.fails = True
        soon = NOON + timedelta(minutes=1)
        self.tick(soon, drive=moved)
        good, text = status(soon, self.folder, moved)
        self.assertFalse(good)
        self.assertIn("Google Drive: OVERDUE, none yet", text)
        moved.fails = False
        self.tick(soon + timedelta(minutes=15), drive=moved)
        self.assertEqual(moved.names(), self.backups())
        self.assertTrue(status(soon + timedelta(minutes=15), self.folder, moved)[0])
        # Back again: the first is asked afresh too, since much can have happened there.
        self.assertFalse(status(soon, self.folder, self.drive)[0])

    def test_a_new_destination_does_not_wait_out_the_old_ones_failure(self):
        self.drive.fails = True
        self.tick(NOON)
        moved = Drive("drive:Elsewhere")
        self.assertNotIn("outage", status(NOON, self.folder, moved)[1])
        self.tick(NOON + timedelta(minutes=1), drive=moved)
        self.assertEqual(moved.names(), self.backups())

    def test_an_upload_recorded_without_its_destination_is_made_again(self):
        self.tick(NOON)
        file = self.folder / "state.json"
        state = json.loads(file.read_text())
        file.write_text(json.dumps({"uploaded": state["uploaded"]}))
        self.assertFalse(status(NOON, self.folder, self.drive)[0])

    def test_after_the_clock_is_set_back_the_newest_real_backup_counts(self):
        ahead = NOON + timedelta(days=2)
        self.tick(ahead)
        self.assertFalse(status(NOON, self.folder, self.drive)[0])
        self.tick(NOON)
        self.tick(NOON + timedelta(minutes=1))
        self.assertEqual(self.backups(), [backup_name(NOON), backup_name(ahead)])
        self.assertEqual(sorted(self.drive.names()), self.backups())
        good, text = status(NOON + timedelta(minutes=1), self.folder, self.drive)
        self.assertTrue(good, text)
        self.assertNotIn("2026-12-29", text)
        self.tick(NOON + SIX)
        self.assertIn(backup_name(NOON + SIX), self.drive.names())

    def test_nothing_is_removed_while_uploads_fail(self):
        for n in range(3):
            self.tick(NOON + n * SIX)
        self.drive.fails = True
        for n in range(3, 200):
            self.tick(NOON + n * SIX)
        self.assertEqual(len(self.drive.files), 3)
        self.assertEqual(len(self.backups()), 200)


if __name__ == "__main__":
    unittest.main()
