"""FrostOS shares nothing with a SurfSense already installed on the same machine.

Run: python3 docker/frostos/test_isolation.py
Reads what Docker Compose would do. Starts nothing.
"""

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SURFSENSE = HERE.parent / "surfsense"


def config(command: list[str], **env: str) -> dict:
    # Settings of this shell must not decide the result.
    clean = {
        name: value
        for name, value in os.environ.items()
        if not name.startswith(("SURFSENSE_", "FROSTOS_", "COMPOSE_"))
    }
    done = subprocess.run(
        [*command, "config", "--format", "json"],
        env=clean | env,
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(done.stdout)


def volumes(stack: dict) -> set[str]:
    return {volume["name"] for volume in stack["volumes"].values()}


def ports(stack: dict) -> set[str]:
    return {
        port["published"]
        for service in stack["services"].values()
        for port in service.get("ports", [])
    }


class Isolation(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = str(Path(folder.name) / "home")
        self.existing = config(
            [
                "docker",
                "compose",
                f"--env-file={SURFSENSE / '.env.example'}",
                f"--file={SURFSENSE / 'docker-compose.yml'}",
            ]
        )

    def frostos(self, **env):
        return config([str(HERE / "frostos.sh")], FROSTOS_HOME=self.home, **env)

    def assert_apart(self, stack):
        self.assertNotEqual(stack["name"], self.existing["name"])
        self.assertFalse(volumes(stack) & volumes(self.existing))
        self.assertFalse(ports(stack) & ports(self.existing))
        networks = [
            {n["name"] for n in s["networks"].values()} for s in (stack, self.existing)
        ]
        self.assertFalse(networks[0] & networks[1])
        # Building one must not change what the other starts next.
        self.assertNotEqual(
            stack["services"]["surfsense"]["image"],
            self.existing["services"]["surfsense"]["image"],
        )

    def test_nothing_is_shared_by_default(self):
        stack = self.frostos()
        self.assertEqual(stack["name"], "frostos")
        self.assert_apart(stack)

    def test_a_project_name_left_in_the_shell_does_not_join_them(self):
        self.assert_apart(self.frostos(COMPOSE_PROJECT_NAME=self.existing["name"]))

    def test_the_backup_reads_this_stacks_app_and_no_other(self):
        stack = self.frostos()
        for service in ("surfsense", "backup"):
            [data] = [
                mount
                for mount in stack["services"][service]["volumes"]
                if mount["target"] == "/data"
            ]
            self.assertEqual(
                stack["volumes"][data["source"]]["name"], "frostos_surfsense_data"
            )


if __name__ == "__main__":
    unittest.main()
