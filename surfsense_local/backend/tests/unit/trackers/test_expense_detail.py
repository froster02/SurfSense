from datetime import date

import httpx
import pytest

from modules.trackers.sync import read

pytestmark = pytest.mark.unit


def details(docs):
    """Exercise the source adapter with a synthetic PostgREST page."""

    def serve(req):
        assert req.headers["Accept-Profile"] == "public"
        assert req.url.path == "/rest/v1/docs"
        return httpx.Response(200, json=docs)

    with httpx.Client(transport=httpx.MockTransport(serve)) as client:
        return read(
            client,
            "expenses",
            {"project": "a" * 20, "access": "synthetic", "key": "synthetic"},
            date(2026, 1, 17),
            include_details=True,
        )


def test_account_spend_reconciles_across_months():
    """Cash offsets count once, even across a year boundary."""

    def row(i, amount, cat="Groceries", day="2026-01-03", **extra):
        return {
            "date": day,
            "id": i,
            "mer": "Private merchant",
            "a": amount,
            "d": "D",
            "cat": cat,
            "ts": 1,
            **extra,
        }

    docs = [
        {
            "path": "months/2025-12",
            "data": {"rows": [row("a", 100, "Cash withdrawal", "2025-12-30")]},
        },
        {
            "path": "months/2026-01",
            "data": {
                "rows": [
                    row("b", 2.01),
                    row("c", 7.5, "Investments"),
                    row("d", 35, d="C"),
                    row("e", 3, "Other", mer="Swiggy"),
                    row("f", 12, "Card bill payment"),
                    row("g", 20, "Self transfer"),
                    row("h", 5, "Settle up"),
                    row("i", 8.02, "Shopping", "2026-01-15"),
                ]
            },
        },
        {"path": "hand/j", "data": row("j", 40)},
        {"path": "hand/k", "data": row("k", 10, by="Her")},
        {"path": "marks/b", "data": {"cat": "Travel", "note": "Private note"}},
    ]
    result = details(docs)
    assert result["spent"] == 5303 and result["purchases"] == 4
    assert result["categories"] == {
        "Travel": 201,
        "Food delivery": 300,
        "Groceries": 4000,
        "Shopping": 802,
    }
    assert result["daily"] == {"2026-01-03": 4501, "2026-01-15": 802}
    assert result["weekly"] == {"2025-12-29": 4501, "2026-01-12": 802}
    assert result["monthly"] == {"2025-12": 6000, "2026-01": 5303}
    assert "Private" not in str(result)


def test_missing_month_and_zero_are_distinct():
    """Do not manufacture spending for a missing month."""
    assert details([])["spent"] is None
    assert details([])["monthly"] == {}
    row = {"id": "x", "date": "2026-01-04", "cat": "Investments", "a": 1, "d": "D"}
    docs = [{"path": "months/2026-01", "data": {"rows": [row]}}]
    assert details(docs)["monthly"] == {"2026-01": 0}
    row["a"] = 0.001
    with pytest.raises(ValueError):
        details(docs)


def test_categories_keep_every_label_the_source_has():
    """A debit can be filed under any source label; anything else stays private."""

    def row(i, amount, cat):
        return {"id": i, "date": "2026-01-04", "cat": cat, "a": amount, "d": "D"}

    rows = [
        row("a", 1, "Cashback & refunds"),
        row("b", 2, "Received from people"),
        row("c", 3, "Private label"),
    ]
    result = details([{"path": "months/2026-01", "data": {"rows": rows}}])
    assert result["categories"] == {
        "Cashback & refunds": 100,
        "Received from people": 200,
        "Other": 300,
    }
    assert result["spent"] == 600


def test_summary_uses_the_source_rule_order():
    """An ATM inside a hotel is a hotel in Expense Filer, so cash is not taken off it."""
    row = {"date": "2026-01-04", "a": 50, "d": "D", "ts": 1}
    docs = [
        {
            "path": "months/2026-01",
            "data": {"rows": [{**row, "id": "a", "cat": "Other", "mer": "Zostel ATM"}]},
        },
        {"path": "hand/b", "data": {**row, "cat": "Groceries", "a": 20}},
    ]
    result = details(docs)
    assert result["spent"] == 7000
    assert result["categories"] == {"Travel": 5000, "Groceries": 2000}
