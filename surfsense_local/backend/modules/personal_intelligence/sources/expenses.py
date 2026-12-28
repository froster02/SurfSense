"""Expense Filer's own totals and categories, in whole paise. Never a payee."""

from datetime import date, timedelta

from modules.personal_intelligence.facts import Category, Fact, Month, fact


def expense_facts(values: dict, today: date) -> list[Fact]:
    first = today.replace(day=1)
    spent = values["spent"]
    # The source has no row for this month, so its counts are not zeros either.
    known = spent is not None
    categories = tuple(
        Category(label=label, paise=paise)
        for label, paise in sorted(
            values["categories"].items(), key=lambda row: (-row[1], row[0])
        )
    )
    months = {
        date.fromisoformat(month + "-01"): paise
        for month, paise in sorted(values["monthly"].items())
    }
    last = (first - timedelta(days=1)).replace(day=1)
    before = (last - timedelta(days=1)).replace(day=1)
    compared = last in months and before in months
    purchases = values["purchases"] if known else None
    return [
        fact("spent_month", "paise", spent, first, today),
        fact("purchases_month", "purchases", purchases, first, today),
        fact("spent_categories", "paise", categories if known else None, first, today),
        fact(
            "spent_top_category",
            "paise",
            categories[0] if categories else None,
            first,
            today,
        ),
        fact(
            "spent_history",
            "paise",
            tuple(Month(first=month, paise=paise) for month, paise in months.items())
            or None,
            min(months, default=first),
            today,
        ),
        # The two last months that are over; this one is not.
        fact(
            "spent_change",
            "paise",
            months[last] - months[before] if compared else None,
            before,
            first - timedelta(days=1),
        ),
    ]
