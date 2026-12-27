"""Only the owner's GitHub account opens FrostOS, whatever a setting says.

Run: python3 docker/frostos/test_owner_only.py
Reads what Docker Compose would do. Starts nothing.
"""

import tempfile
import unittest
from pathlib import Path

from test_isolation import HERE, SURFSENSE, config

OWNER = "41764421"


class OwnerOnly(unittest.TestCase):
    def app(self, settings="", **env):
        with tempfile.TemporaryDirectory() as home:
            Path(home, ".env").write_text(settings)
            stack = config([str(HERE / "frostos.sh")], FROSTOS_HOME=home, **env)
        return stack["services"]["surfsense"]["environment"]

    def assert_owner_only(self, app):
        self.assertEqual(app["SURFSENSE_AUTH"], "github")
        self.assertEqual(app["SURFSENSE_GITHUB_USER_ID"], OWNER)
        self.assertEqual(app["SURFSENSE_PASSWORD"], "")

    def test_no_setting_opens_it_another_way(self):
        other = {
            "SURFSENSE_AUTH": "none",
            "SURFSENSE_GITHUB_USER_ID": "1001",
            "SURFSENSE_PASSWORD": "invented password",  # pragma: allowlist secret
        }
        self.assert_owner_only(self.app())
        self.assert_owner_only(self.app(**other))
        self.assert_owner_only(
            self.app("".join(f"{name}={value}\n" for name, value in other.items()))
        )

    def test_the_owners_app_and_address_reach_it(self):
        app = self.app(
            "SURFSENSE_GITHUB_CLIENT_ID=invented\n"
            "SURFSENSE_ORIGIN=https://mac.example.ts.net\n"
        )
        self.assertEqual(app["SURFSENSE_GITHUB_CLIENT_ID"], "invented")
        self.assertEqual(app["SURFSENSE_ORIGIN"], "https://mac.example.ts.net")

    def test_other_installs_still_ask_for_a_password(self):
        command = [
            "docker",
            "compose",
            f"--env-file={SURFSENSE / '.env.example'}",
            f"--file={SURFSENSE / 'docker-compose.yml'}",
        ]
        app = config(command)["services"]["surfsense"]["environment"]
        self.assertEqual(app["SURFSENSE_AUTH"], "")
        self.assertEqual(app["SURFSENSE_GITHUB_USER_ID"], "")


if __name__ == "__main__":
    unittest.main()
