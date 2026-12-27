"""Whether a source account is the owner's: by GitHub's permanent number, as the
source itself recorded it, never by an email or a name (ADR 0099)."""

import httpx

from api.config import get_settings
from modules.trackers.sync import Tracker, origin


class NotTheOwnerError(Exception):
    """Someone signed in to the source with another GitHub account."""


def prove(client: httpx.Client, tracker: Tracker, account: dict) -> dict:
    """The account with its proof, or unchanged where the setup names no owner."""
    owner = get_settings().owner_github_id
    if owner is None:
        return account
    user = (
        client.get(
            origin(tracker, account) + "/auth/v1/user",
            headers={
                "apikey": account["key"],
                "Authorization": "Bearer " + account["access"],
            },
        )
        .raise_for_status()
        .json()
    )
    # `identities` is the source's record of the sign-in. `user_metadata` is not
    # proof: the account's holder can write it.
    for identity in user["identities"] or []:
        if identity["provider"] == "github" and identity["id"] == str(owner):
            return {**account, "owner": {"github": owner, "user": user["id"]}}
    raise NotTheOwnerError


def proven(tracker: Tracker, account: dict) -> bool:
    """Whether it may be used. LeetcodeAgain's key names no account to check."""
    owner = get_settings().owner_github_id
    if owner is None or tracker == "leetcode":
        return True
    return account.get("owner", {}).get("github") == owner
