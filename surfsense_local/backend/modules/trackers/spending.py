"""Expense Filer a4b446c: spending from my account, including cash offsets."""

import re
from datetime import date
from decimal import Decimal

EXCLUDED = {
    "Self transfer",
    "Settle up",
    "Card bill payment",
    "Card credit",
    "Investments",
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
    if re.search(
        r"cred\.?club|cred club|credit card (bill|payment)|cc payment|billdesk.*card|autopay.*card",
        text,
    ):
        return "Card bill payment"
    if re.search(
        r"paytm ?money|groww|zerodha|upstox|kuvera|mutual fund|indian clearing|\bnach(?![a-z])|\bsip(?![a-z])|camsonline|kfintech|coin by",
        text,
    ):
        return "Investments"
    if re.search(r"\batm(?![a-z])|wdl", text):
        return "Cash withdrawal"
    return "Other"


def spending(documents, today: date):
    docs = {d["path"]: d["data"] for d in documents}
    if len(docs) != len(documents):
        raise ValueError
    month = today.isoformat()[:7]
    rows = [r for k, v in docs.items() if k.startswith("months/") for r in v["rows"]]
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
    counted = [
        r["paise"]
        for r in current
        if r["d"] == "D"
        and r.get("by") != "Her"
        and r["category"] not in EXCLUDED
        and r["paise"]
    ]
    total = sum(counted)
    if total > 2**53 - 1:
        raise ValueError
    return {"spent": total if current else None, "purchases": len(counted)}
