"""Only the owner's own accounts can be connected, once the setup names the owner."""

from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from api.config import get_settings
from modules.egress import service
from modules.egress.models import EgressDestination
from modules.trackers import accounts
from modules.trackers.routes import network, router
from modules.trackers.sync import IST

pytestmark = pytest.mark.unit

OWNER = 1001
PROJECT = "a" * 20
BODY = {"project": PROJECT, "key": "sb_publishable_" + "A" * 25}
SECRETS = ("synthetic-access", "synthetic-refresh")


def identity(number: object, provider: str = "github") -> dict:
    """An account's identity as Supabase returns it; `id` is the provider's own."""
    return {
        "id": number,
        "provider": provider,
        "identity_data": {"email": "owner@example.com", "user_name": "owner"},
    }


class Source:
    """One tracker's Supabase project, with whoever signed in there."""

    def __init__(self) -> None:
        self.identities: object = [identity(str(OWNER))]
        self.metadata = {"provider_id": str(OWNER), "sub": str(OWNER)}
        self.user_status = 200
        self.calls: list[str] = []

    def answer(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request.url.path)
        if request.url.path == "/auth/v1/token":
            return httpx.Response(
                200,
                json={
                    "access_token": SECRETS[0],
                    "refresh_token": SECRETS[1],
                    "expires_in": 3600,
                },
            )
        assert request.headers["authorization"] == "Bearer " + SECRETS[0]
        if request.url.path == "/auth/v1/user":
            return httpx.Response(
                self.user_status,
                json={
                    "id": "synthetic-user",
                    "email": "owner@example.com",
                    # Anyone can write this about themselves.
                    "user_metadata": self.metadata,
                    "identities": self.identities,
                },
            )
        assert request.url.path == "/rest/v1/user_progress"
        return httpx.Response(200, json=[{"data": {"12": 1}}])


@pytest.fixture
def source():
    """The owner, unless a test signs in someone else."""
    return Source()


@pytest.fixture
def client(tmp_path, monkeypatch, source):
    """The real routes, with the owner named and the source reachable."""
    from shared.config import get_storage_settings

    monkeypatch.setattr(get_storage_settings(), "data_dir", tmp_path)
    monkeypatch.setenv("SURFSENSE_LOCAL_SECRET", "synthetic-only")
    monkeypatch.setattr(get_settings(), "owner_github_id", OWNER)
    app = FastAPI()
    app.include_router(router)
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    EgressDestination.__table__.create(engine)
    app.state.session_factory = sessionmaker(engine)
    app.add_exception_handler(
        service.EgressDeniedError, lambda req, e: JSONResponse({}, status_code=403)
    )
    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(source.answer)
    )
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, f"host:{PROJECT}.supabase.co", True)
    return TestClient(app)


def sign_in(client):
    """Start a connection and return from the source's sign-in."""
    started = client.post("/trackers/study", json=BODY).json()
    assert parse_qs(urlsplit(started["url"]).query)["provider"] == ["github"]
    return client.get("/trackers/oauth/finish?code=synthetic")


def test_the_owners_account_connects_once_the_source_vouches_for_it(client, source):
    """The source's own record of the GitHub sign-in is the proof, and is kept."""
    finished = sign_in(client)
    assert finished.status_code == 200
    reading = client.get("/trackers/study")
    assert reading.json()["values"] == {"completed": 1}
    assert accounts.load("study")["owner"] == {
        "github": OWNER,
        "user": "synthetic-user",
    }
    # Proven once; a reading does not ask again.
    assert source.calls.count("/auth/v1/user") == 1
    for secret in SECRETS:
        assert secret not in finished.text + reading.text


@pytest.mark.parametrize(
    "identities",
    [
        [identity("2002")],
        [identity(str(OWNER), provider="google")],
        [identity(None)],
        [],
        None,
    ],
)
def test_another_account_is_refused_despite_a_matching_email(
    client, source, identities
):
    """A shared email, name or self-written profile proves nothing."""
    source.identities = identities
    refused = sign_in(client)
    assert refused.status_code == 403
    assert "no-store" in refused.headers["cache-control"]
    assert client.get("/trackers/study").json() == {"status": "disconnected"}
    assert "/rest/v1/user_progress" not in source.calls
    # The refused sign-in cannot be finished again.
    assert client.get("/trackers/oauth/finish?code=synthetic").status_code == 400


def test_a_refused_account_leaves_the_connected_one_in_place(client, source):
    """Signing in with the wrong account must not cost the owner theirs."""
    sign_in(client)
    before = client.get("/trackers/study").json()["connection"]
    source.identities = [identity("2002")]
    assert sign_in(client).status_code == 403
    assert client.get("/trackers/study").json()["connection"] == before


def test_a_source_that_cannot_say_who_it_is_connects_nothing(client, source):
    """No answer is not a yes."""
    source.user_status = 500
    assert sign_in(client).status_code == 400
    assert client.get("/trackers/study").json() == {"status": "disconnected"}


def test_an_account_saved_without_proof_must_sign_in_again(client, source):
    """One connected before the owner was named, or for another owner, stays unread."""
    from datetime import datetime
    from uuid import uuid4

    saved = {
        "project": PROJECT,
        "key": "synthetic",
        "access": SECRETS[0],
        "refresh": SECRETS[1],
        "expires": 9e9,
        "connection": "synthetic-connection",
    }
    for extra in ({}, {"owner": {"github": 2002, "user": "other"}}):
        for tracker in ("study", "health"):
            accounts.save(tracker, {**saved, **extra})
            assert client.get(f"/trackers/{tracker}").json() == {"status": "expired"}
        workout = {
            "confirmed": True,
            "connection": "synthetic-connection",
            "day": datetime.now(IST).date().isoformat(),
            "id": str(uuid4()),
            "minutes": 30,
            "type": "Strength",
        }
        written = client.post("/trackers/health/gym", json=workout)
        assert written.json() == {"status": "invalid"}
    assert source.calls == []
