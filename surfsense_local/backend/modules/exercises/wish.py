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
    r"cables?( machines?)?": "cable",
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
_RULED_OUT = r"(?:no|without|not|except)"
_ITEM = rf"(?:a |an |any |the )?(?:{_ANY_EQUIPMENT}|equipment|weights?|gear)"
_AND = r"(?: ,)? (?:or|nor|and) "
# After a comma, equipment is wanted if this follows it: "dumbbells only", "dumbbell press".
_WANTED = (
    rf"(?:{_AND}{_ITEM})* (?:only|instead|i have|(?:is|are) (?:fine|okay|ok|good|allowed))\b"
    r"|(?<!s) (?!(?:,|or|nor|and|please|for|in|on|at|today|tomorrow|to|but|i|my|this)(?: |$))"
)
_HOME = r"at home|home workout"
_KINDS = {
    r"stretch(es|ing)?|mobility|warm-?ups?|flexibility|cool-?downs?": "mobility",
    r"cardio|conditioning|endurance": "cardio",
    r"power|explosive|plyometrics?|jumps?": "power",
}
_COUNT = r"\b(\d{1,2})\b(?! ?(?:min|sec|kg|lb|reps?|sets?|x\b))(?: [a-z-]+){0,3}? (?:exercises?|moves|movements)\b"
_JOINT = r"(?:knee|back|shoulder|hip|ankle|wrist|elbow|neck)s?"
_PART = (
    rf"(?:{_JOINT}|foot|feet|toes?|legs?|calf|calves|shins?|thighs?|quads?|hamstrings?"
    r"|hammy|glutes?|groin|ribs?|chest|pecs?|lats?|traps?|arms?|forearms?|biceps?"
    r"|triceps?|hands?|fingers?|thumbs?|head)"
)
_UNWELL = (
    r"(?:bad|weak|dodgy|stiff|unstable|wobbly|wonky|tender|throbbing|clicky|locked"
    r"|messed up|screwed up|busted|blown)"
)
# Too many rather than too few: a miss gives exercises to someone who is hurt.
_INJURY = (
    # "Twist", "pull" and "roll" are also movements, so only what they did to a part counts.
    r"twisted|tweak(ed|ing)?|hyper-?extended|over-?extended|wrenched|buckled|buckling"
    rf"|twist(ing)? (my|the|a) (\w+ )?{_JOINT}"
    rf"|(rolled|pulled|popped|jammed|banged|bumped|knocked|cracked|jarred) (?!out|off)(\w+ ){{0,3}}{_PART}"
    rf"|(messed|screwed|busted|blew|blown) (\w+ ){{0,3}}{_PART}"
    rf"|(threw|thrown|put) (my |the )?(\w+ )?{_JOINT} out"
    rf"|(did|done) my (\w+ )?{_JOINT} in(?! (the|my|this))"
    rf"|{_PART} (\w+ ){{0,2}}(popped|popping|clicks|clicking|grinding|slipped)"
    r"|(gave|gives?|giving) (out|way)|(acting|playing|flar(ed|ing)) up|flare-?ups?"
    r"|(fell|landed) (\w+ )?(on my|down|over|badly|wrong|awkwardly)"
    rf"|{_JOINT} (problem|issue|trouble)s?"
    rf"|(wrong|(problem|issue|trouble)s?) with (my|the) (\w+ )?{_PART}"
    rf"|{_JOINT} (is|are) killing|{_JOINT} feels? (\w+ )?(off|odd|funny|weird|wrong)"
    rf"|{_JOINT} (is|are|feels?) (\w+ )?{_UNWELL}|{_UNWELL} {_JOINT}"
    r"|(can ?t|cannot|can not|unable to) (\w+ )?"
    rf"(walk|(bend|move|lift|straighten|raise) (\w+ ){{0,2}}{_PART})"
    r"|tore|tearing|damaged|crutches|limping|bruis(e|es|ed|ing)|cramp(s|ed|ing)?|spasms?|concuss(ed|ion)"
    r"|whiplash|(pinched|trapped) nerve|shin splints?|fasci?itis|carpal tunnel"
    r"|(tennis|golfer ?s?) elbow|(runner|jumper) ?s? knee|frozen shoulder"
    r"|(acl|mcl|pcl|meniscus|labrum|labral|ligaments?|cartilage)|"
    r"pain(s|ful)?|hurts?|hurting|injur(y|ies|ed)|aches?|aching|sore(ness)?|discomfort"
    r"|surgery|post-?op(erative)?|rehab(ilitation)?|physio(therapy)?|recover(ing|y) from"
    r"|pregnan(t|cy)|prenatal|post-?(partum|natal)|c-section"
    r"|hernia(ted|s)?|(slipped|bulging|bulged) dis[ck]s?|sciatica|impingement"
    r"|sprain(ed|s)?|strain(ed|s)?|torn|tear|ruptured?|pulled (a )?muscle"
    r"|fractur(e|es|ed)|broken|broke|dislocat(ed|ion)|swollen|swelling|inflam(ed|mation)"
    r"|tend[io]nitis|tendinopathy|bursitis|arthriti[cs]|osteoporosis|numb(ness)?|tingling"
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


def _spell_out(text: str) -> str:
    """Repeats "without" for each item of a list: "no cables or machines" rules out both."""
    ruled_out = rf"\b({_RULED_OUT} {_ITEM})"
    listed = rf"{ruled_out}(?:{_AND}(?={_ITEM}\b)| , (?={_ITEM}\b(?!{_WANTED})))"
    while (spelt_out := re.sub(listed, r"\1 without ", text)) != text:
        text = spelt_out
    return text


def read_wish(ask: str) -> Wish:
    text = ask.lower().replace("\u2019", "").replace("'", "").replace("and/or", "or")
    text = re.sub(r"[&+]", " and ", re.sub(r"[,/]", " , ", text))
    text = " ".join(re.sub(r"[^a-z0-9\-, ]+", " ", text).split())
    text = " ".join(_spell_out(text).replace(",", " ").split())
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
    without = [
        name
        for pattern, name in _EQUIPMENT.items()
        if take(rf"{_RULED_OUT} (?:a |an |any |the )?(?:{pattern})")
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
