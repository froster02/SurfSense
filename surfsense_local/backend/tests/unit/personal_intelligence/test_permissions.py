"""What the owner allows, and that nothing happens before or beyond it."""

import json

import pytest

from modules.personal_intelligence.policy import Grant, Policy, Purpose, refusal
from tests.unit.trackers.synthetic_sources import ACCOUNTS

pytestmark = pytest.mark.unit

SOURCES = list(ACCOUNTS)


def test_everything_is_off_until_the_owner_says_so(install):
    """A new install allows nothing, and asking for settings asks no source."""
    settings = install.settings()
    assert settings["enabled"] is False
    assert list(settings["sources"]) == SOURCES
    assert not any(source["allowed"] for source in settings["sources"].values())
    for source in SOURCES:
        assert install.facts(source).json() == {
            "status": "off",
            "provenance": None,
            "facts": [],
        }
    assert install.asked == []


def test_the_main_switch_alone_allows_no_tracker(install):
    """Turning the feature on is not permission to use any one source."""
    install.turn(True)
    for source in SOURCES:
        assert install.facts(source).json()["status"] == "not_allowed"
    assert install.asked == []


def test_a_tracker_alone_does_nothing_while_the_feature_is_off(install):
    """Both switches are needed, in either order."""
    install.allow("study")
    assert install.settings()["sources"]["study"]["allowed"] is True
    assert install.facts("study").json()["status"] == "off"
    assert install.asked == []


@pytest.mark.parametrize("source", SOURCES)
def test_an_allowed_tracker_is_read_once_and_no_other_is(install, source):
    """Permission for one source reaches that source only."""
    install.turn(True)
    install.allow(source)
    assert install.facts(source).json()["status"] == "live"
    assert len(install.asked) == 1
    for other in SOURCES:
        if other != source:
            assert install.facts(other).json()["status"] == "not_allowed"
    assert len(install.asked) == 1


def test_taking_permission_back_works_at_once(install):
    """The next request after a revocation is refused before any read."""
    install.turn(True)
    install.allow("health")
    install.allow("study")
    install.facts("health")
    install.asked.clear()
    assert (
        install.allow("health", False).json()["sources"]["health"]["allowed"] is False
    )
    assert install.facts("health").json()["status"] == "not_allowed"
    assert install.asked == []
    assert install.facts("study").json()["status"] == "live"
    install.turn(False)
    install.asked.clear()
    assert install.facts("study").json()["status"] == "off"
    assert install.asked == []


def test_permission_is_for_the_account_that_was_on_screen(install):
    """An account that took its place meanwhile is not allowed by the same click."""
    shown = install.settings()["sources"]["expenses"]["connection"]
    install.connect("expenses")
    assert install.allow("expenses", connection=shown).status_code == 409
    assert install.settings()["sources"]["expenses"]["allowed"] is False


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"allowed": True},
        {"allowed": True, "connection": None},
        {"allowed": True, "connection": ""},
        {"allowed": "yes", "connection": "a"},
        {"allowed": True, "connection": "a", "purpose": "cloud_summary"},
    ],
)
def test_a_permission_must_say_exactly_what_it_allows(install, body):
    """Nothing is allowed by a request that leaves something out or adds to it."""
    url = "/trackers/intelligence/settings/study"
    assert install.api.put(url, json=body).status_code == 422
    assert install.settings()["sources"]["study"]["allowed"] is False


def test_a_tracker_that_is_not_connected_cannot_be_allowed(install):
    """There is no account to allow, and settings say so."""
    install.api.delete("/trackers/leetcode")
    assert install.settings()["sources"]["leetcode"] == {
        "connection": None,
        "allowed": False,
        "revision": None,
        "network": False,
    }
    assert install.allow("leetcode", connection="anything").status_code == 409


def test_each_permission_has_a_revision_of_its_own(install):
    """What was read under one permission can be told from the next, per tracker."""

    def revisions():
        return {
            name: source["revision"]
            for name, source in install.settings()["sources"].items()
        }

    assert set(revisions().values()) == {None}
    install.turn(True)
    install.allow("study")
    install.allow("health")
    first = revisions()
    assert first["study"] and first["health"] and first["study"] != first["health"]
    assert (
        install.facts("study").json()["provenance"]["policy_revision"]
        == (first["study"])
    )
    install.allow("study", False)
    install.allow("study")
    second = revisions()
    assert second["study"] not in (None, first["study"])
    assert second["health"] == first["health"]
    install.turn(False)
    install.turn(True)
    assert revisions()["health"] != first["health"]


def test_permissions_are_stored_encrypted_and_survive_a_restart(install, tmp_path):
    """Only an install that holds the secret can read or write them."""
    install.turn(True)
    install.allow("study")
    connection = install.settings()["sources"]["study"]["connection"]
    stored = (tmp_path / "trackers" / "intelligence.enc").read_bytes()
    assert b"enabled" not in stored and connection.encode() not in stored
    assert Policy.load().sources["study"].connection == connection


@pytest.mark.parametrize("stored", [b"", b"not ours", b'{"enabled": true}'])
def test_permissions_that_cannot_be_read_count_as_none(install, tmp_path, stored):
    """A damaged or foreign file turns the feature off, never on."""
    install.turn(True)
    install.allow("study")
    (tmp_path / "trackers" / "intelligence.enc").write_bytes(stored)
    assert install.settings()["enabled"] is False
    assert install.facts("study").json()["status"] == "off"
    assert install.turn(True).json()["enabled"] is True
    assert install.settings()["sources"]["study"]["allowed"] is False


@pytest.mark.parametrize("purpose", [p for p in Purpose if p != Purpose.LOCAL_FACTS])
def test_no_permission_reaches_further_than_local_facts(purpose):
    """Cloud summaries, background work and writes are refused with everything on."""
    grant = Grant(connection="one", revision="first")
    policy = Policy(enabled=True, sources=dict.fromkeys(SOURCES, grant))
    for source in SOURCES:
        assert refusal(policy, source, "one", Purpose.LOCAL_FACTS) is None
        assert refusal(policy, source, "one", purpose) == "not_allowed"
        assert refusal(policy, source, "another", Purpose.LOCAL_FACTS) == "not_allowed"
        assert refusal(policy, source, None, Purpose.LOCAL_FACTS) == "not_allowed"


def test_network_access_alone_allows_no_facts(install):
    """All four hosts are allowed here from the start."""
    assert install.facts("health").json()["facts"] == []
    assert install.asked == []


def test_settings_say_which_trackers_may_be_reached(install):
    """Another window can switch a shared host off; no source is asked to find out."""
    install.network("study", False)
    reached = {
        name: source["network"]
        for name, source in install.settings()["sources"].items()
    }
    # Three of the invented accounts are in one project, so on one host.
    assert reached == {
        "study": False,
        "leetcode": True,
        "health": False,
        "expenses": False,
    }
    assert install.asked == []


def test_the_desktop_key_and_foreign_pages_are_checked(install, monkeypatch):
    """The same guard as every tracker route, and nothing is cached."""
    assert (
        install.api.get("/trackers/intelligence/settings").headers["cache-control"]
        == "private, no-store"
    )
    foreign = {"origin": "https://example.invalid"}
    monkeypatch.setenv("SURFSENSE_LOCAL_TRACKER_KEY", "synthetic-launch-key")
    for url in ("settings", "facts/study"):
        path = "/trackers/intelligence/" + url
        assert install.api.get(path).status_code == 403
        headers = {"x-tracker-key": "synthetic-launch-key"}
        assert install.api.get(path, headers=headers).status_code == 200
        assert install.api.get(path, headers=headers | foreign).status_code == 403


def test_tracker_pages_work_the_same_with_the_feature_off_or_on(install):
    """The feature neither adds to nor takes from an ordinary read."""
    url = "/trackers/study?include_details=true"
    off = install.api.get(url).json()
    install.turn(True)
    on = install.api.get(url).json()
    assert json.dumps(off) == json.dumps(on) and off["status"] == "live"
