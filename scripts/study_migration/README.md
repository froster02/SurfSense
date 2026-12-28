# Study migration

Two commands. `preview.mjs` shows what moving Study Sprint's progress into FrostOS would do. `export.mjs` then makes the file that FrostOS imports, once the owner has answered what the preview could not settle. Neither changes anything, in the browser, in Supabase or in FrostOS. The preview answers one question for each of the nine pages: which saved answers agree, which exist in one place only, and which need the owner's decision.

It reads Brave on the Mac and the cloud rows. The native Mac app keeps a store of its own, which is not read, by the owner's decision of 2026-12-27. The report says so.

## What the outcomes mean

| Outcome | When | What the export does |
|---|---|---|
| `same` | Every source that has the page has the same answer | Take it |
| `add` | A source lacks it, and never synced this page | Take it |
| `confirm` | A source lacks it although it had synced, so it may have been cleared there | Ask |
| `conflict` | Two sources have different answers | Ask, with both shown |

The cloud keeps one time for a whole page, so that time never decides an answer. The report also lists what has no single meaning: a key whose question changed over the source's history, a key that no revision explains, a value in an unknown form and a page that cannot be read. Nothing is dropped.

## Run it

The source checkout, the captures and the results are private. Keep them outside this repository. The source needs its whole history (`git fetch --unshallow`), because old saved positions are looked up in every revision. Its page scripts are run to build the question lists, so point `--source` only at the owner's own repository: Node's `vm` is not a sandbox.

1. **Close every Study Sprint tab** in Brave, so that its sync does not change progress in between.
2. **Capture each Brave profile** that was used for Study. Open `theme.css` on the Study site in it (the address of its first page with `theme.css` at the end), which gives the site's storage without running its code. Open the console, paste [capture.js](capture.js) and press Enter. It downloads one file with the nine pages. It never reads the sign-in token.
3. **Export the cloud rows** of the owner's account only: `user_id`, `page`, `data` and `updated_at` from `user_progress`, as a JSON list.
4. **Preview.**

```bash
node scripts/study_migration/preview.mjs \
  --source <google-ae-sprint checkout> \
  --browser <capture of one profile> --browser <capture of another> \
  --cloud <cloud rows> \
  --out <private folder>
```

`--backup vd=<file>` adds the text that the page `vd.html` copies as a backup. The command prints counts only. The questions, answers and notes are in `report.md` and `preview.json` in the private folder, readable by the owner alone. A folder that git would pick up is refused, and so are files of two accounts.

## Make the export

```bash
node scripts/study_migration/export.mjs \
  --source <google-ae-sprint checkout> \
  --preview <private folder>/preview.json \
  --owner <GitHub account number>
```

1. **It asks first.** If anything is unsettled, it writes `decisions.json` beside the preview and stops. Each entry says what it is `about` and which `choices` there are. Put the name of one choice, such as `"1"` or `"none"`, into `choose`. `none` leaves the answer out.
2. **Run it again.** With every question answered it writes `export.json`, for the import in [Study store](../../docs/architecture/study-store.md#import).

An answer counts only while its question reads as it did. After a new capture, a question whose values changed is asked again and the other answers stay. If two choices give one question different answers, the export stops and names one of them.

What the file holds:

- **Every goal and item of the nine pages** at the preview's revision, answered or not. An answer to an item that has left its page keeps the item, under the topic "No longer on the page".
- **What the page shows with each item**: its heading (a week, a day, a pattern), written answer, links, labels, planned day and minutes ([`details.mjs`](details.mjs)). HTML becomes Markdown. An item that a page shows in an unknown way stops the export.
- **Names that stay.** A record is named after its content, not its place, so a later export of the same answer is the same record.
- **What there is to read beside the items**, as `material`: cheat sheets, frameworks, flash cards, scenarios, design lists, resources, tips and the problems a topic deals ([`materials.mjs`](materials.mjs)).
- **Not yet the text written straight into a page**, such as the system design sprint's explanations and the interview round notes.
- **Not the pages' own settings**: the colour theme, the place in the flash cards and the version of the saved data. `preview.json` still has them.

## Check it

```bash
node --test scripts/study_migration/*.test.mjs
```

`STUDY_PYTHON=<python with pydantic>` makes sure that FrostOS's own reader is tried on the export. Without it that one test uses `python3`, or is skipped if that has no pydantic.

Needs Node 22 or newer and git. The pages and answers in the tests are invented.
