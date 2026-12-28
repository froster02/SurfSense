"""Manual tasks stay local and only apply to their India day."""

from datetime import datetime, timedelta

import pytest

from modules.trackers import accounts
from modules.trackers.sync import IST

pytestmark = pytest.mark.unit
URL = "/trackers/intelligence/tasks"
TASK = {
    "id": "manual-1",
    "title": "private task",
    "duration": 25,
    "priority": 2,
    "kind": "manual",
}


def test_private_daily_tasks(install):
    """Verify permission, encrypted storage, conflict and stale-day rejection."""
    assert install.api.get(URL).status_code == 403
    install.turn(True)
    data = install.api.get(URL).json()
    assert data["tasks"] == []
    body = {**data, "tasks": [TASK]}
    reply = install.api.put(URL, json=body)
    assert reply.status_code == 200
    assert b"private task" not in accounts.path("daily_tasks").read_bytes()
    assert install.api.get(URL).json() == reply.json()
    assert install.api.put(URL, json=body).status_code == 409
    yesterday = (datetime.now(IST).date() - timedelta(days=1)).isoformat()
    assert (
        install.api.put(URL, json={**reply.json(), "day": yesterday}).status_code == 409
    )
    assert install.asked == []


@pytest.mark.parametrize(
    "tasks",
    [
        [{**TASK, "kind": "study"}],
        [TASK, TASK],
        [{**TASK, "pin": 1440}],
        [{**TASK, "duration": 0}],
    ],
)
def test_rejects_invalid_tasks(install, tasks):
    """Only owner-entered tasks with distinct IDs and valid times can be saved."""
    install.turn(True)
    data = install.api.get(URL).json()
    assert install.api.put(URL, json={**data, "tasks": tasks}).status_code == 422
