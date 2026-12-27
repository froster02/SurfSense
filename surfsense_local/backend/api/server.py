import logging

import uvicorn

from api.config import get_settings
from api.main import create_app


def _omit_oauth_callback(record: logging.LogRecord) -> bool:
    # Uvicorn includes query strings even when sign-in fails.
    return "/oauth/finish" not in record.getMessage()


def serve() -> None:
    """Run the API in the foreground; Electron supervises it as a sidecar."""
    settings = get_settings()
    logging.getLogger("uvicorn.access").addFilter(_omit_oauth_callback)
    uvicorn.run(create_app(), host=settings.host, port=settings.port)
