"""The Google Drive folder, through rclone. Only encrypted archives are sent."""

import subprocess
from pathlib import Path


class RcloneDrive:
    def __init__(self, remote: str):
        self.remote = remote

    def upload(self, path: Path) -> None:
        self._rclone("copyto", str(path), f"{self.remote}/{path.name}")
        # Compares the size and checksum Drive reports with the local file.
        self._rclone(
            "check",
            str(path.parent),
            self.remote,
            "--one-way",
            f"--include=/{path.name}",
        )

    def names(self) -> list[str]:
        return self._rclone("lsf", "--files-only", self.remote).splitlines()

    def delete(self, name: str) -> None:
        self._rclone("deletefile", f"{self.remote}/{name}")

    def _rclone(self, *command: str) -> str:
        # The next pass retries, so rclone need not hold this one for long.
        done = subprocess.run(
            ["rclone", *command, "--retries=1", "--contimeout=30s", "--timeout=2m"],
            capture_output=True,
            text=True,
            check=False,
        )
        if done.returncode:
            last = (done.stderr.strip().splitlines() or ["no message"])[-1]
            raise RuntimeError(f"rclone {command[0]}: {last}")
        return done.stdout
