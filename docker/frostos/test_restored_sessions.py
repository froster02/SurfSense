"""No session from before a recovery opens the restored copy.

Run: python3 docker/frostos/test_restored_sessions.py
Needs Node 24. The app's own access service judges real cookies, and the restore
puts real files in place. Only age and PostgreSQL are stood in for.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "docker/frostos/backup"))
from frostos_backup import restore

SECRET = "synthetic-" + "a" * 54  # pragma: allowlist secret
STATE = "github-access.json"
SERVICE = """
import { startAccess } from "./access/server.ts"
import { issue, sessionKey } from "./access/session.ts"
import { sessionVersion } from "./access/github-session-version.ts"
import { readFileSync } from "node:fs"
const [dataDir, action, given] = process.argv.slice(1)
const secret = readFileSync(dataDir + "/secret", "utf8")
const origin = "https://mac.example.ts.net"
const server = await startAccess({ dataDir, secret, allowedHosts: "", signInOff: false, gateway: () => null,
  github: { clientId: "c", clientSecret: "s", userId: 1001, origin } })
const ask = (path, cookie, method = "GET") => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method,
  headers: { "X-Forwarded-Host": "mac.example.ts.net", "X-Forwarded-Uri": "/api/documents", Origin: origin,
    Cookie: `surfsense_session=${cookie}` } })
let answer
// What the callback does once GitHub has named the owner.
if (action === "sign-in") answer = issue(sessionKey(secret, 1001), sessionVersion(dataDir), Date.now())
if (action === "opens") answer = (await ask("/verify", given)).status === 200
if (action === "sign-out-everywhere") answer = (await ask("/access/sign-out-everywhere", given, "POST")).status
console.log(JSON.stringify(answer))
process.exit(0)
"""


def service(data: Path, action: str, given: str = ""):
    """One run of the access service: each call is also a restart."""
    done = subprocess.run(
        ["node", "--input-type=module", "-e", SERVICE, str(data), action, given],
        cwd=ROOT / "surfsense_local/headless",
        capture_output=True,
        text=True,
        check=False,
    )
    if done.returncode:
        raise AssertionError(done.stderr)
    return json.loads(done.stdout)


class RestoredSessions(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.data = self.root / "data"
        self.data.mkdir()
        (self.data / "secret").write_text(SECRET)
        (self.data / "providers.db").write_text("encrypted with the secret")

    def back_up(self) -> Path:
        copy = self.root / "backup"
        shutil.copytree(self.data, copy)
        return copy

    def recover(self, backup: Path, name="fresh", rename=Path.rename) -> Path:
        target = self.root / name
        target.mkdir()

        def decrypted(_archive, _identity, staging):
            shutil.copytree(backup, staging / "data")

        with (
            patch.object(restore, "_decrypt", decrypted),
            patch.object(restore, "_run", return_value="0"),
            patch.dict(os.environ, PGDATABASE="fixture"),
            patch.object(Path, "rename", rename),
        ):
            restore.restore(Path("archive"), "key", target)
        return target

    def assert_closed(self, data: Path, *sessions: str):
        for session in sessions:
            self.assertFalse(service(data, "opens", session))

    def test_a_session_revoked_after_the_backup_stays_revoked(self):
        lost_phone = service(self.data, "sign-in")
        self.assertTrue(service(self.data, "opens", lost_phone))
        backup = self.back_up()
        self.assertEqual(service(self.data, "sign-out-everywhere", lost_phone), 204)
        later = service(self.data, "sign-in")
        self.assert_closed(self.recover(backup), lost_phone, later)

    def test_a_session_revoked_before_the_backup_stays_revoked(self):
        first = service(self.data, "sign-in")
        self.assertEqual(service(self.data, "sign-out-everywhere", first), 204)
        second = service(self.data, "sign-in")
        self.assert_closed(self.recover(self.back_up()), first, second)

    def test_a_backup_without_the_state_opens_to_no_earlier_session(self):
        session = service(self.data, "sign-in")
        backup = self.back_up()
        (backup / STATE).unlink(missing_ok=True)
        self.assert_closed(self.recover(backup), session)

    def test_two_recoveries_of_one_backup_share_no_session(self):
        backup = self.back_up()
        one, two = self.recover(backup, "one"), self.recover(backup, "two")
        self.assert_closed(two, service(one, "sign-in"))

    def test_a_fresh_sign_in_opens_the_copy_and_survives_restarts(self):
        restored = self.recover(self.back_up())
        session = service(restored, "sign-in")
        for _restart in range(2):
            self.assertTrue(service(restored, "opens", session))

    def test_the_secret_and_provider_data_are_kept(self):
        restored = self.recover(self.back_up())
        self.assertEqual((restored / "secret").read_text(), SECRET)
        self.assertEqual(
            (restored / "providers.db").read_text(), "encrypted with the secret"
        )
        self.assertEqual((restored / STATE).stat().st_mode & 0o777, 0o600)

    def test_a_recovery_cut_short_opens_to_no_earlier_session(self):
        session = service(self.data, "sign-in")
        backup = self.back_up()
        rename = Path.rename

        def cut(path, target):
            done = rename(path, target)
            if path.name == "secret":
                raise OSError("power lost")
            return done

        with self.assertRaises(OSError):
            self.recover(backup, "cut", rename=cut)
        self.assert_closed(self.root / "cut", session)


if __name__ == "__main__":
    unittest.main()
