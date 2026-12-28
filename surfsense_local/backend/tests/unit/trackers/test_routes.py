import httpx
import pytest
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from modules.egress import service
from modules.egress.models import EgressDestination
from modules.trackers.routes import network, router

pytestmark = pytest.mark.unit


@pytest.fixture
def app(tmp_path, monkeypatch):
    """Exercise the actual router against an isolated egress table."""
    from shared.config import get_storage_settings

    monkeypatch.setattr(get_storage_settings(), "data_dir", tmp_path)
    monkeypatch.setenv("SURFSENSE_LOCAL_SECRET", "synthetic-only")
    api = FastAPI()
    api.include_router(router)
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    EgressDestination.__table__.create(engine)
    api.state.session_factory = sessionmaker(engine)
    api.add_exception_handler(
        service.EgressDeniedError, lambda req, e: JSONResponse({}, status_code=403)
    )
    return api


def test_key_is_encrypted_and_egress_is_required(app, tmp_path):
    """Never call an unapproved host or return credentials in a summary."""
    calls = []

    def serve(request):
        calls.append(request.url.path)
        return httpx.Response(200, json={"reviews": []})

    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(serve)
    )
    client = TestClient(app)
    path = "/trackers/leetcode"
    key = "lcg_" + "a" * 64
    assert client.get(path).json()["status"] == "disconnected"
    assert client.post(path, json={"key": key}).status_code == 403
    assert not calls
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, "host:leetcodeagain.vercel.app", True)
    result = client.post(path, json={"key": key})
    assert result.json()["status"] == "live"
    assert client.get(path).json()["values"]["due"] == 0
    assert calls == ["/api/reviews"] * 2
    assert key not in result.text
    assert all(
        key.encode() not in f.read_bytes() for f in tmp_path.rglob("*") if f.is_file()
    )
    assert client.delete(path).status_code == 200
    assert client.get(path).json()["status"] == "disconnected"


def test_sign_in_refresh_and_revoke(app):
    """Consume the OAuth code once and refresh before reading owner data."""
    from urllib.parse import parse_qs, urlsplit

    calls = []

    def serve(req):
        calls.append(req.url.path)
        if req.url.path.endswith("/token"):
            return httpx.Response(
                200,
                json={
                    "access_token": "synthetic",
                    "refresh_token": "rotate",
                    "expires_in": 1 if len(calls) == 1 else 3600,
                },
            )
        assert req.url.params.get("page") == "eq.dossier"
        return httpx.Response(200, json=[{"data": {"12": 1}}])

    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(serve)
    )
    client = TestClient(app)
    ref = "a" * 20
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, "host:" + ref + ".supabase.co", True)
    body = {"project": ref, "key": "sb_publishable_" + "A" * 25}
    assert (
        client.post(
            "/trackers/study", json=dict(body, project="invalid.example")
        ).json()["status"]
        == "invalid"
    )
    assert (
        client.post("/trackers/study", json=dict(body, key="sb_secret_invalid")).json()[
            "status"
        ]
        == "invalid"
    )
    result = client.post("/trackers/study", json=body).json()
    params = parse_qs(urlsplit(result["url"]).query)
    assert params["code_challenge_method"] == ["s256"]
    assert "verifier" not in result["url"]
    assert client.get("/trackers/oauth/finish?code=synthetic").status_code == 200
    assert client.get("/trackers/oauth/finish?code=synthetic").status_code == 400
    data = client.get("/trackers/study")
    assert data.json()["values"] == {"completed": 1}
    assert "synthetic" not in data.text
    assert "no-store" in data.headers["cache-control"]
    assert calls == ["/auth/v1/token", "/auth/v1/token", "/rest/v1/user_progress"]
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, "host:" + ref + ".supabase.co", False)
    assert client.get("/trackers/study").status_code == 403
    assert len(calls) == 3


def test_gym_requires_confirmation_and_same_day(app):
    """Require confirmation before issuing one idempotent workout request."""
    import json
    from datetime import datetime

    from modules.trackers.routes import save
    from modules.trackers.sync import IST

    writes = []

    def serve(req):
        assert req.url.path == "/rest/v1/rpc/health_append_gym"
        assert req.headers["content-profile"] == "public"
        writes.append(json.loads(req.content))
        return httpx.Response(204)

    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(serve)
    )
    client = TestClient(app)
    ref = "a" * 20
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, "host:" + ref + ".supabase.co", True)
    save(
        "health",
        {
            "project": ref,
            "key": "synthetic",
            "access": "owner",
            "expires": 9999999999,
            "connection": "current",
        },
    )
    body = {
        "connection": "current",
        "day": datetime.now(IST).date().isoformat(),
        "id": "00000000-0000-4000-8000-000000000001",
        "minutes": 45,
        "type": "Mixed",
    }
    url = "/trackers/health/gym"
    assert client.post(url, json=body).status_code == 422
    assert not writes
    assert (
        client.post(url, json={**body, "confirmed": True}).json()["status"] == "saved"
    )
    assert len(writes) == 1 and writes[0]["p_id"] == body["id"]


def test_untrusted_webpage_cannot_read_or_change_trackers(app):
    """Block unrelated browser origins even when desktop CORS is permissive."""
    client = TestClient(app, headers={"origin": "https://foreign.example"})
    assert client.get("/trackers/health").status_code == 403
    assert client.delete("/trackers/health").status_code == 403


def test_desktop_requires_launch_header_except_for_callback(app, monkeypatch):
    """A null browser origin alone does not grant desktop tracker access."""
    monkeypatch.setenv("SURFSENSE_LOCAL_TRACKER_KEY", "invented")
    client = TestClient(app, headers={"origin": "null"})
    assert client.get("/trackers/study").status_code == 403
    assert (
        client.get("/trackers/study", headers={"x-tracker-key": "invented"}).status_code
        == 200
    )
    assert client.get("/trackers/oauth/finish").status_code == 400


def test_links_come_from_the_private_file_and_only_https(app, tmp_path):
    """Offer the owner's own links, and nothing a browser could run."""
    import json

    client = TestClient(app)
    assert client.get("/trackers/links").json() == {"links": []}
    file = tmp_path / "trackers" / "links.json"
    file.parent.mkdir()
    good = {"title": "Synthetic plan", "url": "https://example.com/plan"}
    file.write_text(
        json.dumps(
            [good, {"title": "Bad", "url": "javascript:alert(1)"}, {"title": "No url"}]
        )
    )
    response = client.get("/trackers/links")
    assert response.json() == {"links": [good]}
    assert response.headers["cache-control"] == "private, no-store"
    app_link = {**good, "source": "study"}
    file.write_text(json.dumps([app_link, {**good, "source": "elsewhere"}]))
    assert client.get("/trackers/links").json() == {"links": [app_link, good]}
    file.write_text("{broken")
    assert client.get("/trackers/links").json() == {"links": []}


def test_health_envelope_puts_this_weeks_workouts_under_values(app):
    """Pin the real response: gym lives in values, next to the summary numbers."""
    from datetime import datetime, timedelta

    from modules.trackers.routes import save
    from modules.trackers.sync import IST

    today = datetime.now(IST).date()
    monday = today - timedelta(days=today.weekday())
    answers = [
        {
            "day": monday.isoformat(),
            "check_in": {"gym": [{"type": "Cardio", "minutes": 30}]},
        },
        {
            "day": today.isoformat(),
            "check_in": {"gym": [{"type": "Strength", "minutes": 45}]},
        },
    ]

    def serve(req):
        assert req.url.path == "/rest/v1/rpc/health_load"
        return httpx.Response(200, json={"points": [], "answers": answers})

    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(serve)
    )
    client = TestClient(app)
    ref = "a" * 20
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, "host:" + ref + ".supabase.co", True)
    save(
        "health",
        {"project": ref, "key": "synthetic", "access": "owner", "expires": 9999999999},
    )
    body = client.get("/trackers/health").json()
    assert body["status"] == "live"
    assert "gym" not in body
    assert body["values"] == {
        "steps": None,
        "sessions": 2,
        "minutes": 75,
        "gym": [
            {"day": monday.isoformat(), "type": "Cardio", "minutes": 30},
            {"day": today.isoformat(), "type": "Strength", "minutes": 45},
        ],
    }


def test_owner_can_request_only_due_leetcode_problems(app):
    """Keep the overview aggregate-only and never expose notes or source URLs."""
    rows = [
        {
            "titleSlug": slug,
            "problemName": slug.title(),
            "mastered": False,
            "nextReviewAt": f"2001-01-0{day}T18:30:00Z",
            "note": "private",
            "lcNote": "private",
            "owner": "private",
            "url": "https://private.invalid",
        }
        for slug, day in [("four", 4), ("two", 2), ("one", 1), ("three", 3)]
    ]
    rows.extend(
        [
            {
                "titleSlug": "later",
                "mastered": False,
                "nextReviewAt": "2099-01-01T00:00:00Z",
            },
            {"titleSlug": "done", "mastered": True, "nextReviewAt": None},
        ]
    )
    calls = []

    def serve(req):
        calls.append(req.url.path)
        return httpx.Response(200, json={"reviews": rows})

    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(serve)
    )
    client = TestClient(app)
    url = "/trackers/leetcode"
    detail = url + "?include_details=true"
    assert client.get(detail).json() == {"status": "disconnected"}
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, "host:leetcodeagain.vercel.app", True)
    connected = client.post(url, json={"key": "lcg_" + "b" * 64})
    assert "queue" not in connected.text
    assert client.get(url).json()["values"] == {"reviews": 6, "mastered": 1, "due": 4}
    result = client.get(detail)
    assert calls == ["/api/reviews"] * 3
    assert "no-store" in result.headers["cache-control"]
    assert result.json()["values"]["queue"] == [
        {"slug": slug, "title": slug.title(), "dueDate": f"2001-01-0{i}"}
        for i, slug in enumerate(["one", "two", "three", "four"], 2)
    ]
    assert "private" not in result.text
    rows[0]["titleSlug"] = "../unsafe"
    assert client.get(detail).json() == {"status": "unavailable"}
