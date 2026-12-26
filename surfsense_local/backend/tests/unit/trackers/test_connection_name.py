"""One connection told apart from the next, without saying whose either is."""

import json
from datetime import datetime
from time import time
from uuid import uuid4

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from modules.egress import service
from modules.egress.models import EgressDestination
from modules.trackers import routes
from modules.trackers.sync import IST

pytestmark = pytest.mark.unit

PROJECT = "a" * 20
HEALTH = {"project": PROJECT, "key": "synthetic", "refresh": "synthetic"}
LEETCODE = {"key": "lcg_" + "a" * 64}


@pytest.fixture
def writes():
    """Every workout that reached the source."""
    return []


@pytest.fixture
def client(tmp_path, monkeypatch, writes):
    """The tracker routes over invented sources, with network access allowed."""
    from shared.config import get_storage_settings

    def serve(request):
        path = request.url.path
        if path == "/api/reviews":
            return httpx.Response(200, json={"reviews": []})
        if path.endswith("/token"):
            tokens = {"access_token": "a", "refresh_token": "b", "expires_in": 3600}
            return httpx.Response(200, json=tokens)
        if path.endswith("/health_append_gym"):
            writes.append(json.loads(request.content))
            return httpx.Response(204)
        return httpx.Response(200, json={"points": [], "answers": []})

    monkeypatch.setattr(get_storage_settings(), "data_dir", tmp_path)
    monkeypatch.setenv("SURFSENSE_LOCAL_SECRET", "synthetic-only")
    app = FastAPI()
    app.include_router(routes.router)
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    EgressDestination.__table__.create(engine)
    app.state.session_factory = sessionmaker(engine)
    app.dependency_overrides[routes.network] = lambda: httpx.Client(
        transport=httpx.MockTransport(serve)
    )
    with app.state.session_factory.begin() as session:
        for host in ("leetcodeagain.vercel.app", f"{PROJECT}.supabase.co"):
            service.set_enabled(session, "host:" + host, True)
    return TestClient(app)


def name(client, tracker):
    """Return what the tracker's reply calls its connection."""
    return client.get(f"/trackers/{tracker}").json()["connection"]


def test_every_new_connection_gets_its_own_name(client):
    """Reconnecting changes the name, even with the very same key."""
    first = client.post("/trackers/leetcode", json=LEETCODE).json()["connection"]
    assert first and name(client, "leetcode") == first
    client.delete("/trackers/leetcode")
    second = client.post("/trackers/leetcode", json=LEETCODE).json()["connection"]
    assert second != first
    assert first not in LEETCODE["key"]


def test_a_sign_in_names_the_connection_and_a_token_refresh_keeps_it(client):
    """Rotated tokens are the same account; another sign-in may not be."""
    body = {"project": PROJECT, "key": "sb_publishable_" + "A" * 25}
    names = []
    for _ in range(2):
        client.post("/trackers/health", json=body)
        assert client.get("/trackers/oauth/finish?code=synthetic").status_code == 200
        names.append(name(client, "health"))
    assert names[0] != names[1]
    routes.save("health", {**routes.load("health"), "expires": 0})
    assert name(client, "health") == names[1]
    assert routes.load("health")["expires"] > time()


def test_a_connection_from_before_names_gets_one_and_keeps_it(client):
    """An account saved by an earlier version needs no reconnecting."""
    routes.save("health", {**HEALTH, "access": "synthetic", "expires": time() + 3600})
    first = name(client, "health")
    assert first and name(client, "health") == first


def test_a_workout_reviewed_for_another_connection_is_not_sent(client, writes):
    """The server alone knows at that moment which account is connected."""
    routes.save("health", {**HEALTH, "access": "synthetic", "expires": time() + 3600})
    reviewed = name(client, "health")
    entry = {
        "confirmed": True,
        "connection": reviewed,
        "day": datetime.now(IST).date().isoformat(),
        "id": str(uuid4()),
        "minutes": 45,
        "type": "Mixed",
    }
    client.delete("/trackers/health")
    routes.save("health", {**HEALTH, "access": "another", "expires": time() + 3600})
    current = name(client, "health")
    path = "/trackers/health/gym"
    assert client.post(path, json=entry).json() == {"status": "invalid"}
    assert not writes
    entry["connection"] = current
    assert client.post(path, json=entry).json() == {"status": "saved"}
    assert len(writes) == 1 and "connection" not in json.dumps(writes)


@pytest.mark.parametrize("binding", [{}, {"connection": None}, {"connection": ""}])
def test_unnamed_workout_cannot_follow_an_account_switch(client, writes, binding):
    """An older client must read the current connection before confirming a save."""
    routes.save("health", {**HEALTH, "access": "first", "expires": time() + 3600})
    first = name(client, "health")
    client.delete("/trackers/health")
    routes.save("health", {**HEALTH, "access": "second", "expires": time() + 3600})
    assert name(client, "health") != first
    entry = {
        "confirmed": True,
        "day": datetime.now(IST).date().isoformat(),
        "id": str(uuid4()),
        "minutes": 20,
        "type": "Strength",
        **binding,
    }
    response = client.post("/trackers/health/gym", json=entry)
    assert not writes
    assert response.status_code == 422
