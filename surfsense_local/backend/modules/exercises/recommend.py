"""Picks exercises for a wish. The same words always give the same answer."""

from dataclasses import dataclass

from modules.exercises.catalogue import Exercise
from modules.exercises.wish import Wish, singular


@dataclass(frozen=True)
class Recommendation:
    exercises: list[Exercise]
    # Words of the wish that played no part, so the person is told.
    unused: list[str]


def recommend(exercises: list[Exercise], wish: Wish) -> Recommendation:
    if wish.injury:
        # Muscle shares say nothing about what is safe for someone who is hurt.
        return Recommendation([], [])
    named = [word for word in wish.words if any(word in _names(e) for e in exercises)]
    unused = [word for word in wish.words if word not in named]
    if not (wish.muscles or wish.kind or named):
        said_with_what = wish.equipment is not None
        fitting = [e for e in exercises if _usable(e, wish) and e.kind == "strength"]
        return Recommendation(
            _varied(fitting, wish.count) if said_with_what else [], unused
        )

    usable = [e for e in exercises if _usable(e, wish)]
    if named and (
        same := [e for e in usable if all(word in _names(e) for word in wish.phrase)]
    ):
        # The fewer other words, the closer it is to what they named.
        same.sort(key=lambda e: len(_names(e)))
        return Recommendation(_varied(same, wish.count), [])
    fitting = [e for e in usable if all(word in _names(e) for word in named)]
    if not named:
        # Mobility checks and sprints also use a muscle, but are not what "legs" means.
        fitting = [
            e
            for e in fitting
            if e.kind == (wish.kind or "strength") and not _names(e) & {"test", "range"}
        ]
    elif wish.kind:
        fitting = [e for e in fitting if e.kind == wish.kind]
    if not wish.muscles:
        return Recommendation(_varied(fitting, wish.count), unused)
    return Recommendation(_by_muscle(fitting, wish), unused)


def _names(exercise: Exercise) -> set[str]:
    words = f"{exercise.name} {exercise.id}".lower().replace("-", " ").split()
    return {singular(word) for word in words}


def _usable(exercise: Exercise, wish: Wish) -> bool:
    needed = set(exercise.equipment)
    if needed & set(wish.without):
        return False
    if wish.equipment is None:
        return True
    if not wish.equipment:
        return not needed
    # Dumbbells usually come with a bench to use them on, unless they said "only".
    had = set(wish.equipment) | (set() if wish.only else {"bench"})
    return bool(needed & set(wish.equipment)) and needed <= had


def _by_muscle(exercises: list[Exercise], wish: Wish) -> list[Exercise]:
    """Each muscle in turn gets the exercise that works it hardest."""
    chosen: list[Exercise] = []
    pools = [
        _varied(
            # Stable: among equals the source's order stays, which starts with the basics.
            sorted(
                (e for e in exercises if e.share(muscle) >= 0.5),
                key=lambda e: -e.share(muscle),
            ),
            len(exercises),
        )
        for muscle in wish.muscles
    ]
    while any(pools) and len(chosen) < wish.count:
        for pool in pools:
            while pool and pool[0] in chosen:
                pool.pop(0)
            if pool and len(chosen) < wish.count:
                chosen.append(pool.pop(0))
    return chosen


def _varied(exercises: list[Exercise], count: int) -> list[Exercise]:
    """One of each movement first, then the seconds, so five picks are not five presses."""
    seen: dict[tuple[str, tuple[str, ...]], int] = {}
    turns: list[int] = []
    for exercise in exercises:
        movement = (exercise.family, tuple(exercise.equipment))
        turns.append(seen.get(movement, 0))
        seen[movement] = turns[-1] + 1
    order = sorted(range(len(exercises)), key=lambda at: turns[at])
    return [exercises[at] for at in order][:count]
