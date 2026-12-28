"""Study Sprint: progress, and the next question by one fixed rule."""

from datetime import date

from modules.personal_intelligence.facts import Fact, Question, Topic, fact


def study_facts(values: dict, today: date) -> list[Fact]:
    completed = values["completed"]
    total = values.get("total")
    topics = values.get("topics")
    known = completed is not None and total is not None and topics is not None
    pending = [
        (topic, item)
        for topic in topics or []
        for item in topic["items"]
        if not item["completed"]
    ]
    must_do = sum(item["mustDo"] for _, item in pending)
    return [
        fact("study_completed", "questions", completed, today),
        fact("study_total", "questions", total, today),
        fact("study_remaining", "questions", len(pending) if known else None, today),
        fact(
            "study_percent",
            "percent",
            100 * completed / total if known else None,
            today,
        ),
        fact("study_must_do_left", "questions", must_do if known else None, today),
        fact(
            "study_topics",
            "questions",
            tuple(
                Topic(name=t["name"], completed=t["completed"], total=len(t["items"]))
                for t in topics
            )
            if known
            else None,
            today,
        ),
        fact("study_next", "questions", _next(pending), today),
    ]


def _next(pending) -> Question | None:
    """The Study page's rule: must-do, then a topic already begun, then source order."""

    def rank(entry):
        topic, item = entry
        return 0 if item["mustDo"] else 1 if topic["completed"] else 2

    if not pending:
        return None
    topic, item = min(pending, key=rank)
    return Question(
        title=item["title"],
        topic=topic["name"],
        difficulty=item["difficulty"],
        must_do=item["mustDo"],
    )
