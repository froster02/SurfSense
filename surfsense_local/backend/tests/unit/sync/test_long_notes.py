"""What a long note may cost: it must arrive, and be read back in time."""

import json
import sqlite3

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.config import get_settings
from modules.sync.decisions import Decisions
from modules.sync.ledger import Ledger
from modules.sync.routes import ledger, router
from tests.unit.sync.device import OWNER, change, sealed

pytestmark = pytest.mark.unit

# The most the browser keeps, MOST_BYTES in change-record.ts: 384 KiB with the seal.
MOST = 384 * 1024 - 16


@pytest.fixture
def client(monkeypatch, tmp_path):
    """The rehearsal's routes for one owner, on a new file."""
    monkeypatch.setenv("SURFSENSE_LOCAL_OWNER_GITHUB_ID", str(OWNER))
    get_settings.cache_clear()
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[ledger] = lambda: Ledger(tmp_path / "rehearsal.db")
    with TestClient(app) as client:
        yield client
    get_settings.cache_clear()


def written(client, record, size):
    """A note whose operation is `size` bytes long."""
    make = change(record=record, to={"text": ""})
    make["set"]["text"] = "x" * (size - len(json.dumps(make)))
    return client.post("/sync/rehearsal/operations", json=sealed(make))


def test_the_longest_edit_the_browser_keeps_is_taken(client):
    """And one byte more is not, so the two limits are the same."""
    assert written(client, "r1", MOST).json()["outcome"] == "applied"
    assert written(client, "r2", MOST + 1).status_code == 422


def test_long_notes_come_in_parts_a_phone_can_load(client):
    """Each part ends in time, and together they hold every note once."""
    for at in range(8):
        written(client, f"r{at}", MOST)
    seen, after, parts = [], 0, 0
    while True:
        answer = client.get("/sync/rehearsal/records", params={"after": after})
        assert len(answer.content) < 2 * 1024 * 1024
        part = answer.json()
        seen += [record["id"] for record in part["records"]]
        after, parts = part["after"], parts + 1
        if not part["more"]:
            break
    assert seen == [f"r{at}" for at in range(8)]
    assert parts > 1


class Counted:
    """A connection that adds up the record bytes the database hands over."""

    def __init__(self, path):
        self._connection = sqlite3.connect(path)
        self.read = 0

    def execute(self, statement, values=()):
        cursor = self._connection.execute(statement, values)
        cursor.row_factory = self._row
        return cursor

    def _row(self, _cursor, row):
        self.read += sum(len(value) for value in row if isinstance(value, bytes))
        return row


def test_a_part_reads_no_more_notes_than_it_sends(client, tmp_path):
    """A backlog of long notes never sits in memory whole."""
    for at in range(8):
        written(client, f"r{at}", MOST)
    connection = Counted(tmp_path / "rehearsal.db")
    part = Decisions(connection).changes(0, None)
    assert part.more
    assert 0 < connection.read <= 1024 * 1024
