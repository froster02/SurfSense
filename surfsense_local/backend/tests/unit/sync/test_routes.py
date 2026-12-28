import base64
import json
import os
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.config import get_settings
from modules.sync.ledger import Ledger
from modules.sync.routes import ledger, router
from shared.secrets import derived_key

pytestmark = pytest.mark.unit

OWNER = 1001
PHONE = "phone-0123456789abcdef"
SECRET_WORDS = "invented private words 7f3a"  # pragma: allowlist secret


@pytest.fixture
def path(tmp_path):
    """The rehearsal's own file, not made yet."""
    return tmp_path / "sync" / "rehearsal.db"


@pytest.fixture
def client(monkeypatch, path):
    """The real routes for one owner, on that file."""
    monkeypatch.setenv("SURFSENSE_LOCAL_OWNER_GITHUB_ID", str(OWNER))
    get_settings.cache_clear()
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[ledger] = lambda: Ledger(path)
    with TestClient(app) as client:
        yield client
    get_settings.cache_clear()


def change(kind="edit", record="r1", base=0, was=None, to=None, id=None) -> dict:
    """An operation as the device words it."""
    return {
        "id": id or str(uuid4()),
        "record": record,
        "kind": kind,
        "base": base,
        "was": was or {},
        "set": to or {},
    }


def sealed(operation, device=PHONE, owner=OWNER, store="rehearsal-edits", **over):
    """An operation as the device seals it, or as a stranger would."""
    key = derived_key(device, f"surfsense-device-key-github-{owner}")
    iv = os.urandom(12)
    place = json.dumps([owner, store, operation["id"]], separators=(",", ":"))
    data = AESGCM(key).encrypt(iv, json.dumps(operation).encode(), place.encode())
    return {
        "owner": owner,
        "device": device,
        "id": operation["id"],
        "iv": base64.b64encode(iv).decode(),
        "data": base64.b64encode(data).decode(),
    } | over


def send(client, operation, **over):
    """The server's answer to one sealed operation."""
    return client.post("/sync/rehearsal/operations", json=sealed(operation, **over))


def records(client, **query):
    """What a device reads back."""
    return client.get("/sync/rehearsal/records", params=query).json()


def test_the_key_is_the_one_the_access_service_gives(monkeypatch):
    """Python and Node derive the same key, or no edit would ever open."""
    # From headless/access/device-key.ts, for this secret, owner and device.
    monkeypatch.setenv("SURFSENSE_LOCAL_SECRET", "a" * 64)
    key = derived_key(PHONE, "surfsense-device-key-github-1001")
    assert base64.urlsafe_b64encode(key).decode().rstrip("=") == NODE_KEY


NODE_KEY = "193uRtgmtv46ijvhEXioGukJOzMBlHMoMuyn6EtUH3A"  # pragma: allowlist secret


def test_an_operation_sent_again_takes_effect_once(client):
    """A lost answer is given again and changes nothing."""
    make = change(to={"count": 1})
    first = send(client, make)
    assert first.json()["outcome"] == "applied"
    assert first.headers["cache-control"] == "private, no-store"
    send(client, change(base=1, was={"count": 1}, to={"count": 2}))
    # The answer to the first was lost, and it comes again after a later one.
    again = send(client, make).json()
    assert again["outcome"] == "applied"
    assert again["record"] == {
        "id": "r1",
        "version": 2,
        "deleted": False,
        "fields": {"count": 2},
    }
    assert records(client)["records"] == [again["record"]]


def test_the_same_operation_at_once_from_many_requests_takes_effect_once(client):
    """Two tabs may send the same edit in the same moment."""
    send(client, change(to={"n": 0}))
    edit = change(base=1, was={"n": 0}, to={"n": 1})
    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(lambda _: send(client, edit).json(), range(16)))
    assert {answer["outcome"] for answer in answers} == {"applied"}
    assert {answer["record"]["version"] for answer in answers} == {2}


def test_rival_edits_at_once_let_one_through_and_ask_about_the_rest(client):
    """Of devices racing for one field, none is overwritten in silence."""
    send(client, change(to={"n": 0}))
    rivals = [change(base=1, was={"n": 0}, to={"n": n}) for n in range(1, 9)]
    with ThreadPoolExecutor(8) as pool:
        outcomes = list(
            pool.map(lambda rival: send(client, rival).json()["outcome"], rivals)
        )
    assert sorted(outcomes) == ["applied"] + ["conflict"] * 7
    assert records(client)["records"][0]["version"] == 2


def test_a_conflict_is_final_for_its_number(client):
    """An operation the person was asked about never applies by itself later."""
    send(client, change(to={"n": 1}))
    late = change(base=0, to={"n": 5})
    assert send(client, late).json()["outcome"] == "conflict"
    # The record comes to fit, yet the person was already asked about it.
    send(client, change(base=1, was={"n": 1}, to={"n": None}))
    assert send(client, late).json()["outcome"] == "conflict"
    assert records(client)["records"][0]["fields"] == {"n": None}


def test_a_number_used_for_another_change_is_refused(client):
    """A number stands for one change only."""
    make = change(to={"n": 1})
    send(client, make)
    assert send(client, make | {"set": {"n": 2}}).status_code == 409
    assert records(client)["records"][0]["fields"] == {"n": 1}


def test_a_crash_before_the_commit_leaves_nothing(client, path):
    """A record without its receipt would be changed twice by the retry."""
    make = change(to={"n": 1})
    send(client, change(record="other", to={"n": 0}))
    with sqlite3.connect(path) as database:
        # Stops it after the record was written.
        database.execute(
            "CREATE TRIGGER stop BEFORE INSERT ON receipts "
            "BEGIN SELECT RAISE(ABORT, 'crash'); END"
        )
    with pytest.raises(sqlite3.IntegrityError):
        send(client, make)
    assert [record["id"] for record in records(client)["records"]] == ["other"]
    with sqlite3.connect(path) as database:
        database.execute("DROP TRIGGER stop")
    assert send(client, make).json()["record"]["version"] == 1


@pytest.mark.parametrize(
    "over",
    [
        {"owner": 2002},
        {"device": "laptop-0123456789abcdef"},
        {"store": "study-edits"},
        {"id": str(uuid4())},
    ],
    ids=["another owner", "another device", "another store", "another number"],
)
def test_only_the_owners_device_is_heard(client, over):
    """Nothing sealed for, or by, anyone else changes a record."""
    operation = change(to={"n": 1})
    # Sealed for the one, or said to be from it.
    body = sealed(operation, **over) if over.keys() & {"owner", "store"} else None
    body = body or sealed(operation) | over
    answer = client.post("/sync/rehearsal/operations", json=body)
    assert answer.status_code == 403
    assert records(client)["records"] == []


def test_a_malformed_operation_is_refused_without_quoting_it(client):
    """An error message must not carry private words."""
    answer = send(client, change(to={}) | {"was": {"words": SECRET_WORDS}})
    assert answer.status_code == 422
    assert SECRET_WORDS not in answer.text


def test_deletions_are_passed_on_and_changes_come_once(client):
    """A device reads on from where it stopped, deletions included."""
    send(client, change(to={"n": 1}))
    send(client, change(record="r2", to={"n": 2}))
    first = records(client)
    assert [record["id"] for record in first["records"]] == ["r1", "r2"]
    send(client, change("delete", base=1, was={"n": 1}))
    then = records(client, after=first["after"], history=first["history"])
    assert then["records"] == [
        {"id": "r1", "version": 2, "deleted": True, "fields": {}}
    ]
    last = records(client, after=then["after"], history=first["history"])
    assert last["records"] == []


def test_another_store_or_an_earlier_one_is_not_mixed_in(client):
    """A restored or replaced store is told from the one the device knows."""
    send(client, change(to={"n": 1}))
    assert client.get("/sync/rehearsal/records", params={"after": 5}).status_code == 412
    other = {"history": str(uuid4())}
    assert client.get("/sync/rehearsal/records", params=other).status_code == 412
    body = sealed(change(record="r2", to={"n": 2})) | other
    assert client.post("/sync/rehearsal/operations", json=body).status_code == 412


def test_nothing_readable_is_in_the_file(client, path):
    """The database, its log and its receipts hold no plain words."""
    send(client, change(to={"words": SECRET_WORDS}))
    for file in path.parent.iterdir():
        assert SECRET_WORDS.encode() not in file.read_bytes()


def test_it_does_not_exist_without_a_github_owner(client, monkeypatch):
    """Other installs have no such address."""
    monkeypatch.delenv("SURFSENSE_LOCAL_OWNER_GITHUB_ID")
    get_settings.cache_clear()
    assert client.get("/sync/rehearsal/records").status_code == 404
    assert send(client, change(to={"n": 1})).status_code == 404
