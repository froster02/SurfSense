import re
from datetime import date, datetime, timedelta, timezone
from typing import Literal

import httpx

from modules.trackers.spending import spending

Tracker = Literal["study", "leetcode", "health", "expenses"]
IST = timezone(timedelta(hours=5, minutes=30))
GYM_TYPES = {"Strength", "Cardio", "Mobility", "Mixed"}


def origin(tracker: Tracker, account: dict) -> str:
    if tracker == "leetcode":
        return "https://leetcodeagain.vercel.app"
    if not re.fullmatch("[a-z0-9]{20}", account["project"]):
        raise ValueError
    return f"https://{account['project']}.supabase.co"


def rest_headers(account: dict) -> dict[str, str]:
    # Name the schema: PostgREST defaults to the first exposed one, not public.
    return {
        "apikey": account["key"],
        "Authorization": "Bearer " + account["access"],
        "Accept-Profile": "public",
        "Content-Profile": "public",
    }


def _health_summary(data, monday, today):
    steps = None
    for row in data["points"]:
        if row["day"] == today.isoformat() and row["type"] == "steps":
            steps = row["payload"]["value"]
            if steps is not None and (type(steps) is not int or steps < 0):
                raise ValueError
    minutes = sessions = 0
    gym = []
    for answer in data["answers"]:
        if monday <= date.fromisoformat(answer["day"]) <= today:
            daily = 0
            for workout in (answer["check_in"] or {}).get("gym", []):
                duration = workout["minutes"]
                if type(duration) is not int or duration < 1 or daily + duration > 1440:
                    raise ValueError
                daily += duration
                sessions += 1
                # Unknown kinds from older clients show as "Other", not as an error.
                kind = workout.get("type")
                gym.append(
                    {
                        "day": answer["day"],
                        "type": kind if kind in GYM_TYPES else "Other",
                        "minutes": duration,
                    }
                )
            minutes += daily
    return {
        "steps": steps,
        "sessions": sessions,
        "minutes": minutes or None,
        "gym": gym,
    }


def read(
    client: httpx.Client,
    tracker: Tracker,
    account: dict,
    today: date,
    *,
    include_details: bool = False,
) -> dict:
    base = origin(tracker, account)
    if tracker == "leetcode":
        response = client.get(
            base + "/api/reviews", headers={"x-api-key": account["key"]}
        )
        rows = response.raise_for_status().json()["reviews"]
        seen = set()
        queue = []
        reviews = due = mastered = 0
        for row in rows:
            slug = row["titleSlug"]
            if not slug or slug in seen or not isinstance(row["mastered"], bool):
                raise ValueError
            seen.add(slug)
            # The source keeps a friend's problems out of the owner's numbers.
            if row.get("owner") == "friend":
                continue
            reviews += 1
            if row["mastered"]:
                mastered += 1
            else:
                timestamp = datetime.fromisoformat(row["nextReviewAt"])
                if timestamp.tzinfo is None:
                    raise ValueError
                day = timestamp.astimezone(IST).date()
                if day > today:
                    continue
                due += 1
                if include_details:
                    title = row["problemName"]
                    if (
                        not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug)
                        or not isinstance(title, str)
                        or not title.strip()
                    ):
                        raise ValueError
                    item = {"slug": slug, "title": title, "dueDate": day.isoformat()}
                    queue.append((timestamp, slug, item))
        summary: dict[str, int | list[dict[str, str]] | None] = {
            "reviews": reviews,
            "due": due,
            "mastered": mastered,
        }
        if include_details:
            summary["queue"] = [item for _, _, item in sorted(queue)]
        return summary
    headers = rest_headers(account)
    if tracker == "study":
        rows = (
            client.get(
                base + "/rest/v1/user_progress",
                headers=headers,
                params={"page": "eq.dossier", "select": "data"},
            )
            .raise_for_status()
            .json()
        )
        if rows == []:
            return {"completed": None}
        if len(rows) != 1 or not all(
            k.isdigit() and type(v) is int and v == 1
            for k, v in rows[0]["data"].items()
        ):
            raise ValueError
        if include_details:
            from modules.trackers.study import dossier

            return dossier(rows[0]["data"])
        return {"completed": len(rows[0]["data"])}
    if tracker == "health":
        monday = today - timedelta(days=today.weekday())
        start = today - timedelta(days=6) if include_details else monday
        data = (
            client.post(
                base + "/rest/v1/rpc/health_load",
                headers=headers,
                json={"p_from": start.isoformat()},
            )
            .raise_for_status()
            .json()
        )
        values = _health_summary(data, monday, today)
        if include_details:
            from modules.trackers.sleep import history

            values.update(history(data, today))
        return values
    if tracker != "expenses":
        raise ValueError
    documents = []
    for _ in range(100):
        params = {
            "select": "path,data",
            "order": "path.asc",
            "limit": "500",
            "or": "(path.like.months/*,path.like.hand/*,path.like.marks/*,path.like.rules/*,path.eq.settings/prefs)",
        }
        if documents:
            params["path"] = "gt." + documents[-1]["path"]
        response = client.get(
            base + "/rest/v1/docs",
            headers={**headers, "Prefer": "count=exact"},
            params=params,
        ).raise_for_status()
        page = response.json()
        if not isinstance(page, list):
            raise ValueError
        documents.extend(page)
        total = response.headers.get("content-range", "").split("/")[-1]
        if total.isdigit() and int(total) != len(page) and page:
            continue
        if len(page) == 500 and not total.isdigit():
            continue
        return spending(documents, today, include_details=include_details)
    raise ValueError
