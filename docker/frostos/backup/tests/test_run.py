"""One pass of the backup loop, with the archive and Google Drive replaced."""

import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path

from frostos_backup.run import run_once, status

NOON = datetime(2026, 12, 27, 12, tzinfo=UTC)
SIX = timedelta(hours=6)


class Drive:
    def __init__(self):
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
