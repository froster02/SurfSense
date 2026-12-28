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


THREE = {"machine", "smith machine", "cable", "dumbbell"}


@pytest.mark.parametrize(
    ("ask", "without"),
    [
        ("chest without machines, cables or dumbbells", THREE),
        ("chest without machines, cables, or dumbbells", THREE),
        ("chest without machines, cables, dumbbells", THREE),
        ("chest without any machines, a cable and the dumbbells please", THREE),
        ("without machines, cables or dumbbells, chest", THREE),
        ("chest, no machines/cables & dumbbells", THREE),
        ("chest except machines, no cables, dumbbells", THREE),
        (
            "chest without a cable machine, barbell or bands",
            {"cable", "barbell", "band"},
        ),
    ],
)
def test_every_item_of_a_list_is_ruled_out(ask, without):
    """Commas go on with a list as "or" and "and" do."""
    wish = read_wish(ask)
    assert set(wish.without) == without
    assert wish.equipment is None
    found = answer(f"12 {ask}").exercises
    assert found
    assert not [e.id for e in found if without & set(e.equipment)]


def test_no_weights_or_anything_else_is_nothing_at_all():
    """The rest of the list must not turn into what the person has."""
    for ask in ("legs, no weights, machines or cables", "legs without cables, weights"):
        found = answer(ask).exercises
        assert found
        assert all(exercise.equipment == [] for exercise in found)


@pytest.mark.parametrize(
    ("ask", "equipment", "without"),
    [
        ("chest, no barbell, dumbbells only", ["dumbbell"], ["barbell"]),
        ("chest, no barbell, just dumbbells", ["dumbbell"], ["barbell"]),
        (
            "chest, no barbell, dumbbells and bands only",
            ["dumbbell", "band"],
            ["barbell"],
        ),
        ("chest, no barbell, dumbbells are fine", ["dumbbell"], ["barbell"]),
        (
            "chest, no barbell, with dumbbells, cables",
            ["dumbbell", "cable"],
            ["barbell"],
        ),
        (
            "chest with dumbbells, cables, no barbell",
            ["dumbbell", "cable"],
            ["barbell"],
        ),
        ("no barbell, dumbbell press", ["dumbbell"], ["barbell"]),
        ("no barbell, 3 dumbbell exercises for chest", ["dumbbell"], ["barbell"]),
        ("no barbell, dumbbell exercises for chest", ["dumbbell"], ["barbell"]),
        ("chest with dumbbells, cables or bands", ["dumbbell", "cable", "band"], []),
    ],
)
def test_what_is_wanted_is_still_wanted(ask, equipment, without):
    """Only a list goes on being ruled out."""
    wish = read_wish(ask)
    assert (wish.equipment, wish.without) == (equipment, without)
    assert answer(ask).exercises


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
        "legs I twisted my knee",
        "legs, I've twisted my left ankle",
        "I keep twisting my knee, leg day",
        "I tweaked my back, pull day",
        "legs, rolled my ankle yesterday",
        "I pulled my hamstring, leg exercises",
        "chest, I tore my pec",
        "I threw my back out, core",
        "shoulders, my shoulder popped",
        "legs but my knee gave out",
        "legs, my knee keeps giving way",
        "my knee is stiff, legs",
        "legs, my knees are really bad",
        "knee problems, leg exercises",
        "legs, something is wrong with my knee",
        "legs, my knee is acting up",
        "I messed up my shoulder, chest day",
        "legs, I banged my knee",
        "legs, I fell on my hip",
        "arms with tennis elbow",
        "arms with golfer's elbow",
        "legs with shin splints",
        "legs after an ACL tear",
        "legs, meniscus",
        "neck, pinched nerve",
        "back spasms, back exercises",
        "legs, I can't bend my knee",
        "legs, bruised shin",
        "legs, hyperextended knee",
        "legs, my knee is killing me",
        "I did my back in, core",
    ],
)
def test_an_injury_gets_no_exercises(ask):
    """How hard a muscle works says nothing about what is safe."""
    assert read_wish(ask).injury
    assert ids(ask) == []


@pytest.mark.parametrize(
    "ask",
    [
        "legs",
        "5 leg exercises for stronger knees",
        "russian twist",
        "core with twists",
        "pull day",
        "back and shoulders, no machines",
        "back extension",
        "hit my chest",
        "step-ups",
        "legs, I had a bad day",
        "legs, I did back in the morning",
        "legs, I fell off my routine",
    ],
)
def test_an_ordinary_ask_still_gets_exercises(ask):
    """Words that also name a movement or a muscle are no injury by themselves."""
    assert not read_wish(ask).injury
    assert ids(ask)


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


def test_a_typed_apostrophe_leaves_no_stray_letter():
    """Phones type the curly one, keyboards the straight one."""
    assert answer("I'm at the gym, chest please").unused == []
    assert answer("I\u2019m at the gym, chest please").unused == []


def test_stretching_and_cardio_are_kinds_of_their_own():
    """Asked for as such, and never mixed into a strength answer."""
    assert {e.kind for e in answer("hamstring stretch").exercises} == {"mobility"}
    assert {e.kind for e in answer("cardio").exercises} == {"cardio"}
