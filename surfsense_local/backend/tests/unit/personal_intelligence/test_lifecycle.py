"""Facts end with the account, the permission and the day they came from."""

import threading
from datetime import datetime, timedelta

import httpx
import pytest

from modules.trackers import accounts
from modules.trackers.sync import IST
from tests.unit.trackers.synthetic_sources import ACCOUNTS

pytestmark = pytest.mark.unit

SOURCES = list(ACCOUNTS)
HEALTH_READ = "/rest/v1/rpc/health_load"


@pytest.fixture
def allowed(install):
    """Everything allowed at the start."""
    install.turn(True)
    for source in SOURCES:
        install.allow(source)
    return install


def nothing(status):
    """Return the whole reply when there is nothing to tell."""
    return {"status": status, "provenance": None, "facts": []}


@pytest.mark.parametrize("source", SOURCES)
def test_a_disconnected_account_leaves_no_facts_and_the_others_stay(allowed, source):
    """Disconnecting one tracker ends its facts only."""
    allowed.api.delete(f"/trackers/{source}")
    assert allowed.facts(source).json() == nothing("disconnected")
    assert allowed.asked == []
    for other in SOURCES:
        if other != source:
            assert allowed.facts(other).json()["status"] == "live"


@pytest.mark.parametrize("source", SOURCES)
def test_another_account_needs_its_own_permission(allowed, source):
    """Reconnecting is a new account to SurfSense, even with the same credentials."""
    before = allowed.settings()["sources"][source]["connection"]
    allowed.api.delete(f"/trackers/{source}")
    allowed.connect(source)
    now = allowed.settings()["sources"][source]
    assert now["allowed"] is False and now["connection"] not in (None, before)
    assert allowed.facts(source).json() == nothing("not_allowed")
    assert allowed.asked == []
    allowed.allow(source)
    assert allowed.facts(source).json()["provenance"]["connection"] == now["connection"]


def test_rotated_tokens_are_the_same_account(allowed):
    """An ordinary refresh keeps the permission and the connection."""
    connection = allowed.settings()["sources"]["health"]["connection"]
    accounts.save("health", {**accounts.load("health"), "expires": 0})
    tokens = {"access_token": "a", "refresh_token": "b", "expires_in": 3600}
    allowed.replies["/token"] = tokens
    reply = allowed.facts("health").json()
    assert reply["status"] == "live"
    assert reply["provenance"]["connection"] == connection
    assert allowed.asked == ["/auth/v1/token", HEALTH_READ]
    assert allowed.settings()["sources"]["health"]["allowed"] is True


def test_an_account_from_before_connections_had_names_can_be_allowed(install):
    """It is named when settings are read, and keeps that name."""
    old = accounts.load("study")
    del old["connection"]
    accounts.save("study", old)
    shown = install.settings()["sources"]["study"]["connection"]
    assert shown and install.settings()["sources"]["study"]["connection"] == shown
    install.turn(True)
    install.allow("study")
    assert install.facts("study").json()["status"] == "live"


CHANGES = {
    "the feature is turned off": (lambda i: i.turn(False), "off"),
    "its permission is withdrawn": (lambda i: i.allow("health", False), "not_allowed"),
    "another client disconnects it": (
        lambda i: accounts.path("health").unlink(),
        "disconnected",
    ),
    "another account takes its place": (lambda i: i.connect("health"), "not_allowed"),
}


@pytest.mark.parametrize("change", CHANGES)
def test_an_answer_that_comes_too_late_is_discarded(allowed, change):
    """The owner changes something while the source is still answering."""
    act, status = CHANGES[change]
    allowed.meanwhile = lambda: act(allowed)
    assert allowed.facts("health").json() == nothing(status)
    assert allowed.asked == [HEALTH_READ]


def replaced_and_allowed(install):
    """Another account takes its place, and the owner allows that one."""
    install.connect("health")
    install.allow("health")


def taken_back_and_given(install):
    """The same account, under a permission of its own."""
    install.allow("health", False)
    install.allow("health")


def off_and_on(install):
    """The main switch, twice."""
    install.turn(False)
    install.turn(True)


@pytest.mark.parametrize(
    "change", [replaced_and_allowed, taken_back_and_given, off_and_on]
)
def test_an_answer_never_passes_to_a_later_permission(allowed, change):
    """Allowed before and allowed after is not allowed throughout."""
    allowed.meanwhile = lambda: change(allowed)
    assert allowed.facts("health").json() == nothing("stale")
    assert allowed.asked == [HEALTH_READ]
    allowed.meanwhile = None
    assert allowed.facts("health").json()["status"] == "live"


def test_network_access_withdrawn_meanwhile_discards_the_answer(allowed):
    """The same refusal as before a read, naming the host to allow."""
    allowed.meanwhile = lambda: allowed.network("health", False)
    reply = allowed.facts("health")
    assert reply.status_code == 403
    assert reply.json()["detail"]["code"] == "egress_disabled"
    assert "facts" not in reply.json()


def test_a_change_to_one_tracker_does_not_discard_another(allowed):
    """Withdrawing Study while Health answers leaves Health's facts."""
    allowed.meanwhile = lambda: allowed.allow("study", False)
    assert allowed.facts("health").json()["status"] == "live"


def test_a_shared_host_is_one_consent_but_separate_accounts(allowed):
    """Study and Health share a project: its access covers both, permission does not."""
    allowed.network("study", False)
    for source in ("study", "health"):
        assert allowed.facts(source).status_code == 403
    assert allowed.asked == []
    assert allowed.facts("leetcode").json()["status"] == "live"
    allowed.network("study", True)
    allowed.api.delete("/trackers/study")
    assert allowed.facts("health").json()["status"] == "live"


def test_a_read_that_crosses_midnight_in_india_is_discarded(allowed):
    """Yesterday's numbers must not be called today's."""
    allowed.now = datetime(2026, 12, 31, 23, 59, 58, tzinfo=IST)

    def midnight():
        allowed.now += timedelta(seconds=4)

    allowed.meanwhile = midnight
    assert allowed.facts("health").json() == nothing("stale")
    allowed.now -= timedelta(seconds=4)
    # The tracker's own page is told the day the numbers are about, too.
    page = allowed.api.get("/trackers/health?include_details=true").json()
    assert page["values"]["days"][-1]["day"] == page["updated"][:10] == "2026-12-31"
    allowed.meanwhile = None
    assert allowed.facts("health").json()["status"] == "live"


@pytest.mark.parametrize(
    ("answer", "status"),
    [
        (httpx.Response(401, json={"error": "private words"}), "expired"),
        (httpx.Response(500, text="private words"), "unavailable"),
        (httpx.Response(302, headers={"location": "https://x.invalid"}), "unavailable"),
        (httpx.ReadTimeout("private words"), "unavailable"),
        ({"points": "private words", "answers": []}, "unavailable"),
        ({"points": [], "answers": [{"day": "2026-02-31"}]}, "unavailable"),
        (["private words"], "unavailable"),
    ],
)
def test_one_failing_source_says_so_and_harms_no_other(allowed, answer, status):
    """No facts, no word of what the source sent, and the rest still answer."""
    allowed.replies["health_load"] = answer
    reply = allowed.facts("health")
    assert reply.json() == nothing(status)
    assert "private words" not in reply.text
    for other in ("study", "leetcode", "expenses"):
        assert allowed.facts(other).json()["status"] == "live"


def test_nothing_connected_is_an_ordinary_state(allowed):
    """No source is asked, and every one says it is not connected."""
    for source in SOURCES:
        allowed.api.delete(f"/trackers/{source}")
    for source in SOURCES:
        assert allowed.facts(source).json() == nothing("disconnected")
    assert allowed.asked == []


def test_a_slow_source_holds_up_neither_another_nor_the_switches(allowed):
    """Health hangs; Study answers, and the owner can still turn Health off."""
    started, finish = threading.Event(), threading.Event()
    replies = []

    def hang():
        if allowed.asked[-1] == HEALTH_READ:
            started.set()
            assert finish.wait(5)

    allowed.meanwhile = hang
    slow = threading.Thread(
        target=lambda: replies.append(allowed.facts("health").json())
    )
    slow.start()
    assert started.wait(5)
    try:
        assert allowed.facts("study").json()["status"] == "live"
        assert allowed.settings()["sources"]["health"]["allowed"] is True
        assert allowed.allow("health", False).status_code == 200
    finally:
        finish.set()
        slow.join(5)
    assert replies == [nothing("not_allowed")]


@pytest.mark.parametrize("source", SOURCES)
def test_revoked_while_queued_never_contacts_source(allowed, source, monkeypatch):
    """Release a queued read only after withdrawal has completed."""
    from contextlib import contextmanager

    lock = accounts.locks[source]

    @contextmanager
    def queued():
        with lock:
            allowed.allow(source, False)
            yield

    monkeypatch.setitem(accounts.locks, source, queued())
    assert allowed.facts(source).json() == nothing("not_allowed")
    assert allowed.asked == []


@pytest.mark.parametrize("source", SOURCES)
def test_revocation_during_derivation_suppresses_facts(allowed, source, monkeypatch):
    """Withdraw after the upstream reply, while the facts are being built."""
    from modules.personal_intelligence import current_facts

    derive = current_facts._facts

    def withdraw(*args):
        facts = derive(*args)
        allowed.allow(source, False)
        return facts

    monkeypatch.setattr(current_facts, "_facts", withdraw)
    assert allowed.facts(source).json() == nothing("not_allowed")
    assert len(allowed.asked) == 1


def test_revocation_during_refresh_stops_data_request(allowed):
    """A token refresh may finish, but the data request must not start."""
    accounts.save("health", {**accounts.load("health"), "expires": 0})
    allowed.replies["/token"] = {
        "access_token": "a",
        "refresh_token": "b",
        "expires_in": 3600,
    }
    allowed.meanwhile = lambda: allowed.allow("health", False)
    assert allowed.facts("health").json() == nothing("not_allowed")
    assert allowed.asked == ["/auth/v1/token"]
