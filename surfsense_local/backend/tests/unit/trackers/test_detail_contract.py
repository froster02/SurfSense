"""The detail replies the interface is built on, pinned as one file both sides read.

`detail_contract.json` is the real routes' output for invented sources. The frontend's
tests render that same file, so a change to either side shows up here or there. After an
intended change, rewrite it with UPDATE_TRACKER_CONTRACT=1 and review the diff.
"""

import json
import os
from datetime import datetime
from pathlib import Path
from time import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from modules.egress import service
from modules.egress.models import EgressDestination
from modules.trackers import reading, routes
from modules.trackers.sync import IST, origin
from tests.unit.trackers.synthetic_sources import ACCOUNTS, client

pytestmark = pytest.mark.unit

CONTRACT = Path(__file__).with_name("detail_contract.json")
NOW = datetime(2026, 12, 26, 14, 30, tzinfo=IST)


class FrozenClock(datetime):
    """The reader's clock, stopped so days and totals never move."""

    @classmethod
    def now(cls, tz=None):
        """Return the fixed instant."""
        return NOW.astimezone(tz)


@pytest.fixture
def api(tmp_path, monkeypatch):
    """The tracker routes with four connected, invented accounts."""
    from shared.config import get_storage_settings

    monkeypatch.setattr(get_storage_settings(), "data_dir", tmp_path)
    monkeypatch.setenv("SURFSENSE_LOCAL_SECRET", "synthetic-only")
    monkeypatch.setattr(reading, "datetime", FrozenClock)
    app = FastAPI()
    app.include_router(routes.router)
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    EgressDestination.__table__.create(engine)
    app.state.session_factory = sessionmaker(engine)
    app.dependency_overrides[routes.network] = lambda: client(NOW.date())
    with app.state.session_factory.begin() as session:
        for name, account in ACCOUNTS.items():
            routes.save(name, {**account, "expires": time() + 3600})
            host = service.host_destination(origin(name, account))
            service.set_enabled(session, host, True)
    return TestClient(app)


def test_detail_replies_match_the_contract_the_interface_reads(api):
    """All four routes answer exactly what the frontend's fixture holds."""
    replies = {
        name: api.get(f"/trackers/{name}?include_details=true").json()
        for name in ACCOUNTS
    }
    if os.environ.get("UPDATE_TRACKER_CONTRACT"):
        CONTRACT.write_text(
            json.dumps(replies, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
    assert replies == json.loads(CONTRACT.read_text(encoding="utf-8"))


def test_summaries_are_the_same_numbers_without_the_details(api):
    """A default request returns a subset, so a page can read either reply."""
    details = json.loads(CONTRACT.read_text(encoding="utf-8"))
    added = {
        "study": {"total", "topics"},
        "leetcode": {"queue"},
        "health": {"days", "lastImportAt"},
        "expenses": {"categories", "daily", "weekly", "monthly"},
    }
    for name, extra in added.items():
        summary = api.get(f"/trackers/{name}").json()["values"]
        full = details[name]["values"]
        assert summary == {k: v for k, v in full.items() if k not in extra}
