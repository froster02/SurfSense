"""A real PostgreSQL for the length of the run, in a folder that goes with it."""

import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import pytest


@pytest.fixture(scope="session")
def server():
    """Its socket folder. Skipped where it is not installed, unless CI asks for it."""
    found = sorted(Path("/usr/lib/postgresql").glob("*/bin/initdb"))
    initdb = str(found[-1]) if found else shutil.which("initdb")
    try:
        import psycopg  # noqa: F401
    except ImportError:
        initdb = None
    if not initdb:
        if os.environ.get("FROSTOS_NEEDS_POSTGRES"):
            pytest.fail("PostgreSQL or psycopg is missing")
        pytest.skip("needs PostgreSQL and the trackers extra")
    # Short, since a socket's path may not be longer than 107 bytes.
    folder = Path(tempfile.mkdtemp(prefix="study-", dir="/tmp"))
    # PostgreSQL refuses to run as root.
    as_user = []
    if os.geteuid() == 0:
        shutil.chown(folder, "postgres")
        as_user = ["runuser", "-u", "postgres", "--"]
    ctl = [*as_user, str(Path(initdb).with_name("pg_ctl")), "-D", f"{folder}/data"]

    def run(*command):
        subprocess.run(command, check=True, stdout=subprocess.DEVNULL, cwd="/tmp")

    try:
        run(*as_user, initdb, "-D", f"{folder}/data", "-U", "frostos", "--auth=trust")
        options = f"-k {folder} -c listen_addresses="
        run(*ctl, "-w", "-l", f"{folder}/log", "-o", options, "start")
        yield str(folder)
        run(*ctl, "-m", "immediate", "stop")
    finally:
        shutil.rmtree(folder)


@pytest.fixture
def database(server, monkeypatch):
    """An empty tracker database, named the way the app's container is told."""
    import psycopg

    monkeypatch.setenv("PGHOST", server)
    monkeypatch.setenv("PGUSER", "frostos")
    monkeypatch.setenv("PGDATABASE", "postgres")
    with psycopg.connect(autocommit=True) as connection:
        connection.execute("DROP DATABASE IF EXISTS trackers WITH (FORCE)")
        connection.execute("CREATE DATABASE trackers")
    monkeypatch.setenv("PGDATABASE", "trackers")
