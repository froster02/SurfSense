"""A routine belongs to the installation and never touches a tracker."""

import pytest

from modules.trackers import accounts

pytestmark = pytest.mark.unit
URL = "/trackers/intelligence/routine"
WINDOW = {"kind": "active", "days": [1, 2, 3, 4, 5], "start": 540, "end": 1080}
BODY = {
    "revision": None,
    "windows": [WINDOW],
    "buffer": 10,
    "duration": 30,
    "sleep": 450,
}


def test_routine_is_private_and_versioned(install, monkeypatch):
    """A stale editor cannot replace newer choices."""
    assert install.api.get(URL).status_code == 403
    install.turn(True)
    assert install.api.get(URL).json() is None
    first = install.api.put(URL, json=BODY)
    assert first.status_code == 200 and first.json()["revision"]
    assert install.api.get(URL).json() == first.json()
    assert first.headers["cache-control"] == "private, no-store"
    assert b"windows" not in accounts.path("routine").read_bytes()
    assert install.api.put(URL, json=BODY).status_code == 409
    changed = install.api.put(URL, json={**first.json(), "duration": 45})
    assert changed.json()["duration"] == 45
    assert changed.json()["revision"] != first.json()["revision"]
    assert install.asked == []
    monkeypatch.setenv("SURFSENSE_LOCAL_TRACKER_KEY", "test-key")
    assert install.api.get(URL).status_code == 403
    assert install.api.put(URL, json=BODY).status_code == 403


@pytest.mark.parametrize(
    "change",
    [
        {"start": 1080},
        {"end": 1441},
        {"days": []},
        {"days": [0]},
        {"days": [1, 1]},
        {"kind": "protected"},
    ],
)
def test_rejects_invalid_routine(install, change):
    """Require at least one usable active window and valid weekdays."""
    install.turn(True)
    assert (
        install.api.put(
            URL, json={**BODY, "windows": [{**WINDOW, **change}]}
        ).status_code
        == 422
    )
    assert install.api.get(URL).json() is None
