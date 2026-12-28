"""The 3D files: asked for first, fetched once, and only from one place."""

import json
import struct

import httpx
import pytest
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from modules.egress import service
from modules.egress.models import EgressDestination
from modules.exercises.catalogue import catalogue
from modules.exercises.routes import network, router

pytestmark = pytest.mark.unit

HOST = "host:raw.githubusercontent.com"
CLIP = "/exercises/barbell-squat/clip"


def clip(**header) -> bytes:
    """A clip as far as its header, which is all the backend reads."""
    text = json.dumps({"rig": "body-male", **header}).encode()
    text += b" " * (-(len(text) + 8) % 16)
    return b"TTF1" + struct.pack("<I", 8 + len(text)) + text + bytes(16)


class Source:
    """GitHub, with what it was asked for."""

    def __init__(self) -> None:
        self.paths: list[str] = []
        self.clip = clip(prop="bar", pieces=[["gym-power-rack", 0]], rigid=["gym-x-1"])
        self.answer = lambda request: httpx.Response(200, content=b"file")

    def __call__(self, request: httpx.Request) -> httpx.Response:
        assert request.url.host == "raw.githubusercontent.com"
        before, commit, path = request.url.path.partition(catalogue().commit)
        assert commit, before
        self.paths.append(path.removeprefix("/data/"))
        if "/clips/" in path:
            return httpx.Response(200, content=self.clip)
        return self.answer(request)


@pytest.fixture
def source():
    """One that has everything."""
    return Source()


@pytest.fixture
def client(tmp_path, monkeypatch, source):
    """The real routes; no host is allowed yet."""
    from shared.config import get_storage_settings

    monkeypatch.setattr(get_storage_settings(), "data_dir", tmp_path)
    app = FastAPI()
    app.include_router(router)
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    EgressDestination.__table__.create(engine)
    app.state.session_factory = sessionmaker(engine)
    app.add_exception_handler(
        service.EgressDeniedError,
        lambda request, error: JSONResponse(
            {"host": error.host, "purpose": error.purpose}, status_code=403
        ),
    )
    app.dependency_overrides[network] = lambda: httpx.Client(
        transport=httpx.MockTransport(source)
    )
    return TestClient(app)


def allow(client, enabled=True):
    """The person's answer in the question or in Settings."""
    with client.app.state.session_factory.begin() as session:
        service.set_enabled(session, HOST, enabled)


def test_nothing_is_fetched_before_the_person_allows_it(client, source):
    """The refusal says what for, and Settings lists the host from then on."""
    refused = client.post(CLIP, json={"sex": "male"})
    assert refused.status_code == 403
    assert refused.json() == {
        "host": "raw.githubusercontent.com",
        "purpose": "exercise_clip",
    }
    assert source.paths == []
    with client.app.state.session_factory() as session:
        assert session.get(EgressDestination, HOST).enabled is False


def test_it_fetches_what_the_clip_names_and_only_once(client, source):
    """Kept files need no network and no permission."""
    allow(client)
    assert client.post(CLIP, json={"sex": "male"}).status_code == 204
    assert source.paths[0] == "clips/barbell-squat-male.bin"
    assert sorted(source.paths[1:]) == [
        "equipment/bar.bin",
        "equipment/bar.json",
        "equipment/gym-power-rack.bin",
        "equipment/gym-power-rack.json",
        "equipment/gym-x-1.bin",
        "equipment/gym-x-1.json",
        "rigs/body-male.bin",
        "rigs/body-male.json",
        "skins/male.jpg",
    ]
    source.paths.clear()
    allow(client, enabled=False)
    assert client.post(CLIP, json={"sex": "male"}).status_code == 204
    assert source.paths == []
    kept = client.get("/exercises/files/equipment/bar.bin")
    assert kept.content == b"file"
    assert "immutable" in kept.headers["cache-control"]


@pytest.mark.parametrize(
    "bad",
    [
        b"<html>not a clip</html>",
        clip(prop="../../secret"),
        clip(prop=["bar"]),
        clip(pieces=[5]),
    ],
    ids=["a page", "a path", "a list", "a number"],
)
def test_a_file_that_is_not_a_clip_is_not_kept(client, source, bad):
    """What it names becomes a path, so it is checked before anything uses it."""
    source.clip = bad
    allow(client)
    answer = client.post(CLIP, json={"sex": "male"})
    assert answer.status_code == 502
    assert answer.json()["detail"]["code"] == "exercise_clip_unavailable"
    path = "/exercises/files/clips/barbell-squat-male.bin"
    assert client.get(path).status_code == 404


@pytest.mark.parametrize(
    "answer",
    [
        lambda request: httpx.Response(
            302, headers={"location": "https://other.test/"}
        ),
        lambda request: httpx.Response(404),
        lambda request: httpx.Response(200, content=bytes(9 * 1024 * 1024)),
        lambda request: (_ for _ in ()).throw(httpx.ConnectError("away")),
    ],
    ids=["another host", "missing", "too large", "no connection"],
)
def test_a_failed_download_can_be_tried_again(client, source, answer):
    """Nothing half is left behind."""
    good, source.answer = source.answer, answer
    allow(client)
    assert client.post(CLIP, json={"sex": "male"}).status_code == 502
    assert client.get("/exercises/files/skins/male.jpg").status_code == 404
    source.answer = good
    assert client.post(CLIP, json={"sex": "male"}).status_code == 204


@pytest.mark.parametrize(
    "path", ["clips/..%2F..%2Ftest.db", "other/file.bin", "clips/unknown.bin"]
)
def test_only_kept_files_of_the_catalogue_are_served(client, path):
    """The rest of the data folder is out of reach."""
    assert client.get(f"/exercises/files/{path}").status_code == 404


def test_an_unknown_exercise_or_body_is_refused(client, source):
    """So nothing a caller types becomes part of an address."""
    allow(client)
    assert client.post("/exercises/nope/clip", json={"sex": "male"}).status_code == 404
    assert client.post(CLIP, json={"sex": "x"}).status_code == 422
    assert source.paths == []


def test_the_route_says_when_it_cannot_judge(client):
    """An injury is told apart from finding nothing."""
    hurt = client.post("/exercises/recommendations", json={"ask": "my knee hurts"})
    assert hurt.json() == {"exercises": [], "injury": True, "unused": []}
    chest = client.post("/exercises/recommendations", json={"ask": "chest"}).json()
    assert chest["exercises"][0]["id"] == "barbell-bench-press"
