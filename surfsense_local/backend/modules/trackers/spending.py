"""Expense Filer a4b446c: spending from my account, including cash offsets."""

import re
from datetime import date, timedelta
from decimal import Decimal

from modules.trackers.merchant_categories import RULES

EXCLUDED = {
    "Self transfer",
    "Settle up",
    "Card bill payment",
    "Card credit",
    "Investments",
}
# Source labels for incoming money. The owner can still file a debit under one.
INCOME = {
    "Salary",
    "Received from people",
    "Cashback & refunds",
    "Interest & dividends",
    "Other income",
}


def category(row, docs):
    override = docs.get("marks/" + row["id"], {}).get("cat")
    if override:
        return override
    if row.get("hand"):
        return row["cat"]
    merchant = row.get("mer") or ""
    name = (
        re.sub(r"\s+", " ", re.sub(r"[\s\d]+$", "", merchant)).strip().upper()
        or "UNKNOWN"
    )
    rule = docs.get("rules/" + re.sub("[^A-Z0-9]+", "_", name)[:120], {})
    if rule.get("d") == row["d"]:
        return rule["cat"]
    if row.get("cat") != "Other":
        return row["cat"]
    text = (merchant + " " + (row.get("vpa") or "")).lower()
    owner = docs.get("settings/prefs", {}).get("selfName", "").strip().lower()
    if len(owner) >= 3 and owner in text:
        return "Self transfer"
    for label, pattern in RULES:
        if pattern.search(text):
            return label
    name = merchant.lower().strip()
    if re.match(r"^(mr|mrs|miss|ms)\b", name) or (
        re.fullmatch("[a-z .]+", name)
        and 2 <= len(name.split()) <= 4
        and not re.search(
            "@okbiz|@axisb|@hdfcbank|@icici|razorpay|payu|bharatpe",
            row.get("vpa") or "",
        )
    ):
        return "Sent to people"
    return "Other"


def spending(documents, today: date, *, include_details=False):
    docs = {d["path"]: d["data"] for d in documents}
    if len(docs) != len(documents):
        raise ValueError
    month = today.isoformat()[:7]
    rows = [
        r.copy() for k, v in docs.items() if k.startswith("months/") for r in v["rows"]
    ]
    rows.extend(
        dict(v, id=k[5:], hand=True) for k, v in docs.items() if k.startswith("hand/")
    )
    if len({r["id"] for r in rows}) != len(rows):
        raise ValueError
    withdrawals = []
    cash = []
    current = []
    for r in rows:
        r["when"] = date.fromisoformat(r["date"])
        amount = Decimal(str(r["a"])) * 100
        if (
            not amount.is_finite()
            or not 0 <= amount <= 10**14
            or amount != int(amount)
            or r["d"] not in ("C", "D")
        ):
            raise ValueError
        r["paise"] = int(amount)
        r["category"] = category(r, docs)
        if r["date"].startswith(month):
            current.append(r)
        if r["d"] == "D" and r.get("by") != "Her":
            if r.get("hand"):
                cash.append(r)
            elif r["category"] == "Cash withdrawal":
                withdrawals.append(r)
    withdrawals.sort(key=lambda r: r["ts"], reverse=True)
    for entry in sorted(cash, key=lambda r: r["ts"]):
        left = entry["paise"]
        for w in withdrawals:
            if not left:
                break
            if 0 <= (entry["when"] - w["when"]).days <= 31:
                used = min(left, w["paise"])
                left -= used
                w["paise"] -= used

    def counted(row):
        return (
            row["d"] == "D"
            and row.get("by") != "Her"
            and row["category"] not in EXCLUDED
            and row["paise"] > 0
        )

    purchases = [row for row in current if counted(row)]
    total = sum(row["paise"] for row in purchases)
    if total > 2**53 - 1:
        raise ValueError
    result = {"spent": total if current else None, "purchases": len(purchases)}
    if not include_details:
        return result

    # Only publish known labels, even for a malformed merchant override.
    labels = {label for label, _ in RULES} | INCOME | {"Sent to people", "Other"}
    categories = {}
    daily = {}
    weekly = {}
    for row in purchases:
        day = row["when"]
        monday = day - timedelta(days=day.weekday())
        label = row["category"] if row["category"] in labels else "Other"
        for bucket, key in [
            (categories, label),
            (daily, day.isoformat()),
            (weekly, monday.isoformat()),
        ]:
            bucket[key] = bucket.get(key, 0) + row["paise"]
    monthly = {}
    for row in rows:
        day = row["when"]
        age = (today.year - day.year) * 12 + today.month - day.month
        if 0 <= age < 6:
            key = day.isoformat()[:7]
            monthly[key] = monthly.get(key, 0) + (row["paise"] if counted(row) else 0)
            if monthly[key] > 2**53 - 1:
                raise ValueError
    return {
        **result,
        "categories": categories,
        "daily": daily,
        "weekly": weekly,
        "monthly": monthly,
    }
