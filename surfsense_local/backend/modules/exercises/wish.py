"""What the person asked for, read from their words by fixed rules. No model is asked."""

import re
from dataclasses import dataclass, field

DEFAULT_COUNT = 5
MOST = 12

# Longest phrases first: "upper back" is not "back", and "lower back" is no lift.
_MUSCLES: list[tuple[str, tuple[str, ...]]] = [
    (
        r"full[- ]body|whole body",
        ("Quads", "Chest", "Lats", "Hamstrings", "Front Delts", "Core"),
    ),
    (
        r"upper body",
        ("Chest", "Lats", "Front Delts", "Upper Back", "Triceps", "Biceps"),
    ),
    (r"lower body|legs?", ("Quads", "Hamstrings", "Glutes", "Calves")),
    (r"push(ing)? day|push workout", ("Chest", "Front Delts", "Triceps")),
    (r"pull(ing)? day|pull workout", ("Lats", "Upper Back", "Biceps")),
    (r"upper back|rhomboids?", ("Upper Back",)),
    (r"lower back|spinal erectors?", ("Lower Back",)),
    (r"back", ("Lats", "Upper Back")),
    (r"rear (delts?|shoulders?)", ("Rear Delts",)),
    (r"side (delts?|shoulders?)", ("Side Delts",)),
    (r"front (delts?|shoulders?)", ("Front Delts",)),
    (r"shoulders?|delts?", ("Side Delts", "Front Delts", "Rear Delts")),
    (r"chest|pecs?", ("Chest",)),
    (r"lats?", ("Lats",)),
    (r"traps?", ("Traps",)),
    (r"arms?", ("Biceps", "Triceps")),
    (r"biceps?", ("Biceps",)),
    (r"triceps?", ("Triceps",)),
    (r"forearms?|grip", ("Forearms",)),
    (r"obliques?", ("Obliques",)),
    (r"abs|abdominals?|core|stomach", ("Core", "Obliques")),
    (r"quads?|quadriceps|thighs?", ("Quads",)),
    (r"hamstrings?|hams", ("Hamstrings",)),
    (r"glutes?|butt", ("Glutes",)),
    (r"calves|calf", ("Calves",)),
    (r"adductors?|inner thighs?|groin", ("Adductors",)),
    (r"abductors?|outer hips?", ("Abductors",)),
    (r"hip flexors?", ("Hip Flexors",)),
    (r"shins?|tibialis", ("Tibialis",)),
    (r"neck", ("Neck",)),
]
_MUSCLES.sort(key=lambda entry: -max(map(len, entry[0].split("|"))))
_EQUIPMENT = {
    r"dumb-?bells?|dbs?": "dumbbell",
    r"barbells?": "barbell",
    r"kettle-?bells?": "kettlebell",
    r"cables?": "cable",
    r"smith machines?|smith": "smith machine",
    r"machines?": "machine",
    r"(resistance )?bands?": "band",
    r"trx|suspension( trainers?)?": "suspension trainer",
    r"pull-?up bars?": "pull-up bar",
    r"plates?": "plate",
    # A bench press is a movement, not a piece of furniture.
    r"bench(?! (press|dip))(es)?": "bench",
}
_ANY_EQUIPMENT = "|".join(_EQUIPMENT)
_NOTHING = r"body-?weight|(no|without( any)?) (equipment|weights?|gear)|calisthenics"
_HOME = r"at home|home workout"
_KINDS = {
    r"stretch(es|ing)?|mobility|warm-?ups?|flexibility|cool-?downs?": "mobility",
    r"cardio|conditioning|endurance": "cardio",
    r"power|explosive|plyometrics?|jumps?": "power",
}
_COUNT = r"\b(\d{1,2})\b(?! ?(?:min|sec|kg|lb|reps?|sets?|x\b))(?: [a-z-]+){0,3}? (?:exercises?|moves|movements)\b"
# Too many rather than too few: a miss gives exercises to someone who is hurt.
_INJURY = (
    r"pain(s|ful)?|hurts?|hurting|injur(y|ies|ed)|aches?|aching|sore(ness)?|discomfort"
    r"|surgery|post-?op(erative)?|rehab(ilitation)?|physio(therapy)?|recover(ing|y) from"
    r"|pregnan(t|cy)|prenatal|post-?(partum|natal)|c-section"
    r"|hernia(ted|s)?|(slipped|bulging|bulged) dis[ck]s?|sciatica|impingement"
    r"|sprain(ed|s)?|strain(ed|s)?|torn|tear|ruptured?|pulled (a )?muscle"
    r"|fractur(e|es|ed)|broken|broke|dislocat(ed|ion)|swollen|swelling|inflam(ed|mation)"
    r"|tend[io]nitis|tendinopathy|bursitis|arthriti[cs]|osteoporosis|numb(ness)?|tingling"
    r"|(bad|weak|dodgy|stiff) (knee|back|shoulder|hip|ankle|wrist|elbow|neck)s?"
    r"|(heart|medical|health) (condition|problem|disease|attack)s?|high blood pressure"
)
_FILLER = {
    "a",
    "an",
    "the",
    "and",
    "or",
    "with",
    "for",
    "of",
    "to",
    "in",
    "on",
    "at",
    "my",
    "me",
    "i",
    "im",
    "want",
    "need",
    "give",
    "some",
    "any",
    "please",
    "show",
    "what",
    "which",
    "should",
    "do",
    "best",
    "good",
    "great",
    "exercise",
    "exercises",
    "move",
    "moves",
    "movement",
    "movements",
    "workout",
    "workouts",
    "work",
    "train",
    "training",
    "session",
    "day",
    "today",
    "tomorrow",
    "gym",
    "only",
    "just",
    "using",
    "use",
    "have",
    "has",
    "is",
    "are",
    "can",
    "you",
    "suggest",
    "recommend",
    "recommendation",
    "recommendations",
    "ideas",
    "routine",
    "plan",
    "muscle",
    "muscles",
    "strength",
    "build",
    "stronger",
    "hit",
    "target",
    "that",
    "this",
    "without",
    "no",
    "not",
    "home",
    "minutes",
    "min",
    "between",
    "from",
    "but",
    "it",
}


@dataclass(frozen=True)
class Wish:
    muscles: list[str] = field(default_factory=list)
    # None: they did not say. Empty: they have nothing.
    equipment: list[str] | None = None
    without: list[str] = field(default_factory=list)
    only: bool = False
    kind: str | None = None
    count: int = DEFAULT_COUNT
    # Words that may name a movement, such as "row".
    words: list[str] = field(default_factory=list)
    # The same with the muscles left in: "leg press" is a name, not legs and a press.
    phrase: list[str] = field(default_factory=list)
    injury: bool = False


def singular(word: str) -> str:
    return (
        word[:-1] if len(word) > 2 and word.endswith("s") and word[-2] != "s" else word
    )


def _left(text: str) -> list[str]:
    return [
        singular(word)
        for word in text.replace("-", " ").split()
        if word not in _FILLER and not word.isdigit()
    ]


def read_wish(ask: str) -> Wish:
    text = re.sub(r"[^a-z0-9\- ]+", " ", ask.lower().replace("\u2019", ""))
    text = " ".join(text.split())
    injury = bool(re.search(rf"\b({_INJURY})\b", text))

    def take(pattern: str) -> bool:
        nonlocal text
        text, found = re.subn(rf"\b(?:{pattern})\b", " ", text)
        text = " ".join(text.split())
        return found > 0

    count = re.search(_COUNT, text)
    if count:
        text = text[: count.start(1)] + text[count.end(1) :]
    only = bool(re.search(r"\b(only|just)\b", text))
    nothing = take(_NOTHING)
    home = take(_HOME)
    # "No cables or machines" rules out both.
    listed = (
        rf"\b((?:no|without|not|except) (?:a |an |any |the )?(?:{_ANY_EQUIPMENT}))"
        rf" (?:or|nor|and) (?=(?:a |an |any |the )?(?:{_ANY_EQUIPMENT})\b)"
    )
    while (spelt_out := re.sub(listed, r"\1 without ", text)) != text:
        text = spelt_out
    without = [
        name
        for pattern, name in _EQUIPMENT.items()
        if take(rf"(?:no|without|not|except) (?:a |an |any |the )?(?:{pattern})")
    ]
    equipment = [name for pattern, name in _EQUIPMENT.items() if take(pattern)]
    if "machine" in without:
        without.append("smith machine")
    phrase = _left(text)
    kind = next((name for pattern, name in _KINDS.items() if take(pattern)), None)
    muscles: list[str] = []
    for pattern, names in _MUSCLES:
        if take(pattern):
            muscles += [name for name in names if name not in muscles]
    return Wish(
        muscles=muscles,
        equipment=equipment or ([] if nothing or home else None),
        without=without,
        only=only or home,
        kind=kind,
        count=max(1, min(MOST, int(count.group(1)))) if count else DEFAULT_COUNT,
        words=_left(text),
        phrase=phrase,
        injury=injury,
    )
