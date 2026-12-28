"""LeetcodeAgain: the owner's reviews in the source's own order and schedule."""

from datetime import date

from modules.personal_intelligence.facts import Fact, Review, fact


def leetcode_facts(values: dict, today: date) -> list[Fact]:
    queue = tuple(
        Review(slug=row["slug"], title=row["title"], due=row["dueDate"])
        for row in values["queue"]
    )
    overdue = sum(review.due < today for review in queue)
    oldest = min((review.due for review in queue), default=None)
    return [
        fact("reviews_total", "problems", values["reviews"], today),
        fact("reviews_mastered", "problems", values["mastered"], today),
        fact("reviews_due", "problems", values["due"], today),
        fact("reviews_overdue", "problems", overdue, today),
        fact("reviews_oldest_due", "date", oldest, today, quality="recorded"),
        # Whole and in order, so the first three are the three to do first.
        fact("reviews_queue", "problems", queue, today),
    ]
