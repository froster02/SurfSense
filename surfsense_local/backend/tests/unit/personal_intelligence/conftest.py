"""One install with four connected, invented accounts, and a record of every request."""

from datetime import datetime
from secrets import token_hex
from time import time

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from api.main import egress_denied
from modules.egress import service
from modules.egress.models import EgressDestination
from modules.personal_intelligence import current_facts
from modules.personal_intelligence.routes import router
from modules.trackers import accounts, reading, routes
from modules.trackers.sync import IST, origin
from shared.db import create_session_factory
from tests.unit.trackers.synthetic_sources import ACCOUNTS, client

SETTINGS = "/trackers/intelligence/settings"
FACTS = "/trackers/intelligence/facts/"


class Install:
    """The app's own routes, driven as the interface drives them."""

    def __init__(self, factory):
        """Connect all four sources; nothing is allowed yet."""
        self.now = datetime(2026, 12, 26, 14, 30, tzinfo=IST)
        self.asked: list[str] = []
        self.replies: dict[str, object] = {}
        self.meanwhile = None
        self.factory = factory
        for name in ACCOUNTS:
            self.connect(name)
            self.network(name, True)
        app = FastAPI()
        app.include_router(router)
        app.include_router(routes.router)
        app.add_exception_handler(service.EgressDeniedError, egress_denied)
        app.state.session_factory = factory
        app.dependency_overrides[reading.network] = self._sources
        self.api = TestClient(app)

    def _sources(self):
        invented = client(self.now.date())

        def serve(request):
            self.asked.append(request.url.path)
            if self.meanwhile:
                self.meanwhile()
            for ending, answer in self.replies.items():
                if request.url.path.endswith(ending):
                    if isinstance(answer, Exception):
                        raise answer
                    if isinstance(answer, httpx.Response):
                        return answer
                    return httpx.Response(200, json=answer)
            return invented.send(
                invented.build_request(
                    request.method,
                    request.url,
                    content=request.content,
                )
            )

        return httpx.Client(transport=httpx.MockTransport(serve))

    def connect(self, name, **changes):
        """Connect an account, or another one in its place."""
        account = {**ACCOUNTS[name], "expires": time() + 3600, "refresh": "synthetic"}
        account = {**account, "connection": token_hex(8), **changes}
        accounts.save(name, account)
        return account["connection"]

    def network(self, name, on):
        """Change network access to the source's host."""
        with self.factory.begin() as session:
            host = service.host_destination(origin(name, ACCOUNTS[name]))
            service.set_enabled(session, host, on)

    def settings(self):
        """Return what the settings page is told."""
        return self.api.get(SETTINGS).json()

    def turn(self, on):
        """Use the main switch."""
        return self.api.put(SETTINGS, json={"enabled": on})

    def allow(self, name, on=True, connection=None):
        """Use one tracker's switch, for the account the page last showed."""
        body: dict = {"allowed": on}
        if on:
            shown = connection or self.settings()["sources"][name]["connection"]
            body["connection"] = shown
        return self.api.put(f"{SETTINGS}/{name}", json=body)

    def facts(self, name):
        """Ask for the facts of one source."""
        return self.api.get(FACTS + name)


@pytest.fixture
def install(tmp_path, monkeypatch):
    """A fresh install at a fixed instant that a test can move."""
    from shared.config import get_storage_settings

    monkeypatch.setattr(get_storage_settings(), "data_dir", tmp_path)
    monkeypatch.setenv("SURFSENSE_LOCAL_SECRET", "synthetic-only")
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    EgressDestination.__table__.create(engine)
    made = Install(create_session_factory(engine))

    class Clock(datetime):
        """The backend's clock."""

        @classmethod
        def now(cls, tz=None):
            """Return the instant the test set."""
            return made.now.astimezone(tz)

    monkeypatch.setattr(reading, "datetime", Clock)
    monkeypatch.setattr(current_facts, "datetime", Clock)
    return made
