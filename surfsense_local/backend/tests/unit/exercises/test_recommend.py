"""What a person's own words bring back from the real catalogue."""

import pytest

from modules.exercises.catalogue import catalogue
from modules.exercises.recommend import recommend
from modules.exercises.wish import read_wish

pytestmark = pytest.mark.unit


def answer(ask: str):
    """The recommendation for these words."""
    return recommend(catalogue().exercises, read_wish(ask))


def ids(ask: str) -> list[str]:
    """Only which exercises, in order."""
    return [exercise.id for exercise in answer(ask).exercises]


def test_the_catalogue_is_whole():
    """All 680, each named once, with the commit its files come from."""
    known = catalogue()
    assert len({exercise.id for exercise in known.exercises}) == 680
    assert len(known.commit) == 40


def test_the_same_words_give_the_same_answer():
    """Nothing is drawn by lot, so an answer can be trusted and repeated."""
    assert ids("push day") == ids("push day")


@pytest.mark.parametrize(
    ("ask", "muscles"),
    [
        ("chest", {"Chest"}),
        ("Upper back please", {"Upper Back"}),
        ("biceps and triceps", {"Biceps", "Triceps"}),
        ("6 exercises for my glutes", {"Glutes"}),
    ],
)
def test_every_pick_works_an_asked_muscle_hard(ask, muscles):
    """At least half as hard as the muscle it works most."""
    found = answer(ask).exercises
    assert found
    for exercise in found:
        assert max(exercise.share(muscle) for muscle in muscles) >= 0.5
        assert exercise.kind == "strength"


def test_a_group_gets_something_for_each_part():
    """Legs are not five squats."""
    found = answer("5 leg exercises").exercises
    for muscle in ("Quads", "Hamstrings", "Glutes", "Calves"):
        assert any(exercise.share(muscle) >= 0.8 for exercise in found)


@pytest.mark.parametrize(
    ("ask", "count"),
    [
        ("chest", 5),
        ("give me 3 chest exercises", 3),
        ("99 chest exercises", 12),
        ("20 minutes of chest exercises", 5),
        ("chest, 3 sets, 10 reps", 5),
    ],
)
def test_the_number_asked_for(ask, count):
    """Minutes, sets and repetitions are not a number of exercises."""
    assert len(ids(ask)) == count


def test_only_what_the_person_has():
    """A bench goes with dumbbells unless they said that dumbbells are all."""
    with_bench = answer("12 chest exercises with dumbbells").exercises
    assert {tuple(e.equipment) for e in with_bench} == {
        ("dumbbell",),
        ("bench", "dumbbell"),
    }
    only = answer("12 chest exercises, dumbbells only").exercises
    assert {tuple(e.equipment) for e in only} == {("dumbbell",)}


@pytest.mark.parametrize(
    "ask", ["legs at home", "legs, no equipment", "bodyweight legs"]
)
def test_nothing_at_hand_means_nothing_needed(ask):
    """Not even a box or a bar the source draws without naming it."""
    found = answer(ask).exercises
    assert found
    assert all(exercise.equipment == [] for exercise in found)


def test_what_was_ruled_out_stays_out():
    """A Smith machine is a machine too, and what follows "or" is ruled out as well."""
    for ask in (
        "12 chest exercises without machines or cables",
        "12 chest exercises, no cables and no machines",
        "12 chest exercises with no barbell or machines or a cable",
    ):
        found = answer(ask).exercises
        assert found
        for exercise in found:
            assert not {"machine", "smith machine", "cable"} & set(exercise.equipment)


def test_what_is_wanted_after_something_ruled_out_is_still_wanted():
    """Only a list goes on being ruled out."""
    wish = read_wish("chest, no barbell, dumbbells only")
    assert (wish.equipment, wish.without) == (["dumbbell"], ["barbell"])


@pytest.mark.parametrize(
    ("ask", "first"),
    [
        ("barbell squat", "barbell-squat"),
        ("bench press", "barbell-bench-press"),
        ("leg press", "machine-leg-press"),
        ("deadlifts", "barbell-deadlift"),
        ("pull-ups", "pull-ups"),
        ("push ups", "push-up"),
    ],
)
def test_a_movement_is_found_by_its_name(ask, first):
    """Also where the name holds a muscle or a piece of equipment."""
    assert ids(ask)[0] == first


@pytest.mark.parametrize(
    "ask",
    [
        "legs but my knee hurts",
        "back pain",
        "chest after surgery",
        "injured wrist",
        "leg exercises, my knee is sore",
        "legs, I have a bad knee",
        "back pains, leg day",
        "shoulder exercises with tendonitis",
        "chest, muscle strain",
        "legs after a fracture",
        "back exercises with sciatica",
        "core with a bulging disc",
        "postpartum core",
        "cardio with a heart condition",
    ],
)
def test_an_injury_gets_no_exercises(ask):
    """How hard a muscle works says nothing about what is safe."""
    assert read_wish(ask).injury
    assert ids(ask) == []


def test_no_exercise_is_named_like_an_injury():
    """Its own name would then bring nothing back."""
    named = [e.name for e in catalogue().exercises if read_wish(e.name).injury]
    assert named == []


def test_words_that_were_not_understood_are_named():
    """The person must see that a part of their wish was not met."""
    assert answer("something fun").exercises == []
    assert answer("something fun").unused == ["something", "fun"]
    partly = answer("chest like Batman")
    assert partly.exercises
    assert "batman" in partly.unused


def test_stretching_and_cardio_are_kinds_of_their_own():
    """Asked for as such, and never mixed into a strength answer."""
    assert {e.kind for e in answer("hamstring stretch").exercises} == {"mobility"}
    assert {e.kind for e in answer("cardio").exercises} == {"cardio"}
