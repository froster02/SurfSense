"""Back up and restore real containers with invented records, in throwaway projects.

Run: docker/frostos/frostos.sh build backup && python3 docker/frostos/test_stack.py
Needs Docker. Starts no app container and publishes no port, so it is safe beside a
running installation. A folder stands in for Google Drive.
"""

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "invented-marker-7f3a"
SEED_FILES = f"""
import os, sqlite3
os.makedirs("/data/data/workspaces"); os.makedirs("/data/models"); os.makedirs("/data/exercises")
open("/data/data/workspaces/note.txt", "w").write("{MARKER}")
open("/data/secret", "w").write("invented-app-secret")
open("/data/github-access.json", "w").write('{{"version": 7}}')
open("/data/models/weights.gguf", "w").write("downloaded again")
open("/data/exercises/clip.bin", "w").write("downloaded again")
db = sqlite3.connect("/data/surfsense.db")
db.execute("pragma journal_mode=wal"); db.execute("pragma wal_autocheckpoint=0")
db.execute("create table chats (body text)")
db.execute("insert into chats values ('{MARKER}')"); db.commit()
os._exit(0)  # Leaves the row in the write-ahead log, as a running app does.
"""
READ_FILES = """
import json, os, sqlite3
top = sorted(os.listdir("/data"))  # Before opening the database, which adds files.
print(json.dumps({
  "top": top,
  "secret": open("/data/secret").read(),
  "sessions": json.load(open("/data/github-access.json"))["version"],
  "note": open("/data/data/workspaces/note.txt").read(),
  "chats": sqlite3.connect("/data/surfsense.db").execute("select body from chats").fetchall(),
}))
"""


class Stack:
    def __init__(self, name: str, home: Path):
        self.home = home
        self.env = os.environ | {
            "FROSTOS_HOME": str(home),
            "FROSTOS_PROJECT": f"frostos-test-{os.getpid()}-{name}",
            "FROSTOS_DRIVE": "/rclone/drive",
        }
        self("version")
        if os.getuid() == 0:  # The backup container runs as uid 1000.
            subprocess.run(["chown", "-R", "1000:1000", home], check=True)

    def __call__(self, *args, stdin=None, check=True, **env):
        done = subprocess.run(
            [HERE / "frostos.sh", *args],
            env=self.env | env,
            input=stdin,
            capture_output=True,
            text=True,
            check=False,
        )
        if check and done.returncode:
            raise AssertionError(f"{args}: {done.stdout}{done.stderr}")
        return done

    def start(self):
        self("up", "-d", "--wait", "postgres")

    def backup(self, *args, **kwargs):
        return self("run", "--rm", "-T", "--no-deps", "backup", *args, **kwargs)

    def python(self, code):
        return self(
            "run",
            "--rm",
            "-T",
            "--no-deps",
            "--entrypoint",
            "python3",
            "backup",
            "-c",
            code,
        ).stdout

    def sql(self, query):
        return self(
            "exec",
            "-T",
            "postgres",
            "psql",
            "-U",
            "frostos",
            "-d",
            "trackers",
            "-Atc",
            query,
        ).stdout.strip()

    def encrypted(self):
        return sorted((self.home / "backups").glob("frostos-*.tar.age"))


class Recovery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        cls.root = Path(folder.name)
        cls.root.chmod(0o755)
        cls.source = cls.stack("source")
        cls.key = cls.source.backup("new-key").stdout
        cls.source.start()
        cls.source.sql(
            "create table notes (id int primary key, body text, at timestamptz);"
            f"insert into notes values (1, '{MARKER}', '2026-12-27 00:30+05:30');"
            "create schema study; create table study.history (id text not null);"
            "insert into study.history values ('before the backup')"
        )
        cls.source.python(SEED_FILES)
        cls.source.backup("now")
        [cls.archive] = cls.source.encrypted()

    @classmethod
    def stack(cls, name):
        stack = Stack(name, cls.root / name)
        cls.addClassCleanup(stack, "down", "--volumes", "--remove-orphans")
        return stack

    def assert_untouched(self, stack):
        self.assertEqual(
            stack.sql("select count(*) from pg_tables where schemaname='public'"), "0"
        )
        self.assertEqual(
            stack.python("import os; print(os.listdir('/data'))").strip(), "[]"
        )

    def test_only_the_encrypted_copy_leaves(self):
        uploaded = list((self.source.home / "rclone" / "drive").iterdir())
        self.assertEqual([p.name for p in uploaded], [self.archive.name])
        sent = uploaded[0].read_bytes()
        self.assertEqual(sent, self.archive.read_bytes())
        self.assertTrue(sent.startswith(b"age-encryption.org/v1"))
        self.assertNotIn(MARKER.encode(), sent)

    def test_the_recovery_key_is_not_kept(self):
        secret = next(
            line for line in self.key.splitlines() if line.startswith("AGE-SECRET-KEY-")
        )
        for path in self.source.home.rglob("*"):
            if path.is_file():
                self.assertNotIn(secret.encode(), path.read_bytes(), path)
        self.assertNotEqual(self.source.backup("new-key", check=False).returncode, 0)

    def test_a_second_run_inside_the_interval_adds_nothing(self):
        self.source.backup("now")
        self.assertEqual(self.source.encrypted(), [self.archive])
        self.assertEqual(self.source.backup("status").returncode, 0)

    def test_a_failed_upload_is_reported_and_keeps_the_last_success(self):
        stack = self.stack("outage")
        (stack.home / "keys" / "recipient.txt").write_bytes(
            (self.source.home / "keys" / "recipient.txt").read_bytes()
        )
        stack.start()
        done = stack.backup("now", check=False, FROSTOS_DRIVE="missing:FrostOS")
        self.assertEqual(done.returncode, 1)
        self.assertIn("Google Drive: OVERDUE, none yet", done.stdout)
        self.assertIn("Last upload failed", done.stdout)
        self.assertEqual(len(stack.encrypted()), 1)

    def test_a_restored_copy_has_the_same_records_and_files(self):
        fresh = self.stack("fresh")
        fresh.start()
        name = self.archive.name
        (fresh.home / "backups" / name).write_bytes(self.archive.read_bytes())
        fresh.backup("restore", f"/backups/{name}", stdin=self.key)
        rows = "select id, body, at at time zone 'UTC' from notes"
        self.assertEqual(fresh.sql(rows), self.source.sql(rows))
        # A device that synced after the backup must notice (ADR 0101).
        history = "select id from study.history"
        self.assertEqual(self.source.sql(history), "before the backup")
        self.assertRegex(fresh.sql(history), r"^[0-9a-f-]{36}$")
        schema = "select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='notes'::regclass order by 1"
        self.assertEqual(fresh.sql(schema), self.source.sql(schema))
        files = json.loads(fresh.python(READ_FILES))
        self.assertEqual(files["note"], MARKER)
        self.assertEqual(files["chats"], [[MARKER]])
        self.assertEqual(
            files["top"], ["data", "github-access.json", "secret", "surfsense.db"]
        )
        self.assertEqual(files["secret"], "invented-app-secret")
        self.assertNotEqual(files["sessions"], 7)
        again = fresh.backup("restore", f"/backups/{name}", stdin=self.key, check=False)
        self.assertEqual(again.returncode, 1)
        self.assertIn("not empty", again.stderr)
        self.assertEqual(fresh.sql(rows), self.source.sql(rows))

    def test_a_wrong_key_or_damaged_copy_changes_nothing(self):
        target = self.stack("refused")
        target.start()
        good = self.archive.read_bytes()
        flipped = bytearray(good)
        flipped[len(good) // 2] ^= 1
        copies = {
            "good.age": good,
            "flipped.age": bytes(flipped),
            "cut.age": good[:-100],
        }
        for name, content in copies.items():
            (target.home / "backups" / name).write_bytes(content)
        wrong = self.stack("other-key").backup("new-key").stdout
        for name, key in (
            ("good.age", wrong),
            ("flipped.age", self.key),
            ("cut.age", self.key),
        ):
            with self.subTest(name=name):
                done = target.backup(
                    "restore", f"/backups/{name}", stdin=key, check=False
                )
                self.assertEqual(done.returncode, 1)
                self.assertIn("Nothing was changed", done.stderr)
                self.assert_untouched(target)

    def test_records_survive_new_containers(self):
        kept = self.stack("kept")
        kept.start()
        kept.sql("create table marker (body text); insert into marker values ('kept')")
        kept("down")
        kept.start()
        self.assertEqual(kept.sql("select body from marker"), "kept")

    def test_the_database_is_reachable_only_on_its_own_network(self):
        config = json.loads(self.source("config", "--format", "json").stdout)
        self.assertNotIn("ports", config["services"]["postgres"])
        self.assertEqual(list(config["services"]["postgres"]["networks"]), ["trackers"])
        self.assertTrue(config["networks"]["trackers"]["internal"])
        for port in config["services"]["surfsense"]["ports"]:
            self.assertEqual(port["host_ip"], "127.0.0.1")
        other = subprocess.run(
            ["docker", "run", "--rm", "--entrypoint", "pg_isready", "postgres:16.16"]
            + ["--host=postgres", "--timeout=3"],
            capture_output=True,
            check=False,
        )
        self.assertNotEqual(other.returncode, 0)


if __name__ == "__main__":
    unittest.main()
