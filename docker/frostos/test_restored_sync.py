"""A device that synced after the backup was made is told that the store is another one.

Run: python3 docker/frostos/test_restored_sync.py
Needs the packages in surfsense_local/acceptance/requirements.txt. The app's own
ledger judges, and the restore puts real files in place. Only age and PostgreSQL
are stood in for.
"""

import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [
    str(ROOT / "docker/frostos/backup"),
    str(ROOT / "surfsense_local/backend"),
]
os.environ["SURFSENSE_LOCAL_SECRET"] = "synthetic"  # pragma: allowlist secret

from frostos_backup import restore

from modules.sync.decisions import OtherHistoryError
from modules.sync.ledger import Ledger
from modules.sync.operation import Operation


def write(ledger: Ledger, record: str) -> None:
    operation = Operation(
        id=uuid4(), record=record, kind="edit", base=0, set={"text": record}
    )
    ledger.apply(operation, b"digest", "device", None)


class RestoredSync(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.data = self.root / "data"
        self.data.mkdir()

    def recover(self) -> Path:
        backup, target = self.root / "backup", self.root / "fresh"
        shutil.copytree(self.data, backup)
        target.mkdir()

        def decrypted(_archive, _identity, staging):
            shutil.copytree(backup, staging / "data")

        with (
            patch.object(restore, "_decrypt", decrypted),
            patch.object(restore, "_run", return_value="0"),
            patch.dict(os.environ, PGDATABASE="fixture"),
        ):
            restore.restore(Path("archive"), "key", target)
        return target

    def test_a_store_that_grew_past_the_devices_place_is_noticed(self):
        ledger = Ledger(self.data / "sync/rehearsal.db")
        write(ledger, "kept")
        restored = Ledger(self.recover() / "sync/rehearsal.db")
        write(ledger, "lost")
        phone = ledger.changes(0, None)
        for name in ("new-1", "new-2"):
            write(restored, name)
        with self.assertRaises(OtherHistoryError):
            restored.changes(phone.after, phone.history)
        self.assertEqual(
            [kept.id for kept in restored.changes(0, None).records],
            ["kept", "new-1", "new-2"],
        )

    def test_a_backup_without_a_sync_store_is_restored(self):
        (self.data / "secret").write_text("synthetic")
        self.assertEqual((self.recover() / "secret").read_text(), "synthetic")


if __name__ == "__main__":
    unittest.main()
