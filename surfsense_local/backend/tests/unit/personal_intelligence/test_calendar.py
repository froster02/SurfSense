"""Exercise Google sign-in and availability through private routes with invented accounts."""

import json
from datetime import datetime, time, timedelta
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest

from modules.egress import service
from modules.trackers import accounts, reading
from modules.trackers.sync import IST

pytestmark = pytest.mark.unit
BASE = "/trackers/intelligence/calendar"
END = BASE + "/oauth/finish"
HOSTS = [
    "accounts.google.com",
    "oauth2.googleapis.com",
    "openidconnect.googleapis.com",
    "www.googleapis.com",
]
SCOPE = "openid https://www.googleapis.com/auth/calendar.freebusy"
SECRET = "synthetic-private-marker"


@pytest.fixture
def google(install):
    """Supply invented Google grants and replies."""
    install.turn(True)
    path = accounts.path("unused").parent.parent / "google-calendar-client.json"
    path.write_text(
        json.dumps(
            {
                "installed": {
                    "client_id": "test.apps.googleusercontent.com",
                    "client_secret": SECRET,
                }
            }
        )
    )
    with install.factory.begin() as db:
        for host in HOSTS:
            service.set_enabled(db, "host:" + host, True)
    day = datetime.combine(datetime.now(IST).date(), time(), tzinfo=IST)

    def at(m):
        return (day + timedelta(minutes=m)).isoformat()

    payload = {
        "timeMin": at(0),
        "timeMax": at(1440),
        "calendars": {
            "primary": {
                "busy": [
                    {"start": at(20), "end": at(45.5)},
                    {"start": at(-10), "end": at(25)},
                    {"start": at(1439.5), "end": at(1450)},
                ]
            }
        },
    }
    install.busy = payload
    install.token = {
        "access_token": SECRET,
        "scope": SCOPE,
        "expires_in": 3600,
        "token_type": "Bearer",
    }
    install.requests = []

    def respond(req):
        install.requests.append(req)
        assert req.url.scheme == "https"
        if req.url.host == HOSTS[1]:
            assert req.url.path == "/token"
            if getattr(install, "cancel_signin", False):
                install.api.delete(BASE)
            return httpx.Response(200, json=install.token)
        assert req.headers["authorization"] == "Bearer " + SECRET
        if req.url.host == HOSTS[2]:
            assert req.url.path == "/v1/userinfo"
            return httpx.Response(200, json={"sub": SECRET, "email": SECRET})
        assert req.url.host == HOSTS[3] and req.url.path == "/calendar/v3/freeBusy"
        assert json.loads(req.content)["items"] == [{"id": "primary"}]
        if install.meanwhile:
            install.meanwhile()
        return (
            install.busy
            if isinstance(install.busy, httpx.Response)
            else httpx.Response(200, json=install.busy)
        )

    install.api.app.dependency_overrides[reading.network] = lambda: httpx.Client(
        transport=httpx.MockTransport(respond)
    )
    return install


def _begin(g):
    reply = g.api.post(BASE + "/connect", json={})
    assert reply.status_code == 200 and SECRET not in reply.text
    url = urlsplit(reply.json()["url"])
    q = parse_qs(url.query)
    assert url.hostname == HOSTS[0] and q["code_challenge_method"] == ["S256"]
    assert q["scope"] == [SCOPE] and q["access_type"] == ["online"]
    return q["state"][0]


def _connect(g):
    state = _begin(g)
    assert g.api.get(END, params={"state": state, "code": "fake"}).status_code == 200
    response = g.api.get(BASE)
    assert SECRET not in response.text and response.json()["status"] == "connected"
    return response.json()["connection"]


def _availability(g, key):
    return g.api.post(BASE + "/availability", json={"connection": key})


def test_google_one_use(google, monkeypatch):
    """The callback works without a launch key only for the pending state."""
    state = _begin(google)
    monkeypatch.setenv("SURFSENSE_LOCAL_TRACKER_KEY", "private")
    assert google.api.get(BASE).status_code == 403
    assert (
        google.api.get(END, params={"state": "wrong", "code": "fake"}).status_code
        == 400
    )
    assert not google.requests
    params = {"state": state, "code": "fake"}
    assert google.api.get(END, params=params).status_code == 200
    assert google.api.get(END, params=params).status_code == 400
    assert len(google.requests) == 2
    assert SECRET.encode() not in accounts.path("calendar").read_bytes()


def test_google_busy(google):
    """Clip, round outwards and merge, with no detail or identity fields."""
    key = _connect(google)
    result = _availability(google, key)
    assert result.headers["cache-control"] == "private, no-store"
    assert result.json()["busy"] == [[0, 46], [1439, 1440]]
    assert SECRET not in result.text
    assert google.api.delete(BASE).is_success
    assert _availability(google, key).json()["status"] == "disconnected"
    assert len(google.requests) == 3


@pytest.mark.parametrize(
    "bad",
    [
        {},
        {"errors": [{"reason": SECRET}], "busy": []},
        {"busy": [{}]},
        {"busy": None},
        {"busy": [{"start": "invalid", "end": "bad"}]},
    ],
)
def test_google_partial(google, bad):
    """Unknown coverage never becomes a free day."""
    google.busy["calendars"]["primary"] = bad
    assert _availability(google, _connect(google)).json() == {"status": "unavailable"}


def test_google_disconnect_inflight(google):
    """A late result must not survive disconnect."""
    key = _connect(google)
    google.meanwhile = lambda: google.api.delete(BASE)
    assert _availability(google, key).json() == {"status": "disconnected"}


def test_google_scope(google):
    """Refuse missing or broader scopes."""
    google.token["scope"] = "openid"
    state = _begin(google)
    assert (
        google.api.get(END, params={"state": state, "code": "fake"}).status_code == 400
    )
    assert len(google.requests) == 1


def test_google_network(google):
    """No consent, no token exchange."""
    state = _begin(google)
    with google.factory.begin() as db:
        service.set_enabled(db, "host:" + HOSTS[1], False)
    assert (
        google.api.get(END, params={"state": state, "code": "fake"}).status_code != 200
    )
    assert not google.requests


def test_web_client_requires_matching_callback(google, monkeypatch):
    """Only return to the exact registered browser origin."""
    from api.config import get_settings

    monkeypatch.setattr(get_settings(), "runtime", "docker")
    path = accounts.path("unused").parent.parent / "google-calendar-client.json"
    web = json.loads(path.read_text())["installed"]
    web["redirect_uris"] = ["http://127.0.0.1:4929/api" + END]
    path.write_text(json.dumps({"web": web}))
    assert google.api.post(BASE + "/connect", json={}).json()["status"] == "setup"
    monkeypatch.setattr(get_settings(), "public_port", 4929)
    google.api.headers.update({"host": "127.0.0.1:4929"})
    assert _connect(google)


def test_global_disable_forgets_google(google):
    """An old session must not survive disabling personal intelligence."""
    key = _connect(google)
    google.turn(False)
    google.turn(True)
    assert _availability(google, key).json() == {"status": "disconnected"}


def test_stale_generation_and_expired_access(google):
    """Reject an old connection before any request. Forget a rejected token."""
    old = _connect(google)
    new = _connect(google)
    assert old != new
    assert _availability(google, old).json() == {"status": "disconnected"}
    assert len(google.requests) == 4
    google.busy = httpx.Response(401, json={"error": SECRET})
    assert _availability(google, new).json() == {"status": "disconnected"}
    assert not accounts.path("calendar").exists()


def test_empty_day_and_wrong_horizon(google):
    """An explicit empty result needs complete coverage."""
    google.busy["calendars"]["primary"]["busy"] = []
    key = _connect(google)
    assert _availability(google, key).json()["busy"] == []
    google.busy["timeMax"] = google.busy["timeMin"]
    assert _availability(google, key).json() == {"status": "unavailable"}


def test_cancel_during_token_exchange(google):
    """No identity read follows cancellation."""
    google.cancel_signin = True
    state = _begin(google)
    assert (
        google.api.get(END, params={"state": state, "code": "fake"}).status_code == 400
    )
    assert len(google.requests) == 1
    assert not accounts.path("calendar").exists()


def test_expired_state(google):
    """An expired challenge cannot be exchanged."""
    state = _begin(google)
    accounts.save("calendar_pending", {**accounts.load("calendar_pending"), "until": 0})
    assert (
        google.api.get(END, params={"state": state, "code": "fake"}).status_code == 400
    )
    assert not google.requests


def test_callback_not_logged():
    """Even rejected callbacks can carry private codes."""
    import logging

    from api.server import _omit_oauth_callback

    record = logging.LogRecord(
        "uvicorn.access",
        logging.INFO,
        "",
        1,
        "GET %s",
        (END + "?code=" + SECRET,),
        None,
    )
    assert not _omit_oauth_callback(record)
