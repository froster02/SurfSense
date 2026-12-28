# Exercises

The Gym page suggests exercises for what the owner types, and shows each one in 3D. The list ships with the app, so suggestions work offline. The 3D files are downloaded one exercise at a time, after the owner allows the host.

**Code:** [`surfsense_local/backend/modules/exercises/`](../../surfsense_local/backend/modules/exercises/), [`surfsense_local/frontend/src/features/exercises/`](../../surfsense_local/frontend/src/features/exercises/), [`scripts/refresh_exercises.py`](../../scripts/refresh_exercises.py)
**Decisions:** [ADR 0102](../adr/0102-exercises-come-from-a-pinned-catalogue-and-fixed-rules.md)

## The list

`catalogue/exercises.json` holds 680 exercises from [talktofit-3d-exercises](https://github.com/cihataykas/talktofit-3d-exercises) at one commit, which the file names. The names, muscles and common mistakes are the source's. The script derives the equipment from the names and the 3D props, and the kind (strength, power, cardio, mobility) from the source's sets. To move to a newer commit, check it out and run `python3 scripts/refresh_exercises.py <checkout>`, then review the diff.

The source and its player are MIT licensed. The `gym-*` equipment is another author's, also MIT. Both licences ship beside the list. The TalktoFit name and logo are not licensed and are not used.

## An ask

`POST /exercises/recommendations` takes the text in the body, so it stays out of access logs. Nothing keeps it. [`wish.py`](../../surfsense_local/backend/modules/exercises/wish.py) reads it with fixed rules, in English: muscles or a movement, equipment to use, equipment to leave out, a kind and a number (5 by default, 12 at most). [`recommend.py`](../../surfsense_local/backend/modules/exercises/recommend.py) then picks in a fixed order, takes turns between the muscles asked for and avoids near copies. The same ask gives the same list.

- Words that no rule used are listed under the result, so a misread ask shows.
- An ask that mentions pain, an injury or a condition such as arthritis gets no exercises and a note to ask a doctor or physiotherapist. The words are a list, which errs on the side of refusing. Words that also name a movement count only with what they did to a body part: "I rolled my ankle" is refused, "Russian twist" is not.
- Equipment after "no", "without", "not" or "except" is ruled out, and so is every item after it in a list with commas, "or" or "and". After a comma it is wanted again if the words say so: "no barbell, dumbbells only", "no barbell, with dumbbells", "no barbell, dumbbell press". A bare "no barbell, dumbbells" rules out both.
- It reads no health or gym record, gives no sets, weights or targets, and logs nothing.
- The panel is there without a Health connection.

## The 3D view

`POST /exercises/{id}/clip` fetches what is missing for one exercise from `raw.githubusercontent.com` at the pinned commit, after the usual [consent](egress.md). The files are kept in `exercises/<commit>/` in the data directory, and `GET /exercises/files/...` serves only kept files. The first exercise takes about 2.6 MB; later ones share the body and much of the equipment.

A file is written whole or not at all, is at most 8 MB, and must have a name of the expected form. A redirect is refused, because nobody was asked about where it leads. The [player](../../surfsense_local/frontend/src/features/exercises/player/) is the source's, changed so that its requests go through the app's own `lib/api`. It and three.js load only when an exercise is opened.

## Known gaps

- An ask is read in English only, while the panel is translated.
- An injury described in words outside the list is not recognised. The word then shows as not understood.
- Derived equipment can be wrong for a few exercises.
- Exercise names and common mistakes stay in English.
- Kept 3D files are never cleared, up to about 300 MB if every exercise is opened. After a refresh to another commit the old folder stays.
- The chat does not use the list.
- The view was checked in Chromium only, not in the packaged desktop app, Safari or on a phone.
