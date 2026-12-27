# ADR 0102: Exercises come from a pinned catalogue and fixed rules

- **Status:** Accepted
- **Date:** 2026-12-27
- **Source:** The owner's request of the same day to use talktofit-3d-exercises "for exercises and recommendations based on my ask".

## Context

The source repository holds 680 exercises: a small catalogue, and about 300 MB of 3D files. The app must work offline, must not send anything without consent, and must give no health advice it cannot support.

## Decision

1. **The catalogue ships with the app,** taken from one commit and rebuilt by a script. Suggestions need no network.
2. **The 3D files are fetched on first opening,** from GitHub at that commit, after the owner allows the host. They are kept in the data directory.
3. **Fixed rules read the ask.** The same words give the same list, and words that were not used are shown.
4. **No advice.** No sets, weights or targets. An ask that mentions pain or an injury gets no exercises.
5. **The panel is separate from the gym log.** It reads and writes no tracker.

## Consequences

- An ask in another language is not understood.
- The first look at an exercise in 3D needs GitHub. If the source repository goes away, only exercises already opened keep their view.
- Equipment is derived from names and props, so the script's rules need a look when the list is refreshed.

## Rejected

- **All files in this repository or the installer:** 300 MB for something most people open a few of.
- **A language model choosing:** it can name an exercise that is not in the list, needs a model set up, and would answer an injury with exercises.
- **Loading the files from the browser:** the request would go round the consent, and a browser cache may drop the files.
