import httpx
from fastapi.testclient import TestClient

from modules.egress import service
from modules.trackers.routes import network, save
from tests.unit.trackers.test_routes import app as app_fixture

app = app_fixture


def test_dossier_api(app):
    """Test the owner route with missing, empty and incompatible progress."""
    rows = [{"data": {"0": 1, "10": 1, "49": 1}, "note": "private"}]

    def serve(req):
        assert req.url.params["page"] == "eq.dossier"
        assert req.url.params["select"] == "data"
        return httpx.Response(200, json=rows)

    project = "a" * 20
    save(
        "study",
        {
            "project": project,
            "expires": 4102444800,
            "key": "synthetic",
            "access": "synthetic",
        },
    )
    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(serve)
    )
    client = TestClient(app)
    path = "/trackers/study"
    url = path + "?include_details=true"
    assert client.get(url).status_code == 403
    with app.state.session_factory.begin() as session:
        service.set_enabled(session, "host:" + project + ".supabase.co", True)
    assert client.get(path).json()["values"] == {"completed": 3}
    response = client.get(url)
    assert "no-store" in response.headers["cache-control"]
    assert "private" not in response.text
    data = response.json()["values"]
    assert data["completed"] == 3 and data["total"] == 50
    assert len(data["topics"]) == 9
    assert sum(topic["completed"] for topic in data["topics"]) == 3
    first = data["topics"][0]
    assert first["name"] == "Arrays, Strings & Hashing"
    assert first["items"][0] == {
        "id": 0,
        "title": "Two Sum",
        "completed": True,
        "mustDo": True,
        "difficulty": "Easy",
    }
    assert first["items"][1]["completed"] is False
    rows[0]["data"] = {"50": 1}
    assert client.get(url).json() == {"status": "unavailable"}
    rows[0]["data"] = {}
    assert client.get(url).json()["values"]["completed"] == 0
    rows.clear()
    assert client.get(url).json()["values"] == {"completed": None}
