import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.config import get_settings
from modules.study.routes import router
from modules.study.store import study_store
from tests.unit.sync.device import OWNER, change, sealed

pytestmark = [pytest.mark.unit, pytest.mark.usefixtures("database")]

GOAL = {"type": "goal", "title": "Java", "order": 0, "archived": False}
QUESTION = {"type": "question", "goal": "g1", "title": "Why?", "order": 0}
NOTE = {"type": "note", "item": "g1", "text": "invented private note 7f3a"}


@pytest.fixture
def client(monkeypatch):
    """The real routes for one owner, on a real PostgreSQL."""
    monkeypatch.setenv("SURFSENSE_LOCAL_OWNER_GITHUB_ID", str(OWNER))
    get_settings.cache_clear()
    app = FastAPI()
    app.include_router(router)
    with TestClient(app) as client:
        yield client
    get_settings.cache_clear()


def send(client, operation, store="study-edits", **over):
    """The server's answer to one sealed operation."""
    body = sealed(operation, store=store, **over)
    return client.post("/sync/study/operations", json=body)


def records(client, **query):
    """What a device reads back."""
    return client.get("/sync/study/records", params=query)


def test_a_device_reads_and_edits_study_records(client):
    """An edit is kept once, and every device then reads it."""
    make = change(record="g1", to=GOAL)
    first = send(client, make)
    assert (first.status_code, first.json()["outcome"]) == (200, "applied")
    assert first.headers["cache-control"] == "private, no-store"
    assert send(client, make).json() == first.json()
    rename = change(record="g1", base=1, was={"title": "Java"}, to={"title": "Java 21"})
    assert send(client, rename).json()["outcome"] == "applied"
    late = change(record="g1", base=1, was={"title": "Java"}, to={"title": "Kotlin"})
    assert send(client, late).json()["outcome"] == "conflict"
    seen = records(client).json()
    assert [record["fields"] for record in seen["records"]] == [
        GOAL | {"title": "Java 21"}
    ]
    assert (
        records(client, after=seen["after"], history=seen["history"]).json()["records"]
        == []
    )


@pytest.mark.parametrize(
    "fields",
    [
        {"title": "no type"},
        GOAL | {"order": "first"},
        GOAL | {"colour": "red"},
        {"type": "note", "item": "g1"},
        QUESTION | {"day": "tomorrow"},
        QUESTION | {"tags": "Hard"},
        {"type": "expense", "amount": 5},
    ],
)
def test_only_study_records_are_kept(client, fields):
    """Refused for good, without quoting it, and no receipt stays."""
    answer = send(client, change(record="n1", to=fields))
    assert answer.status_code == 422
    assert not any(str(value) in answer.text for value in fields.values())
    assert records(client).json()["records"] == []


def test_an_edit_may_not_break_a_record_either(client):
    """Nor may a restore. A deletion needs no form."""
    send(client, change(record="n1", to=NOTE))
    broken = change(record="n1", base=1, was={"text": NOTE["text"]}, to={"text": None})
    assert send(client, broken).status_code == 422
    assert records(client).json()["records"][0]["fields"] == NOTE
    gone = send(client, change("delete", record="n1", base=1, was=NOTE)).json()
    assert gone["outcome"] == "applied"
    empty = change("restore", record="n1", base=2)
    assert send(client, empty).status_code == 422


def test_an_edit_sealed_for_the_rehearsal_is_not_a_study_edit(client):
    """The store's name is part of the seal."""
    answer = send(client, change(record="g1", to=GOAL), store="rehearsal-edits")
    assert answer.status_code == 403


def test_another_accounts_store_is_another_store(client):
    """Nothing is mixed, and nothing of it is shown."""
    with study_store(2002) as store:
        store.record("g1")
    assert records(client).status_code == 412
    assert send(client, change(record="g1", to=GOAL)).status_code == 412


def test_a_database_that_is_away_is_asked_again_later(client, monkeypatch):
    """503 keeps the edit on the device. It says nothing about the server."""
    monkeypatch.setenv("PGHOST", "/tmp/study-nobody-here")
    answer = records(client)
    assert answer.status_code == 503
    assert "nobody" not in answer.text


def test_it_does_not_exist_without_an_owner_or_a_database(client, monkeypatch):
    """The desktop app and other installs have neither."""
    monkeypatch.delenv("PGHOST")
    assert records(client).status_code == 404
    monkeypatch.setenv("PGHOST", "unused")
    monkeypatch.delenv("SURFSENSE_LOCAL_OWNER_GITHUB_ID")
    get_settings.cache_clear()
    assert records(client).status_code == 404


def test_nothing_private_is_readable_in_the_database(client):
    """Contents are sealed with the install's secret, as in the import."""
    send(client, change(record="n1", to=NOTE))
    with psycopg.connect() as connection:
        rows = connection.execute("SELECT fields FROM study.records").fetchall()
    assert len(rows) == 1
    assert b"invented private" not in rows[0][0]


def test_a_question_keeps_what_its_page_shows(client):
    """Labels, a day and minutes come back as they were sent."""
    asked = QUESTION | {"tags": ["Hard"], "day": "2030-01-31", "minutes": 25}
    assert send(client, change(record="q1", to=asked)).status_code == 200
    assert records(client).json()["records"][0]["fields"] == asked
