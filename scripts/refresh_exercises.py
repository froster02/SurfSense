"""Rebuilds the exercise catalogue from a checkout of talktofit-3d-exercises.

    python3 scripts/refresh_exercises.py <checkout>

The source names no equipment as such. It is read from the exercise's name and
from what its clip draws. Review the diff before committing it.
"""

import json
import re
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
TARGET = HERE / "surfsense_local/backend/modules/exercises/catalogue"
REPOSITORY = "https://github.com/cihataykas/talktofit-3d-exercises"

NAMED = {
    r"dumbbells?": "dumbbell",
    r"kettlebells?": "kettlebell",
    r"smith": "smith machine",
    r"machine|lever|hammer strength": "machine",
    r"cable": "cable",
    r"barbell|ez bar|trap bar|landmine": "barbell",
    r"band(ed)?": "band",
    r"suspension": "suspension trainer",
    r"plate": "plate",
}
HELD = {
    "dumbbell": "dumbbell",
    "kettlebell": "kettlebell",
    "swing-bell": "kettlebell",
    "plate": "plate",
    "medball": "other",
    "backpack": "other",
}
# Clips that draw something no name in them explains. A mat, a wall or a road
# counts as nothing. Whatever is in neither list becomes "other".
NOTHING = {
    "wall-sit",
    "glute-bridge",
    "frog-pump",
    "single-leg-glute-bridge",
    "supermans",
    "bodyweight-hip-abduction",
    "fire-hydrants",
    "quadruped-bent-knee-hip-extension",
    "tibialis-raise",
    "bodyweight-knee-push-ups",
    "crunches",
    "sit-up",
    "v-up",
    "hollow-body-hold",
    "lying-straight-leg-raise",
    "reverse-crunch",
    "bicycle-crunches",
    "dead-bug",
    "bodyweight-russian-twist",
    "front-plank-on-elbows",
    "rkc-plank",
    "hand-plank",
    "bird-dog",
    "elbow-side-plank",
    "90-90-hip-switches",
    "pilates-mermaid",
    "cat-camel",
    "open-book-rotation",
    "quadruped-thoracic-rotation",
    "frog-rock-backs",
    "prone-press-up-spinal-extension",
    "half-kneeling-hip-flexor-rock",
    "trail-run",
    "hiking",
    "hill-climb-repeats",
}
BAR = {
    "pull-ups",
    "wide-grip-pull-up",
    "chin-ups",
    "neutral-grip-pull-up",
    "l-sit-pull-up",
    "dead-hang",
    "scapular-pull-up",
    "muscle-up",
    "hanging-knee-raises",
    "hanging-leg-raise",
    "toes-to-bar",
}
# Drawn with a cable column, but these are machines.
MACHINE = {"single-leg-press", "hamstring-curl", "reverse-pec-deck"}
KINDS = {"q_mobility": "mobility", "r_cardio": "cardio", "n_power": "power"}


def header(clip: Path) -> dict:
    data = clip.read_bytes()
    (start,) = struct.unpack("<I", data[4:8])
    return json.loads(data[8:start])


def equipment(exercise: dict, clip: dict) -> list[str]:
    if exercise["id"] in NOTHING:
        return []
    if exercise["id"] in BAR:
        return ["pull-up bar"]
    if exercise["id"] in MACHINE:
        return ["machine"]
    words = f"{exercise['name']} {exercise['id'].replace('-', ' ')}".lower()
    found = {kind for word, kind in NAMED.items() if re.search(rf"\b({word})\b", words)}
    if held := clip.get("prop"):
        found.add(
            next((kind for word, kind in HELD.items() if word in held), "barbell")
        )
    drawn = [piece[0] for piece in clip.get("pieces", [])] + clip.get("rigid", [])
    for part in drawn:
        if "bench" in part and "press" not in part:
            found.add("bench")
        elif "cable" in part:
            found.add("cable")
        elif "smith" in part:
            found.add("smith machine")
        elif "held" in part or "landmine" in part:
            found.add("barbell")
        else:
            found.add("machine")
    if "smith machine" in found:
        found -= {"machine"}
    if {"machine", "cable"} <= found:
        # A cable column also stands in for machines the source has no model of.
        found -= {"machine"} if "cable" in words else {"cable"}
    if not found and (clip.get("stationary") or clip.get("parts")):
        found.add("other")
    return sorted(found)


def main(checkout: Path) -> None:
    commit = subprocess.run(
        ["git", "-C", checkout, "rev-parse", "HEAD"],
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()
    data = checkout / "data"
    exercises = [
        {
            "id": one["id"],
            "name": one["name"],
            "muscles": one["muscles"],
            "mistakes": one["mistakes"],
            "equipment": equipment(
                one, header(data / "clips" / f"{one['id']}-male.bin")
            ),
            "kind": KINDS.get(one["set"], "strength"),
            "family": one["set"],
        }
        for one in json.loads((data / "catalog.json").read_text())
    ]
    lines = ",\n".join(json.dumps(one, ensure_ascii=False) for one in exercises)
    TARGET.mkdir(parents=True, exist_ok=True)
    (TARGET / "exercises.json").write_text(
        f'{{"source": "{REPOSITORY}", "commit": "{commit}", "exercises": [\n{lines}\n]}}\n'
    )
    (TARGET / "LICENSE").write_text((checkout / "LICENSE").read_text())
    (TARGET / "gym3d-LICENSE.txt").write_text(
        (data / "equipment" / "gym3d-LICENSE.txt").read_text()
    )
    print(len(exercises), "exercises at", commit)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
