"""Exercises for what the person asks, and the files that show them in 3D."""

from collections.abc import Iterator
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from api.dependencies import SessionDep
from modules.egress import service as egress
from modules.exercises.catalogue import Exercise, catalogue
from modules.exercises.clips import (
    HOST,
    ClipUnavailableError,
    fetch,
    kept_file,
    missing_files,
)
from modules.exercises.recommend import recommend
from modules.exercises.wish import read_wish

router = APIRouter(prefix="/exercises", tags=["exercises"])


def network() -> Iterator[httpx.Client]:
    with httpx.Client(timeout=20, follow_redirects=False) as client:
        yield client


Network = Annotated[httpx.Client, Depends(network)]


class Ask(BaseModel):
    ask: Annotated[str, Field(min_length=1, max_length=300)]


class Recommended(BaseModel):
    exercises: list[Exercise]
    # Pain or an injury was mentioned, which this list cannot judge.
    injury: bool
    unused: list[str]


class Show(BaseModel):
    sex: Literal["male", "female"]


# A body, not a query: what someone types about themselves stays out of access logs.
@router.post("/recommendations")
def recommendations(wanted: Ask) -> Recommended:
    wish = read_wish(wanted.ask)
    found = recommend(catalogue().exercises, wish)
    return Recommended(
        exercises=found.exercises, injury=wish.injury, unused=found.unused
    )


@router.post("/{exercise_id}/clip", status_code=204)
def prepare_clip(
    exercise_id: str, show: Show, session: SessionDep, client: Network
) -> None:
    """Fetches what is missing to show it. Asks nobody when all of it is here."""
    if catalogue().find(exercise_id) is None:
        raise HTTPException(404)
    try:
        # The clip first, then what it names.
        for _ in range(2):
            if missing := missing_files(exercise_id, show.sex):
                refused = egress.refused_named_host(session, f"https://{HOST}")
                # Keeps the row Settings lists, and never holds the database's
                # lock during a download.
                session.commit()
                if refused:
                    refused.purpose = "exercise_clip"
                    raise refused
                fetch(client, missing)
    except ClipUnavailableError as error:
        raise HTTPException(
            502,
            {
                "code": "exercise_clip_unavailable",
                "message": "the 3D view could not be downloaded",
            },
        ) from error


@router.get("/files/{folder}/{name}")
def clip_file(folder: str, name: str) -> FileResponse:
    path = kept_file(f"{folder}/{name}")
    if path is None:
        raise HTTPException(404)
    return FileResponse(
        path, headers={"Cache-Control": "private, max-age=31536000, immutable"}
    )
